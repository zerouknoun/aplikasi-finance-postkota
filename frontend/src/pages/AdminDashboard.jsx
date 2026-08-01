import { useState, useEffect } from 'react';
import { db, auth } from '../firebase';
import { collection, query, where, onSnapshot, orderBy, addDoc, deleteDoc, doc } from 'firebase/firestore';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

export default function AdminDashboard({ user }) {
  const [salesData, setSalesData] = useState({ totalSales: 0, totalOrders: 0, orders: [] });
  const [products, setProducts] = useState([]);
  const [newProduct, setNewProduct] = useState({ name: '', price: '', isCoffee: true });
  const [period, setPeriod] = useState('weekly');
  const [activeTab, setActiveTab] = useState('dashboard');

  useEffect(() => {
    let startDate = new Date();
    startDate.setHours(0, 0, 0, 0);

    if (period === 'weekly') {
      startDate.setDate(startDate.getDate() - 7);
    } else if (period === 'monthly') {
      startDate.setMonth(startDate.getMonth() - 1);
    } else if (period === 'quarterly') {
      startDate.setMonth(startDate.getMonth() - 3);
    } else if (period === 'annually') {
      startDate.setFullYear(startDate.getFullYear() - 1);
    }

    const q = query(
      collection(db, 'orders'),
      where('createdAt', '>=', startDate),
      orderBy('createdAt', 'desc')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      let total = 0;
      const ordersArr = [];
      snapshot.forEach(doc => {
        const data = doc.data();
        total += data.totalAmount || 0;
        ordersArr.push({ id: doc.id, ...data });
      });

      setSalesData({
        totalSales: total,
        totalOrders: snapshot.size,
        orders: ordersArr
      });
    });

    const productsUnsubscribe = onSnapshot(collection(db, 'products'), (snapshot) => {
      const prodArr = [];
      snapshot.forEach(doc => prodArr.push({ id: doc.id, ...doc.data() }));
      setProducts(prodArr);
    });

    return () => {
      unsubscribe();
      productsUnsubscribe();
    };
  }, [period]);

  const handleAddProduct = async (e) => {
    e.preventDefault();
    if (!newProduct.name || !newProduct.price) return;
    
    try {
      await addDoc(collection(db, 'products'), {
        name: newProduct.name,
        price: Number(newProduct.price),
        isCoffee: newProduct.isCoffee
      });
      setNewProduct({ name: '', price: '', isCoffee: true });
    } catch (err) {
      console.error('Failed to add product', err);
    }
  };

  const handleDeleteProduct = async (id) => {
    if (window.confirm('Yakin ingin menghapus menu ini?')) {
      try {
        await deleteDoc(doc(db, 'products', id));
      } catch (err) {
        console.error('Failed to delete product', err);
      }
    }
  };

  const handleLogout = () => {
    auth.signOut();
    localStorage.removeItem('user');
    window.location.href = '/login';
  };

  const chartData = salesData.orders.reduce((acc, order) => {
    if (!order.createdAt) return acc;
    const dateObj = order.createdAt.toDate ? order.createdAt.toDate() : new Date(order.createdAt);
    const date = dateObj.toLocaleDateString();
    
    const existing = acc.find(item => item.date === date);
    if (existing) {
      existing.sales += order.totalAmount;
    } else {
      acc.push({ date, sales: order.totalAmount });
    }
    return acc;
  }, []).reverse();

  return (
    <div className="flex h-screen bg-gray-50">
      {/* Sidebar */}
      <div className="w-64 bg-brand-900 text-white flex flex-col">
        <div className="p-6">
          <h2 className="text-2xl font-bold text-brand-100">Admin Panel</h2>
          <p className="text-brand-400 text-sm mt-1">{user.username}</p>
        </div>
        
        <nav className="flex-1 mt-6">
          <button 
            onClick={() => setActiveTab('dashboard')} 
            className={`w-full text-left px-6 py-3 transition-colors ${activeTab === 'dashboard' ? 'bg-brand-800 border-l-4 border-brand-400 text-brand-50' : 'text-brand-300 hover:bg-brand-800 hover:text-white'}`}
          >
            Real-time Dashboard
          </button>
          <button 
            onClick={() => setActiveTab('loans')} 
            className={`w-full text-left px-6 py-3 transition-colors ${activeTab === 'loans' ? 'bg-brand-800 border-l-4 border-brand-400 text-brand-50' : 'text-brand-300 hover:bg-brand-800 hover:text-white'}`}
          >
            Manajemen Pinjaman
          </button>
          <button 
            onClick={() => setActiveTab('menu')} 
            className={`w-full text-left px-6 py-3 transition-colors ${activeTab === 'menu' ? 'bg-brand-800 border-l-4 border-brand-400 text-brand-50' : 'text-brand-300 hover:bg-brand-800 hover:text-white'}`}
          >
            Manajemen Menu
          </button>
        </nav>

        <div className="p-6">
          <button onClick={handleLogout} className="w-full py-2 text-brand-200 bg-brand-800 rounded hover:bg-brand-700 transition-colors">
            Logout
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto">
        {activeTab === 'dashboard' && (
          <div className="p-8">
            <div className="flex justify-between items-center mb-8">
              <h1 className="text-3xl font-bold text-gray-800">Sales Overview</h1>
              <select 
                value={period} 
                onChange={e => setPeriod(e.target.value)}
                className="px-4 py-2 border rounded-lg bg-white focus:ring-brand-500 focus:border-brand-500 shadow-sm"
              >
                <option value="weekly">Mingguan</option>
                <option value="monthly">Bulanan</option>
                <option value="quarterly">Kuartal</option>
                <option value="annually">Tahunan</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-6 mb-8">
              <div className="p-6 bg-white rounded-2xl shadow-sm border border-gray-100">
                <p className="text-sm font-medium text-gray-500 uppercase tracking-wider mb-1">Total Penjualan</p>
                <h3 className="text-4xl font-bold text-gray-800">Rp {salesData.totalSales.toLocaleString()}</h3>
              </div>
              <div className="p-6 bg-white rounded-2xl shadow-sm border border-gray-100">
                <p className="text-sm font-medium text-gray-500 uppercase tracking-wider mb-1">Total Transaksi</p>
                <h3 className="text-4xl font-bold text-gray-800">{salesData.totalOrders}</h3>
              </div>
            </div>

            <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 mb-8 h-96">
              <h3 className="text-lg font-bold text-gray-800 mb-6">Grafik Penjualan</h3>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
                  <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{fill: '#6b7280'}} />
                  <YAxis axisLine={false} tickLine={false} tick={{fill: '#6b7280'}} tickFormatter={(value) => `Rp${value/1000}k`} />
                  <Tooltip cursor={{fill: '#f3f4f6'}} contentStyle={{borderRadius: '0.5rem', border: 'none', boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)'}} />
                  <Bar dataKey="sales" fill="#a37c68" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
              <div className="px-6 py-5 border-b border-gray-100">
                <h3 className="text-lg font-bold text-gray-800">Transaksi Terbaru</h3>
              </div>
              <table className="w-full">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">ID</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Tanggal</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Tipe</th>
                    <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {salesData.orders.slice(0, 10).map(order => (
                    <tr key={order.id} className="hover:bg-gray-50">
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">#{order.id.slice(0,8)}</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                        {order.createdAt?.toDate ? order.createdAt.toDate().toLocaleString() : ''}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm">
                        {order.isLoan ? (
                          <span className="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-red-100 text-red-800">Pinjaman</span>
                        ) : (
                          <span className="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-green-100 text-green-800">Lunas</span>
                        )}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 text-right font-medium">Rp {order.totalAmount.toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
        
        {activeTab === 'loans' && (
          <div className="p-8">
            <h1 className="text-3xl font-bold text-gray-800 mb-8">Manajemen Pinjaman (Kasbon)</h1>
            <div className="bg-white p-8 text-center text-gray-500 rounded-2xl border border-gray-100">
              Data Pinjaman ditarik dari Firestore `loans` collection
            </div>
          </div>
        )}

        {activeTab === 'menu' && (
          <div className="p-8">
            <h1 className="text-3xl font-bold text-gray-800 mb-8">Manajemen Menu & Stok Cup</h1>
            
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              {/* Form Tambah Menu */}
              <div className="col-span-1 bg-white p-6 rounded-2xl shadow-sm border border-gray-100 h-fit">
                <h3 className="text-lg font-bold text-gray-800 mb-4">Tambah Menu Baru</h3>
                <form onSubmit={handleAddProduct} className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Nama Menu</label>
                    <input 
                      type="text" 
                      required
                      className="w-full px-4 py-2 mt-1 border rounded-lg focus:ring-brand-500 focus:border-brand-500"
                      value={newProduct.name}
                      onChange={e => setNewProduct({...newProduct, name: e.target.value})}
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Harga (Rp)</label>
                    <input 
                      type="number" 
                      required
                      min="0"
                      className="w-full px-4 py-2 mt-1 border rounded-lg focus:ring-brand-500 focus:border-brand-500"
                      value={newProduct.price}
                      onChange={e => setNewProduct({...newProduct, price: e.target.value})}
                    />
                  </div>
                  <div className="flex items-center mt-2">
                    <input 
                      type="checkbox" 
                      id="isCoffee"
                      className="w-4 h-4 text-brand-600 rounded focus:ring-brand-500"
                      checked={newProduct.isCoffee}
                      onChange={e => setNewProduct({...newProduct, isCoffee: e.target.checked})}
                    />
                    <label htmlFor="isCoffee" className="ml-2 text-sm text-gray-700">
                      Gunakan Cup (Kurangi stok cup saat terjual)
                    </label>
                  </div>
                  <button type="submit" className="w-full py-2 text-white bg-brand-600 rounded-lg hover:bg-brand-700">
                    Simpan Menu
                  </button>
                </form>
              </div>

              {/* Tabel Daftar Menu */}
              <div className="col-span-2 bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
                <div className="px-6 py-5 border-b border-gray-100">
                  <h3 className="text-lg font-bold text-gray-800">Daftar Menu Saat Ini</h3>
                </div>
                <table className="w-full">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Nama Menu</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Harga</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Tipe</th>
                      <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {products.length === 0 ? (
                      <tr>
                        <td colSpan="4" className="px-6 py-8 text-center text-sm text-gray-500">Belum ada menu yang ditambahkan</td>
                      </tr>
                    ) : (
                      products.map(product => (
                        <tr key={product.id} className="hover:bg-gray-50">
                          <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">{product.name}</td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">Rp {product.price.toLocaleString()}</td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm">
                            {product.isCoffee ? (
                              <span className="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-brand-100 text-brand-800">Kopi (Pakai Cup)</span>
                            ) : (
                              <span className="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-gray-100 text-gray-800">Lainnya</span>
                            )}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-right">
                            <button 
                              onClick={() => handleDeleteProduct(product.id)}
                              className="text-red-500 hover:text-red-700 font-medium"
                            >
                              Hapus
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
