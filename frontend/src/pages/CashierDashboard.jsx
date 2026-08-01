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
    <div className="flex h-screen bg-gray-50">
      <div className="flex-1 p-6 overflow-y-auto">
        <div className="flex justify-between items-center mb-6">
          <h1 className="text-2xl font-bold text-gray-800">Menu - Kopi Takalar</h1>
          <button onClick={handleEndShift} className="px-4 py-2 text-white bg-red-600 rounded-lg hover:bg-red-700">
            End Shift
          </button>
        </div>
        
        <div className="grid grid-cols-3 gap-6">
          {products.map(p => (
            <div key={p.id} onClick={() => addToCart(p)} className="p-4 bg-white rounded-xl shadow-sm cursor-pointer hover:shadow-md transition-shadow">
              <div className="h-32 bg-brand-100 rounded-lg flex items-center justify-center mb-4">
                <span className="text-4xl">☕</span>
              </div>
              <h3 className="font-semibold text-gray-800">{p.name}</h3>
              <p className="text-brand-600 font-bold">Rp {p.price.toLocaleString()}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="w-96 bg-white border-l shadow-xl flex flex-col">
        <div className="p-6 border-b">
          <h2 className="text-xl font-bold text-gray-800">Current Order</h2>
          <p className="text-sm text-gray-500">Cashier: {user.username}</p>
        </div>
        
        <div className="flex-1 p-6 overflow-y-auto">
          {cart.map(item => (
            <div key={item.productId} className="flex justify-between items-center mb-4 pb-4 border-b">
              <div>
                <h4 className="font-medium text-gray-800">{item.name}</h4>
                <p className="text-sm text-gray-500">Rp {item.price.toLocaleString()} x {item.quantity}</p>
              </div>
              <div className="text-right">
                <p className="font-semibold text-gray-800">Rp {(item.price * item.quantity).toLocaleString()}</p>
                <button onClick={() => removeFromCart(item.productId)} className="text-sm text-red-500 hover:text-red-700">Remove</button>
              </div>
            </div>
          ))}
        </div>

        <div className="p-6 bg-gray-50">
          <div className="flex items-center justify-between mb-4">
            <label className="flex items-center space-x-2 cursor-pointer">
              <input type="checkbox" checked={isLoan} onChange={e => setIsLoan(e.target.checked)} className="rounded text-brand-600 focus:ring-brand-500" />
              <span className="text-sm text-gray-700">Catat sebagai Pinjaman</span>
            </label>
          </div>
          
          {isLoan && (
            <input 
              type="text" 
              placeholder="Nama Peminjam" 
              className="w-full px-4 py-2 mb-4 border rounded-lg focus:ring-brand-500"
              value={loanCustomer}
              onChange={e => setLoanCustomer(e.target.value)}
            />
          )}

          <div className="flex justify-between items-center mb-6">
            <span className="text-lg text-gray-600">Total</span>
            <span className="text-2xl font-bold text-brand-600">Rp {calculateTotal().toLocaleString()}</span>
          </div>
          
          <button 
            onClick={handleCheckout} 
            disabled={cart.length === 0 || (isLoan && !loanCustomer)}
            className="w-full py-4 text-white bg-brand-600 rounded-xl hover:bg-brand-700 disabled:bg-gray-400 disabled:cursor-not-allowed font-bold text-lg shadow-lg transition-all"
          >
            {isLoan ? 'Simpan Pinjaman' : 'Charge Rp ' + calculateTotal().toLocaleString()}
          </button>
        </div>
      </div>
    </div>
  );
}
