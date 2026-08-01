import { useState, useEffect } from 'react';
import { db, auth } from '../firebase';
import { collection, getDocs, addDoc, doc, updateDoc, increment, serverTimestamp } from 'firebase/firestore';

export default function CashierDashboard({ user }) {
  const [products, setProducts] = useState([]);
  const [cart, setCart] = useState([]);
  const [discount, setDiscount] = useState(null);
  const [isLoan, setIsLoan] = useState(false);
  const [loanCustomer, setLoanCustomer] = useState('');
  
  useEffect(() => {
    fetchProducts();
  }, []);

  const fetchProducts = async () => {
    const querySnapshot = await getDocs(collection(db, 'products'));
    const productsData = [];
    querySnapshot.forEach((doc) => {
      productsData.push({ id: doc.id, ...doc.data() });
    });
    setProducts(productsData);
  };

  const addToCart = (product) => {
    setCart(prev => {
      const existing = prev.find(item => item.productId === product.id);
      if (existing) {
        return prev.map(item => item.productId === product.id 
          ? { ...item, quantity: item.quantity + 1 } 
          : item
        );
      }
      return [...prev, { productId: product.id, name: product.name, price: product.price, quantity: 1, isCoffee: product.isCoffee }];
    });
  };

  const removeFromCart = (productId) => {
    setCart(prev => prev.filter(item => item.productId !== productId));
  };

  const calculateTotal = () => {
    let total = cart.reduce((sum, item) => sum + (item.price * item.quantity), 0);
    if (discount) {
      if (discount.percentage) total -= (total * (discount.percentage / 100));
      if (discount.fixedAmount) total -= discount.fixedAmount;
    }
    return Math.max(0, total);
  };

  const handleCheckout = async () => {
    const shiftId = localStorage.getItem('activeShiftId');
    if (!shiftId) {
      alert("No active shift. Please login again.");
      return;
    }

    try {
      const totalAmount = calculateTotal();
      let cupsUsed = 0;
      
      cart.forEach(item => {
        if (item.isCoffee) cupsUsed += item.quantity;
      });

      // Write Order
      await addDoc(collection(db, 'orders'), {
        shiftId,
        cashierId: user.id,
        totalAmount,
        items: cart,
        isLoan,
        loanCustomer: isLoan ? loanCustomer : null,
        createdAt: serverTimestamp()
      });

      // Write Loan if needed
      if (isLoan && loanCustomer) {
        await addDoc(collection(db, 'loans'), {
          customerName: loanCustomer,
          amount: totalAmount,
          status: 'UNPAID',
          createdAt: serverTimestamp()
        });
      }

      // Update Shift cups
      if (cupsUsed > 0) {
        await updateDoc(doc(db, 'shifts', shiftId), {
          cupsUsed: increment(cupsUsed)
        });
      }

      alert('Order placed successfully!');
      setCart([]);
      setIsLoan(false);
      setLoanCustomer('');
    } catch (err) {
      console.error(err);
      alert('Checkout failed');
    }
  };

  const handleEndShift = async () => {
    const shiftId = localStorage.getItem('activeShiftId');
    if (shiftId) {
      await updateDoc(doc(db, 'shifts', shiftId), {
        status: 'CLOSED',
        endTime: serverTimestamp()
      });
    }
    localStorage.removeItem('activeShiftId');
    auth.signOut();
    localStorage.removeItem('user');
    window.location.href = '/login';
  };

  return (
    <div className="flex flex-col lg:flex-row h-screen bg-gray-50 overflow-hidden">
      {/* Kiri: Area Produk */}
      <div className="flex-1 p-4 lg:p-6 overflow-y-auto">
        <div className="flex justify-between items-center mb-4 lg:mb-6">
          <div className="flex items-center space-x-3">
            <img src="/logo.png" alt="Logo" className="w-8 h-8 lg:w-10 lg:h-10 object-contain rounded-full bg-white p-1 shadow-sm" />
            <h1 className="text-xl lg:text-2xl font-bold text-gray-800">Menu</h1>
          </div>
          <button onClick={handleEndShift} className="px-3 py-2 lg:px-4 text-sm lg:text-base text-white bg-red-600 rounded-lg hover:bg-red-700">
            End Shift
          </button>
        </div>
        
        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3 lg:gap-6 pb-4">
          {products.map(p => (
            <div key={p.id} onClick={() => addToCart(p)} className="p-3 lg:p-4 bg-white rounded-xl shadow-sm cursor-pointer hover:shadow-md transition-shadow active:scale-95">
              <div className="h-24 lg:h-32 bg-brand-100 rounded-lg flex items-center justify-center mb-3">
                <span className="text-3xl lg:text-4xl">☕</span>
              </div>
              <h3 className="font-semibold text-gray-800 text-sm lg:text-base line-clamp-2 leading-tight">{p.name}</h3>
              <p className="text-brand-600 font-bold text-sm lg:text-base mt-1">Rp {p.price.toLocaleString()}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Kanan / Bawah: Area Keranjang */}
      <div className="w-full lg:w-96 bg-white border-t lg:border-t-0 lg:border-l shadow-[0_-4px_10px_rgba(0,0,0,0.05)] lg:shadow-xl flex flex-col h-[45vh] lg:h-full shrink-0 relative z-10">
        <div className="p-4 lg:p-6 border-b shrink-0 bg-white flex justify-between items-center">
          <div>
            <h2 className="text-lg lg:text-xl font-bold text-gray-800">Pesanan Saat Ini</h2>
            <p className="text-xs lg:text-sm text-gray-500">Kasir: {user.username}</p>
          </div>
          <div className="bg-brand-100 text-brand-700 px-3 py-1 rounded-full text-sm font-bold">
            {cart.reduce((sum, item) => sum + item.quantity, 0)} Item
          </div>
        </div>
        
        <div className="flex-1 p-4 lg:p-6 overflow-y-auto bg-gray-50/50">
          {cart.length === 0 ? (
            <div className="flex h-full items-center justify-center text-gray-400 text-sm">
              Belum ada pesanan
            </div>
          ) : (
            cart.map(item => (
              <div key={item.productId} className="flex justify-between items-center mb-3 lg:mb-4 pb-3 lg:pb-4 border-b">
                <div className="flex-1 pr-2">
                  <h4 className="font-medium text-gray-800 text-sm lg:text-base leading-tight">{item.name}</h4>
                  <p className="text-xs lg:text-sm text-gray-500 mt-1">Rp {item.price.toLocaleString()} x {item.quantity}</p>
                </div>
                <div className="text-right shrink-0">
                  <p className="font-semibold text-gray-800 text-sm lg:text-base">Rp {(item.price * item.quantity).toLocaleString()}</p>
                  <button onClick={() => removeFromCart(item.productId)} className="text-xs lg:text-sm text-red-500 hover:text-red-700 mt-1 p-1 -m-1">Hapus</button>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="p-4 lg:p-6 bg-white border-t shrink-0">
          <div className="flex items-center justify-between mb-3 lg:mb-4">
            <label className="flex items-center space-x-2 cursor-pointer p-1 -m-1">
              <input type="checkbox" checked={isLoan} onChange={e => setIsLoan(e.target.checked)} className="rounded text-brand-600 focus:ring-brand-500 w-4 h-4 lg:w-5 lg:h-5" />
              <span className="text-sm lg:text-base text-gray-700">Catat Kasbon</span>
            </label>
          </div>
          
          {isLoan && (
            <input 
              type="text" 
              placeholder="Nama Peminjam" 
              className="w-full px-3 py-2 lg:px-4 lg:py-2 mb-3 lg:mb-4 border rounded-lg focus:ring-brand-500 text-sm lg:text-base"
              value={loanCustomer}
              onChange={e => setLoanCustomer(e.target.value)}
            />
          )}

          <div className="flex justify-between items-center mb-3 lg:mb-6">
            <span className="text-base lg:text-lg text-gray-600">Total</span>
            <span className="text-xl lg:text-2xl font-bold text-brand-600">Rp {calculateTotal().toLocaleString()}</span>
          </div>
          
          <button 
            onClick={handleCheckout} 
            disabled={cart.length === 0 || (isLoan && !loanCustomer)}
            className="w-full py-3 lg:py-4 text-white bg-brand-600 rounded-xl hover:bg-brand-700 disabled:bg-gray-400 disabled:cursor-not-allowed font-bold text-base lg:text-lg shadow-lg transition-all active:scale-95"
          >
            {isLoan ? 'Simpan Kasbon' : 'Charge Rp ' + calculateTotal().toLocaleString()}
          </button>
        </div>
      </div>
    </div>
  );
}
