import { useState, useEffect } from 'react';
import { db, auth } from '../firebase';
import { collection, query, where, onSnapshot, orderBy, addDoc, deleteDoc, doc } from 'firebase/firestore';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import EmployeeManager from '../components/EmployeeManager';

export default function AdminDashboard({ user }) {
  const [salesData, setSalesData] = useState({ totalSales: 0, totalOrders: 0, orders: [] });
  const [products, setProducts] = useState([]);
  const [newProduct, setNewProduct] = useState({ name: '', price: '', isCoffee: true, category: 'ICE' });
  const [period, setPeriod] = useState('daily');
  const [activeTab, setActiveTab] = useState('dashboard');

  useEffect(() => {
    let startDate = new Date();
    startDate.setHours(0, 0, 0, 0);

    if (period === 'daily') {
      // startDate stays at today 00:00:00
    } else if (period === 'weekly') {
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
        isCoffee: newProduct.isCoffee,
        category: newProduct.category || 'ICE'
      });
      setNewProduct({ name: '', price: '', isCoffee: true, category: 'ICE' });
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

  const generatePDF = async () => {
    if (!salesData || !salesData.orders) return;

    const doc = new jsPDF('p', 'mm', 'a4');
    const pageWidth = doc.internal.pageSize.getWidth();
    
    // --- 1. Load Logo (Async) ---
    const loadImage = (url) => {
      return new Promise((resolve) => {
        const img = new Image();
        img.src = url;
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null); // fallback if logo fails
      });
    };
    
    const logoImg = await loadImage('/logo.png');

    // --- 2. Header Section ---
    if (logoImg) {
      doc.addImage(logoImg, 'PNG', 14, 10, 20, 20);
    }
    
    doc.setFont("helvetica", "bold");
    doc.setFontSize(22);
    doc.setTextColor(0, 0, 0);
    doc.text("POSTKOTA", 38, 20);
    
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.text("Alun alun Makkatang Kalabriang, Kec. Pattalasang, Kab. Takalar", 38, 26);
    
    // Info Kanan Atas
    let periodText = 'Harian';
    if (period === 'weekly') periodText = 'Mingguan';
    if (period === 'monthly') periodText = 'Bulanan';
    if (period === 'quarterly') periodText = 'Kuartal';
    if (period === 'annually') periodText = 'Tahunan';

    doc.setFontSize(9);
    doc.text(`Dicetak: ${new Date().toLocaleString('id-ID')}`, pageWidth - 14, 18, { align: 'right' });
    doc.text(`Admin: ${user.username}`, pageWidth - 14, 24, { align: 'right' });

    // Garis Pembatas Header (Hitam)
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.5);
    doc.line(14, 34, pageWidth - 14, 34);

    // --- 3. Judul Laporan ---
    doc.setFontSize(14);
    doc.setFont("helvetica", "bold");
    doc.text(`LAPORAN KEUANGAN ${periodText.toUpperCase()}`, 14, 46);

    // --- 4. Summary Boxes ---
    // Hitung Lunas (Tunai, QRIS, Transfer) & Kasbon
    let totalTunai = 0;
    let totalQris = 0;
    let totalTransfer = 0;
    let totalKasbon = 0;

    salesData.orders.forEach(o => {
      if (o.isLoan) {
        totalKasbon += o.totalAmount;
      } else {
        if (o.paymentMethod === 'QRIS') totalQris += o.totalAmount;
        else if (o.paymentMethod === 'TRANSFER') totalTransfer += o.totalAmount;
        else totalTunai += o.totalAmount;
      }
    });

    doc.setDrawColor(0, 0, 0); // border hitam
    doc.setTextColor(0, 0, 0); // teks hitam

    // Box 1: Total Pendapatan & Transaksi
    doc.roundedRect(14, 52, 56, 25, 2, 2, 'S'); // 'S' berarti Stroke (Hanya garis pinggir)
    doc.setFontSize(8);
    doc.setFont("helvetica", "bold");
    doc.text("TOTAL PENDAPATAN", 18, 57);
    doc.setFontSize(11);
    doc.text(`Rp ${salesData.totalSales.toLocaleString('id-ID')}`, 18, 62);
    
    doc.setFontSize(8);
    doc.text("TOTAL TRANSAKSI", 18, 69);
    doc.setFontSize(10);
    doc.text(`${salesData.totalOrders} Trx`, 18, 74);

    // Box 2: Rincian Pembayaran (Lunas)
    doc.roundedRect(74, 52, 58, 25, 2, 2, 'S');
    doc.setFontSize(8);
    doc.text("PEMBAYARAN LUNAS", 78, 57);
    
    doc.setFontSize(9);
    doc.setFont("helvetica", "normal");
    doc.text(`Tunai: Rp ${totalTunai.toLocaleString('id-ID')}`, 78, 63);
    doc.text(`QRIS: Rp ${totalQris.toLocaleString('id-ID')}`, 78, 68);
    doc.text(`Transfer: Rp ${totalTransfer.toLocaleString('id-ID')}`, 78, 73);

    // Box 3: Kasbon
    doc.roundedRect(136, 52, 60, 25, 2, 2, 'S');
    doc.setFontSize(8);
    doc.setFont("helvetica", "bold");
    doc.text("PINJAMAN / KASBON", 140, 57);
    
    doc.setFontSize(9);
    doc.setFont("helvetica", "normal");
    doc.text(`Total Kasbon: Rp ${totalKasbon.toLocaleString('id-ID')}`, 140, 63);

    // --- 5. Tabel Transaksi (autoTable) ---
    const tableColumn = ["ID Transaksi", "Tanggal", "Metode / Status", "Total (Rp)"];
    const tableRows = [];

    salesData.orders.forEach(order => {
      const date = order.createdAt?.toDate ? order.createdAt.toDate().toLocaleString('id-ID') : '';
      const type = order.isLoan ? `KASBON (${order.loanCustomer || '-'})` : `LUNAS (${order.paymentMethod || 'TUNAI'})`;
      const amount = order.totalAmount.toLocaleString('id-ID');
      
      tableRows.push([
        `#${order.id.slice(0, 8).toUpperCase()}`,
        date,
        type,
        amount
      ]);
    });

    autoTable(doc, {
      head: [tableColumn],
      body: tableRows,
      startY: 80,
      theme: 'grid',
      styles: { 
        fontSize: 9, 
        cellPadding: 4,
        font: 'helvetica',
        lineColor: [0, 0, 0], // Garis tabel hitam
        lineWidth: 0.1,
        textColor: [0, 0, 0] // Teks hitam
      },
      headStyles: { 
        fillColor: [255, 255, 255], // Header tabel putih
        textColor: [0, 0, 0], // Teks header hitam
        fontStyle: 'bold',
        halign: 'center'
      },
      columnStyles: {
        0: { cellWidth: 35 },
        1: { cellWidth: 45 },
        2: { cellWidth: 'auto' },
        3: { cellWidth: 35, halign: 'right', fontStyle: 'bold' }
      }
    });

    // --- 6. Footer ---
    const finalY = doc.lastAutoTable.finalY || 80;
    doc.setFontSize(10);
    doc.setTextColor(0, 0, 0);
    doc.text("Disetujui Oleh,", pageWidth - 50, finalY + 20, { align: 'center' });
    
    // Tanda tangan
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.3);
    doc.line(pageWidth - 75, finalY + 45, pageWidth - 25, finalY + 45);
    
    doc.setFont("helvetica", "bold");
    doc.text(user.username.toUpperCase(), pageWidth - 50, finalY + 50, { align: 'center' });
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.text("Admin POSTKOTA", pageWidth - 50, finalY + 54, { align: 'center' });

    // --- 7. Save PDF ---
    doc.save(`Laporan_Postkota_${periodText}_${new Date().toISOString().slice(0,10)}.pdf`);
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
    <div className="flex flex-col md:flex-row h-screen bg-gray-50 overflow-hidden">
      {/* Sidebar / Topbar */}
      <div className="w-full md:w-64 bg-brand-900 text-white flex flex-col shrink-0 z-20">
        <div className="p-4 md:p-6 flex justify-between items-center md:block">
          <div className="flex items-center space-x-3">
            <img src="/logo.png" alt="Logo" className="w-10 h-10 object-contain rounded-full bg-white p-1" />
            <div>
              <h2 className="text-xl md:text-2xl font-bold text-brand-100">Admin Panel</h2>
              <p className="text-brand-400 text-xs md:text-sm mt-1">{user.username}</p>
            </div>
          </div>
          <button onClick={handleLogout} className="md:hidden px-3 py-1 text-sm text-brand-200 border border-brand-700 rounded hover:bg-brand-800">
            Logout
          </button>
        </div>

        <nav className="flex-none md:flex-1 flex md:flex-col overflow-x-auto md:overflow-visible bg-brand-950 md:bg-transparent md:mt-6">
          <button
            onClick={() => setActiveTab('dashboard')}
            className={`whitespace-nowrap flex-1 md:w-full text-center md:text-left px-4 md:px-6 py-3 text-sm md:text-base transition-colors ${activeTab === 'dashboard' ? 'bg-brand-800 md:border-l-4 border-b-4 md:border-b-0 border-brand-400 text-brand-50' : 'text-brand-300 hover:bg-brand-800 hover:text-white border-b-4 md:border-b-0 border-transparent'}`}
          >
            Dashboard
          </button>
          <button
            onClick={() => setActiveTab('loans')}
            className={`whitespace-nowrap flex-1 md:w-full text-center md:text-left px-4 md:px-6 py-3 text-sm md:text-base transition-colors ${activeTab === 'loans' ? 'bg-brand-800 md:border-l-4 border-b-4 md:border-b-0 border-brand-400 text-brand-50' : 'text-brand-300 hover:bg-brand-800 hover:text-white border-b-4 md:border-b-0 border-transparent'}`}
          >
            Pinjaman
          </button>
          <button
            onClick={() => setActiveTab('menu')}
            className={`whitespace-nowrap flex-1 md:w-full text-center md:text-left px-4 md:px-6 py-3 text-sm md:text-base transition-colors ${activeTab === 'menu' ? 'bg-brand-800 md:border-l-4 border-b-4 md:border-b-0 border-brand-400 text-brand-50' : 'text-brand-300 hover:bg-brand-800 hover:text-white border-b-4 md:border-b-0 border-transparent'}`}
          >
            Menu
          </button>
          <button
            onClick={() => setActiveTab('employees')}
            className={`whitespace-nowrap flex-1 md:w-full text-center md:text-left px-4 md:px-6 py-3 text-sm md:text-base transition-colors ${activeTab === 'employees' ? 'bg-brand-800 md:border-l-4 border-b-4 md:border-b-0 border-brand-400 text-brand-50' : 'text-brand-300 hover:bg-brand-800 hover:text-white border-b-4 md:border-b-0 border-transparent'}`}
          >
            Karyawan
          </button>
        </nav>

        <div className="hidden md:block p-6">
          <button onClick={handleLogout} className="w-full py-2 text-brand-200 bg-brand-800 rounded hover:bg-brand-700 transition-colors">
            Logout
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto">
        {activeTab === 'dashboard' && (
          <div className="p-4 md:p-8">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-6 md:mb-8 gap-4">
              <h1 className="text-2xl md:text-3xl font-bold text-gray-800">Sales Overview</h1>
              <div className="flex flex-col md:flex-row w-full md:w-auto gap-3">
                <button 
                  onClick={generatePDF}
                  className="px-4 py-2 bg-brand-600 text-white rounded-lg hover:bg-brand-700 shadow-sm font-semibold flex items-center justify-center gap-2 transition-colors"
                >
                  ⬇️ Download Laporan Keuangan
                </button>
                <select 
                  value={period} 
                  onChange={e => setPeriod(e.target.value)}
                  className="px-4 py-2 border rounded-lg bg-white focus:ring-brand-500 focus:border-brand-500 shadow-sm"
                >
                  <option value="daily">Harian</option>
                  <option value="weekly">Mingguan</option>
                  <option value="monthly">Bulanan</option>
                  <option value="quarterly">Kuartal</option>
                  <option value="annually">Tahunan</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 md:gap-6 mb-6 md:mb-8">
              <div className="p-5 md:p-6 bg-white rounded-2xl shadow-sm border border-gray-100">
                <p className="text-xs md:text-sm font-medium text-gray-500 uppercase tracking-wider mb-1">Total Penjualan</p>
                <h3 className="text-2xl md:text-4xl font-bold text-gray-800">Rp {salesData.totalSales.toLocaleString()}</h3>
              </div>
              <div className="p-5 md:p-6 bg-white rounded-2xl shadow-sm border border-gray-100">
                <p className="text-xs md:text-sm font-medium text-gray-500 uppercase tracking-wider mb-1">Total Transaksi</p>
                <h3 className="text-2xl md:text-4xl font-bold text-gray-800">{salesData.totalOrders}</h3>
              </div>
            </div>

            <div className="bg-white p-4 md:p-6 rounded-2xl shadow-sm border border-gray-100 mb-6 md:mb-8 h-64 md:h-96">
              <h3 className="text-base md:text-lg font-bold text-gray-800 mb-4 md:mb-6">Grafik Penjualan</h3>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
                  <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fill: '#6b7280' }} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fill: '#6b7280' }} tickFormatter={(value) => `Rp${value / 1000}k`} />
                  <Tooltip cursor={{ fill: '#f3f4f6' }} contentStyle={{ borderRadius: '0.5rem', border: 'none', boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)' }} />
                  <Bar dataKey="sales" fill="#a37c68" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
              <div className="px-4 md:px-6 py-4 md:py-5 border-b border-gray-100">
                <h3 className="text-base md:text-lg font-bold text-gray-800">Transaksi Terbaru</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[500px]">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-4 md:px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">ID</th>
                      <th className="px-4 md:px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Tanggal</th>
                      <th className="px-4 md:px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Tipe</th>
                      <th className="px-4 md:px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {salesData.orders.slice(0, 10).map(order => (
                      <tr key={order.id} className="hover:bg-gray-50">
                        <td className="px-4 md:px-6 py-3 md:py-4 whitespace-nowrap text-xs md:text-sm text-gray-900">#{order.id.slice(0, 8)}</td>
                        <td className="px-4 md:px-6 py-3 md:py-4 whitespace-nowrap text-xs md:text-sm text-gray-500">
                          {order.createdAt?.toDate ? order.createdAt.toDate().toLocaleString() : ''}
                        </td>
                        <td className="px-4 md:px-6 py-3 md:py-4 whitespace-nowrap text-xs md:text-sm">
                          {order.isLoan ? (
                            <span className="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-red-100 text-red-800">Pinjaman</span>
                          ) : (
                            <span className="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-green-100 text-green-800">
                              Lunas ({order.paymentMethod || 'TUNAI'})
                            </span>
                          )}
                        </td>
                        <td className="px-4 md:px-6 py-3 md:py-4 whitespace-nowrap text-xs md:text-sm text-gray-900 text-right font-medium">Rp {order.totalAmount.toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'loans' && (
          <div className="p-4 md:p-8">
            <h1 className="text-2xl md:text-3xl font-bold text-gray-800 mb-6 md:mb-8">Manajemen Pinjaman</h1>
            <div className="bg-white p-6 md:p-8 text-center text-gray-500 rounded-2xl border border-gray-100 text-sm md:text-base">
              Data Pinjaman ditarik dari Firestore `loans` collection
            </div>
          </div>
        )}

        {activeTab === 'menu' && (
          <div className="p-4 md:p-8">
            <h1 className="text-2xl md:text-3xl font-bold text-gray-800 mb-6 md:mb-8">Manajemen Menu & Stok</h1>

            <div className="flex flex-col xl:flex-row gap-6 md:gap-8">
              {/* Form Tambah Menu */}
              <div className="w-full xl:w-1/3 bg-white p-5 md:p-6 rounded-2xl shadow-sm border border-gray-100 h-fit">
                <h3 className="text-base md:text-lg font-bold text-gray-800 mb-4">Tambah Menu Baru</h3>
                <form onSubmit={handleAddProduct} className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Nama Menu</label>
                    <input
                      type="text"
                      required
                      className="w-full px-4 py-2 mt-1 border rounded-lg focus:ring-brand-500 focus:border-brand-500"
                      value={newProduct.name}
                      onChange={e => setNewProduct({ ...newProduct, name: e.target.value })}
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
                      onChange={e => setNewProduct({ ...newProduct, price: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Kategori Menu</label>
                    <select
                      className="w-full px-4 py-2 mt-1 border rounded-lg focus:ring-brand-500 focus:border-brand-500 bg-white"
                      value={newProduct.category}
                      onChange={e => setNewProduct({ ...newProduct, category: e.target.value })}
                    >
                      <option value="ICE">A. ICE (Dingin)</option>
                      <option value="HOT">B. HOT (Panas)</option>
                      <option value="LAINNYA">C. Lainnya</option>
                    </select>
                  </div>
                  <div className="flex items-center mt-2">
                    <input
                      type="checkbox"
                      id="isCoffee"
                      className="w-4 h-4 text-brand-600 rounded focus:ring-brand-500"
                      checked={newProduct.isCoffee}
                      onChange={e => setNewProduct({ ...newProduct, isCoffee: e.target.checked })}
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
              <div className="w-full xl:w-2/3 bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
                <div className="px-4 md:px-6 py-4 md:py-5 border-b border-gray-100">
                  <h3 className="text-base md:text-lg font-bold text-gray-800">Daftar Menu Saat Ini</h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Nama Menu</th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Harga</th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Kategori</th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Cup/Bahan</th>
                        <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {products.length === 0 ? (
                        <tr>
                          <td colSpan="5" className="px-6 py-8 text-center text-sm text-gray-500">Belum ada menu yang ditambahkan</td>
                        </tr>
                      ) : (
                        products.map(product => (
                          <tr key={product.id} className="hover:bg-gray-50">
                            <td className="px-4 md:px-6 py-3 md:py-4 whitespace-nowrap text-xs md:text-sm font-medium text-gray-900">{product.name}</td>
                            <td className="px-4 md:px-6 py-3 md:py-4 whitespace-nowrap text-xs md:text-sm text-gray-500">Rp {product.price.toLocaleString()}</td>
                            <td className="px-4 md:px-6 py-3 md:py-4 whitespace-nowrap text-xs md:text-sm font-semibold text-brand-600">
                              {product.category || 'ICE'}
                            </td>
                            <td className="px-4 md:px-6 py-3 md:py-4 whitespace-nowrap text-xs md:text-sm">
                              {product.isCoffee ? (
                                <span className="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-brand-100 text-brand-800">Pakai Cup</span>
                              ) : (
                                <span className="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-gray-100 text-gray-800">Tanpa Cup</span>
                              )}
                            </td>
                            <td className="px-4 md:px-6 py-3 md:py-4 whitespace-nowrap text-xs md:text-sm text-right">
                              <button
                                onClick={() => handleDeleteProduct(product.id)}
                                className="text-red-500 hover:text-red-700 font-medium p-1 -m-1"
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
          </div>
        )}

        {activeTab === 'employees' && <EmployeeManager />}
      </div>
    </div>
  );
}
