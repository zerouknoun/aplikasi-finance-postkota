import { useState, useEffect } from 'react';
import { db, auth } from '../firebase';
import { collection, getDocs, onSnapshot, addDoc, setDoc, doc, updateDoc, increment, serverTimestamp, query, where } from 'firebase/firestore';
import { Capacitor } from '@capacitor/core';

export default function CashierDashboard({ user }) {
  const [products, setProducts] = useState([]);
  const [cart, setCart] = useState([]);
  const [discount, setDiscount] = useState(null);
  const [isLoan, setIsLoan] = useState(false);
  const [loanCustomer, setLoanCustomer] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('TUNAI');
  const [amountPaid, setAmountPaid] = useState('');
  const [showReceipt, setShowReceipt] = useState(false);
  const [lastOrder, setLastOrder] = useState(null);
  
  // Printer Settings
  const [showPrinterSettings, setShowPrinterSettings] = useState(false);
  const [devices, setDevices] = useState([]);
  const [selectedPrinter, setSelectedPrinter] = useState(localStorage.getItem('printerMac') || '');
  const [printerStatus, setPrinterStatus] = useState('');
  
  // Expenses & End Shift
  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [expenseName, setExpenseName] = useState('');
  const [expenseAmount, setExpenseAmount] = useState('');
  
  const [showEndShiftModal, setShowEndShiftModal] = useState(false);
  const [endShiftReport, setEndShiftReport] = useState('');
  
  useEffect(() => {
    const unsubscribe = onSnapshot(collection(db, 'products'), (snapshot) => {
      const productsData = [];
      snapshot.forEach((doc) => {
        productsData.push({ id: doc.id, ...doc.data() });
      });
      setProducts(productsData);
    }, (err) => {
      console.error("Error fetching products:", err);
    });

    return () => unsubscribe();
  }, []);

  const addToCart = (product) => {
    setCart(prev => {
      const existing = prev.find(item => item.productId === product.id);
      if (existing) {
        return prev.map(item => item.productId === product.id 
          ? { ...item, quantity: item.quantity + 1 } 
          : item
        );
      }
      return [...prev, { productId: product.id, name: product.name, price: product.price, quantity: 1, isCoffee: product.isCoffee, category: product.category || 'ICE' }];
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

      // Write Order (Tidak di-await agar tidak freeze saat offline)
      const orderRef = doc(collection(db, 'orders'));
      setDoc(orderRef, {
        shiftId,
        cashierId: user.id,
        totalAmount,
        items: cart,
        isLoan,
        loanCustomer: isLoan ? loanCustomer : null,
        paymentMethod: isLoan ? null : paymentMethod,
        createdAt: serverTimestamp()
      });

      // Write Loan if needed
      if (isLoan && loanCustomer) {
        setDoc(doc(collection(db, 'loans')), {
          customerName: loanCustomer,
          amount: totalAmount,
          status: 'UNPAID',
          createdAt: serverTimestamp()
        });
      }

      // Update Shift cups
      if (cupsUsed > 0) {
        updateDoc(doc(db, 'shifts', shiftId), {
          cupsUsed: increment(cupsUsed)
        });
      }

      if (Capacitor.isNativePlatform()) {
        setLastOrder({
          id: orderRef.id,
          items: [...cart],
          totalAmount,
          isLoan,
          loanCustomer,
          paymentMethod: isLoan ? 'KASBON' : paymentMethod,
          cashierName: user.username,
          date: new Date()
        });
        setShowReceipt(true);
      } else {
        alert('Order placed successfully!');
      }

      setCart([]);
      setIsLoan(false);
      setLoanCustomer('');
      setPaymentMethod('TUNAI');
      setAmountPaid('');
    } catch (err) {
      console.error(err);
      alert('Checkout failed');
    }
  };

  const confirmEndShift = async () => {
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

  const generateEndShiftReport = async () => {
    const shiftId = localStorage.getItem('activeShiftId');
    if (!shiftId) {
      alert("Shift tidak valid");
      return;
    }

    try {
      // Ambil Orders
      const qOrders = query(collection(db, 'orders'), where('shiftId', '==', shiftId));
      const snapOrders = await getDocs(qOrders);
      
      let totalCups = 0;
      let totalQris = 0;
      let totalCash = 0;
      let totalKasbon = 0;
      let iceItems = {};
      let hotItems = {};
      let lainnyaItems = {};

      snapOrders.forEach(doc => {
         const order = doc.data();
         if (order.isLoan) totalKasbon += order.totalAmount;
         else if (order.paymentMethod === 'QRIS') totalQris += order.totalAmount;
         else totalCash += order.totalAmount;

         order.items.forEach(item => {
            if (item.isCoffee) totalCups += item.quantity;
            const cat = item.category || 'ICE';
            const name = item.name.toUpperCase();
            if (cat === 'HOT') {
               hotItems[name] = (hotItems[name] || 0) + item.quantity;
            } else if (cat === 'ICE') {
               iceItems[name] = (iceItems[name] || 0) + item.quantity;
            } else {
               lainnyaItems[name] = (lainnyaItems[name] || 0) + item.quantity;
            }
         });
      });

      // Ambil Expenses
      const qExp = query(collection(db, 'expenses'), where('shiftId', '==', shiftId));
      const snapExp = await getDocs(qExp);
      const expList = [];
      snapExp.forEach(doc => expList.push(doc.data()));

      // Format Tanggal
      const days = ['Minggu','Senin','Selasa','Rabu','Kamis','Jumat','Sabtu'];
      const months = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
      const d = new Date();
      const dateStr = `${days[d.getDay()]}/${d.getDate()}/${months[d.getMonth()]}/${d.getFullYear()}`;

      // Susun Laporan
      let report = `LAPORAN PENJUALAN KOTA\n`;
      report += `(${user.username})\n`;
      report += `${dateStr} __________\n`;
      report += `(${totalCups} cup)\n`;
      report += `________\n`;
      report += `PENJUALAN\n`;
      
      report += `A. ICE\n`;
      Object.keys(iceItems).forEach(k => report += `- ${k} : ${iceItems[k]}\n`);
      if(Object.keys(iceItems).length === 0) report += `-\n`;
      report += `\n`;

      report += `B. HOT\n`;
      Object.keys(hotItems).forEach(k => report += `• ${k} : ${hotItems[k]}\n`);
      if(Object.keys(hotItems).length === 0) report += `-\n`;
      report += `\n`;

      report += `C. Gelas / Lainnya\n`;
      Object.keys(lainnyaItems).forEach(k => report += `- ${k} : ${lainnyaItems[k]}\n`);
      if(Object.keys(lainnyaItems).length === 0) report += `-\n`;
      report += `\n`;

      const grandTotal = totalQris + totalCash + totalKasbon;
      report += `Total keseluruhan : ${grandTotal.toLocaleString()}\n`;
      report += `Total Qris    : ${totalQris.toLocaleString()}\n`;
      report += `Total CASH : ${totalCash.toLocaleString()}\n`;
      report += `Total kasbong : ${totalKasbon.toLocaleString()}\n`;
      report += `\n`;

      report += `Belanja:\n`;
      expList.forEach(ex => {
         report += `${ex.itemName} ${ex.amount.toLocaleString()}\n`;
      });
      if(expList.length === 0) report += `-\n`;
      report += `\n`;

      report += `*Barista\n`;
      report += `(${user.username})\n`;

      setEndShiftReport(report);
      setShowEndShiftModal(true);
    } catch (err) {
      console.error(err);
      alert('Gagal membuat laporan: ' + err.message);
    }
  };

  const handleAddExpense = async (e) => {
    e.preventDefault();
    const shiftId = localStorage.getItem('activeShiftId');
    if (!shiftId || !expenseName || !expenseAmount) return;

    try {
      const expenseRef = doc(collection(db, 'expenses'));
      setDoc(expenseRef, {
        shiftId,
        cashierId: user.id,
        itemName: expenseName,
        amount: Number(expenseAmount),
        createdAt: serverTimestamp()
      });
      alert('Pengeluaran berhasil dicatat!');
      setExpenseName('');
      setExpenseAmount('');
      setShowExpenseModal(false);
    } catch (err) {
      console.error(err);
      alert('Gagal mencatat pengeluaran');
    }
  };

  const loadDevices = () => {
    if (window.bluetoothSerial) {
      setPrinterStatus('Memeriksa status Bluetooth...');
      
      window.bluetoothSerial.enable(
        () => {
          setPrinterStatus('Memuat perangkat tersimpan...');
          window.bluetoothSerial.list(
            (paired) => {
              setDevices(paired);
              setPrinterStatus('Mencari printer baru di sekitar (Mohon tunggu 12 detik)... Pastikan GPS/Lokasi HP Anda ON!');
              
              window.bluetoothSerial.discoverUnpaired(
                (unpaired) => {
                  const all = [...paired, ...unpaired];
                  const unique = Array.from(new Map(all.map(item => [item.address, item])).values());
                  setDevices(unique);
                  setPrinterStatus('');
                },
                (err) => {
                  setPrinterStatus('Pencarian baru gagal: ' + err + ' (Pastikan Izin Lokasi / GPS ON)');
                }
              );
            },
            (error) => setPrinterStatus('Gagal membaca bluetooth tersimpan: ' + error)
          );
        },
        (err) => {
          setPrinterStatus('Bluetooth belum aktif atau izin ditolak: ' + err);
        }
      );
    } else {
      setPrinterStatus('Cordova Bluetooth Plugin tidak tersedia (Bukan Android Native)');
    }
  };

  const savePrinter = (mac) => {
    setSelectedPrinter(mac);
    localStorage.setItem('printerMac', mac);
    setPrinterStatus('Printer disimpan!');
  };

  const printReceipt = () => {
    if (!selectedPrinter) {
      alert('Pilih printer bluetooth terlebih dahulu di pengaturan!');
      setShowPrinterSettings(true);
      return;
    }
    if (!window.bluetoothSerial) {
      alert('Plugin bluetooth tidak tersedia. Tes ini hanya berjalan di Android yang sudah di-build.');
      return;
    }

    const padRight = (str, len) => (str + ' '.repeat(len)).substring(0, len);
    const padLeft = (str, len) => (' '.repeat(len) + str).slice(-len);
    
    // Format 32 karakter per baris (58mm)
    let text = '\x1B\x61\x01'; // Rata Tengah
    text += 'POSTKOTA\n';
    text += 'Alun alun Makkatang Kalabriang\n';
    text += 'Kec. Pattalasang, Kab. Takalar\n';
    text += '\x1B\x61\x00'; // Rata Kiri
    text += '-'.repeat(32) + '\n';
    text += `Kasir: ${lastOrder.cashierName}\n`;
    text += `${lastOrder.date.toLocaleString()}\n`;
    text += `Tipe : ${lastOrder.paymentMethod}\n`;
    text += '-'.repeat(32) + '\n';
    
    lastOrder.items.forEach(item => {
       text += `${item.name}\n`;
       const qtyPrice = `${item.quantity} x ${item.price.toLocaleString()}`;
       const total = `${(item.quantity * item.price).toLocaleString()}`;
       text += padRight(qtyPrice, 20) + padLeft(total, 12) + '\n';
    });
    
    text += '-'.repeat(32) + '\n';
    text += '\x1B\x61\x02'; // Rata Kanan
    text += `TOTAL: Rp ${lastOrder.totalAmount.toLocaleString()}\n`;
    
    if (lastOrder.isLoan) {
      text += `KASBON OLEH: ${lastOrder.loanCustomer}\n`;
    }
    
    text += '\x1B\x61\x01'; // Rata Tengah
    text += '\nTerima kasih atas kunjungannya!\n\n\n\n';

    setPrinterStatus('Menghubungkan ke printer...');
    window.bluetoothSerial.connect(
      selectedPrinter,
      () => {
         window.bluetoothSerial.write(
           text,
           () => {
              window.bluetoothSerial.disconnect();
              setPrinterStatus('');
              alert('Struk berhasil dicetak!');
           },
           (err) => alert('Gagal mengirim data: ' + err)
         );
      },
      (err) => alert('Gagal terhubung ke printer: ' + err)
    );
  };

  return (
    <div className="flex flex-col lg:flex-row h-screen bg-gray-50 overflow-hidden">
      {/* Kiri: Area Produk */}
      <div className="flex-1 p-4 lg:p-6 overflow-y-auto">
        <div className="flex justify-between items-center mb-3 lg:mb-6">
          <div className="flex items-center space-x-2 lg:space-x-3">
            <img src="/logo.png" alt="Logo" className="w-8 h-8 lg:w-10 lg:h-10 object-contain rounded-full bg-white p-1 shadow-sm" />
            <h1 className="text-lg lg:text-2xl font-bold text-gray-800">Menu</h1>
          </div>
          <div className="flex items-center space-x-1 lg:space-x-2">
            <button 
              onClick={() => setShowExpenseModal(true)} 
              className="px-2 py-1.5 lg:px-3 lg:py-2 text-xs lg:text-base text-gray-700 bg-white border rounded-lg hover:bg-gray-50 flex items-center shadow-sm"
            >
              🛒 Belanja
            </button>
            <button 
              onClick={() => {
                setShowPrinterSettings(true);
                loadDevices();
              }} 
              className="px-2 py-1.5 lg:px-3 lg:py-2 text-xs lg:text-base text-gray-700 bg-white border rounded-lg hover:bg-gray-50 flex items-center shadow-sm"
            >
              ⚙️ Printer
            </button>
            <button onClick={generateEndShiftReport} className="px-2 py-1.5 lg:px-4 text-xs lg:text-base text-white bg-red-600 rounded-lg hover:bg-red-700 shadow-sm">
              End Shift
            </button>
          </div>
        </div>
        
        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-2 lg:gap-6 pb-4">
          {products.map(p => (
            <div key={p.id} onClick={() => addToCart(p)} className="p-2 lg:p-4 bg-white rounded-xl shadow-sm cursor-pointer hover:shadow-md transition-shadow active:scale-95">
              <div className="h-16 lg:h-32 bg-brand-100 rounded-lg flex items-center justify-center mb-2 lg:mb-3">
                <span className="text-2xl lg:text-4xl">☕</span>
              </div>
              <h3 className="font-semibold text-gray-800 text-xs lg:text-base line-clamp-2 leading-tight">{p.name}</h3>
              <p className="text-brand-600 font-bold text-xs lg:text-base mt-1">Rp {p.price.toLocaleString()}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Kanan / Bawah: Area Keranjang */}
      <div className="w-full lg:w-96 bg-white border-t lg:border-t-0 lg:border-l shadow-[0_-4px_10px_rgba(0,0,0,0.05)] lg:shadow-xl flex flex-col h-[40vh] lg:h-full shrink-0 relative z-10">
        <div className="p-3 lg:p-6 border-b shrink-0 bg-white flex justify-between items-center">
          <div>
            <h2 className="text-base lg:text-xl font-bold text-gray-800">Pesanan Saat Ini</h2>
            <p className="text-[10px] lg:text-sm text-gray-500">Kasir: {user.username}</p>
          </div>
          <div className="bg-brand-100 text-brand-700 px-2 py-1 lg:px-3 lg:py-1 rounded-full text-xs lg:text-sm font-bold">
            {cart.reduce((sum, item) => sum + item.quantity, 0)} Item
          </div>
        </div>
        
        <div className="flex-1 p-3 lg:p-6 overflow-y-auto bg-gray-50/50">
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

        <div className="p-3 lg:p-6 bg-white border-t shrink-0">
          
          {/* Payment Method Selector */}
          {!isLoan && (
            <div className="mb-2 lg:mb-4">
              <label className="block text-xs lg:text-sm font-medium text-gray-700 mb-2">Metode Pembayaran</label>
              <div className="grid grid-cols-3 gap-2">
                {['TUNAI', 'QRIS', 'TRANSFER'].map(method => (
                  <button
                    key={method}
                    onClick={() => setPaymentMethod(method)}
                    className={`py-2 text-xs lg:text-sm font-semibold rounded-lg transition-colors ${
                      paymentMethod === method 
                        ? 'bg-brand-600 text-white shadow-md' 
                        : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                    }`}
                  >
                    {method}
                  </button>
                ))}
              </div>
            </div>
          )}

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

          {!isLoan && paymentMethod === 'TUNAI' && (
            <div className="mb-2 lg:mb-4 bg-gray-50 p-2 lg:p-3 rounded-lg border border-gray-100">
              <label className="block text-[10px] lg:text-sm font-medium text-gray-700 mb-1">Uang Diterima (Rp)</label>
              <input 
                type="number" 
                className="w-full px-2 py-1 lg:px-3 lg:py-2 border rounded focus:ring-brand-500 font-bold text-sm lg:text-base"
                value={amountPaid}
                onChange={e => setAmountPaid(e.target.value)}
                placeholder="0"
              />
              {amountPaid && Number(amountPaid) >= calculateTotal() && (
                <div className="mt-1 flex justify-between text-xs lg:text-sm">
                  <span className="text-gray-600">Kembali:</span>
                  <span className="font-bold text-green-600 text-sm lg:text-base">Rp {(Number(amountPaid) - calculateTotal()).toLocaleString()}</span>
                </div>
              )}
            </div>
          )}

          <div className="flex justify-between items-center mb-2 lg:mb-6">
            <span className="text-sm lg:text-lg text-gray-600">Total</span>
            <span className="text-xl lg:text-2xl font-bold text-brand-600">Rp {calculateTotal().toLocaleString()}</span>
          </div>
          
          <button 
            onClick={handleCheckout} 
            disabled={cart.length === 0 || (isLoan && !loanCustomer)}
            className="w-full py-2 lg:py-4 text-white bg-brand-600 rounded-xl hover:bg-brand-700 disabled:bg-gray-400 disabled:cursor-not-allowed font-bold text-sm lg:text-lg shadow-lg transition-all active:scale-95"
          >
            {isLoan ? 'Simpan Kasbon' : 'Charge Rp ' + calculateTotal().toLocaleString()}
          </button>
        </div>
      </div>

      {/* Receipt Modal (Hanya Tampil di Android) */}
      {showReceipt && lastOrder && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-sm overflow-hidden flex flex-col max-h-[90vh]">
            
            {/* Area Struk (Bisa Diprint) */}
            <div id="receipt-print-area" className="p-6 overflow-y-auto bg-white text-black">
              <div className="text-center mb-4 border-b border-dashed border-gray-400 pb-4">
                <img src="/logo.png" alt="Logo" className="w-16 h-16 mx-auto mb-2 object-contain grayscale" />
                <h2 className="text-xl font-bold uppercase">Postkota</h2>
                <p className="text-xs text-gray-600 mt-1">Alun alun Makkatang Kalabriang<br/>Kec. Pattalasang, Kab. Takalar</p>
              </div>
              
              <div className="text-xs text-gray-600 mb-4 flex justify-between">
                <div>
                  <p>Kasir: {lastOrder.cashierName}</p>
                  <p>{lastOrder.date.toLocaleString()}</p>
                </div>
                <div className="text-right">
                  <p>#{lastOrder.id.slice(0,6)}</p>
                  <p className="font-bold mt-1">{lastOrder.paymentMethod}</p>
                </div>
              </div>

              <div className="border-b border-dashed border-gray-400 pb-3 mb-3">
                {lastOrder.items.map((item, idx) => (
                  <div key={idx} className="flex justify-between text-sm mb-1">
                    <div className="flex-1 pr-2">
                      <p>{item.name}</p>
                      <p className="text-xs text-gray-500">{item.quantity} x {item.price.toLocaleString()}</p>
                    </div>
                    <div className="font-medium">
                      {(item.quantity * item.price).toLocaleString()}
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex justify-between items-center text-lg font-bold">
                <span>TOTAL</span>
                <span>Rp {lastOrder.totalAmount.toLocaleString()}</span>
              </div>
              
              {lastOrder.isLoan && (
                <div className="mt-4 p-2 bg-gray-100 rounded text-center text-sm font-medium">
                  Kasbon oleh: {lastOrder.loanCustomer}
                </div>
              )}

              <div className="text-center mt-6 text-xs text-gray-500">
                <p>Terima kasih atas kunjungannya!</p>
              </div>
            </div>

            {/* Tombol Aksi */}
            <div className="p-4 bg-gray-50 border-t flex space-x-3 shrink-0">
              <button 
                onClick={() => setShowReceipt(false)}
                className="flex-1 py-2 bg-gray-200 text-gray-800 font-semibold rounded-lg hover:bg-gray-300"
              >
                Selesai
              </button>
              <button 
                onClick={printReceipt}
                className="flex-1 py-2 bg-brand-600 text-white font-semibold rounded-lg hover:bg-brand-700 shadow flex items-center justify-center"
              >
                🖨️ Cetak Struk
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Printer Settings Modal */}
      {showPrinterSettings && (
        <div className="fixed inset-0 bg-black/60 z-[60] flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-sm p-6 flex flex-col max-h-[90vh]">
            <h2 className="text-xl font-bold mb-4 text-gray-800">⚙️ Pengaturan Printer</h2>
            
            {printerStatus && (
              <div className="mb-4 p-2 bg-brand-50 text-brand-700 text-sm rounded">
                {printerStatus}
              </div>
            )}

            <div className="flex-1 overflow-y-auto mb-4 border rounded">
              {devices.length === 0 ? (
                <div className="p-4 text-center text-sm text-gray-500">
                  Tidak ada perangkat bluetooth. Pastikan Printer sudah di-pairing di HP Anda.
                </div>
              ) : (
                <ul className="divide-y">
                  {devices.map(dev => (
                    <li 
                      key={dev.address} 
                      onClick={() => savePrinter(dev.address)}
                      className={`p-3 cursor-pointer text-sm ${selectedPrinter === dev.address ? 'bg-brand-100 font-bold' : 'hover:bg-gray-50'}`}
                    >
                      <p>{dev.name || 'Unknown Device'}</p>
                      <p className="text-xs text-gray-500">{dev.address}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="flex space-x-3 mt-auto">
              <button 
                onClick={() => setShowPrinterSettings(false)}
                className="flex-1 py-2 border rounded-lg hover:bg-gray-50 font-semibold"
              >
                Tutup
              </button>
              <button 
                onClick={loadDevices}
                className="flex-1 py-2 bg-gray-800 text-white rounded-lg hover:bg-gray-900 font-semibold flex items-center justify-center"
              >
                🔄 Refresh
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Input Belanja */}
      {showExpenseModal && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-sm p-6">
            <h2 className="text-xl font-bold mb-4 text-gray-800">🛒 Catat Pengeluaran</h2>
            <form onSubmit={handleAddExpense} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700">Nama Barang / Keperluan</label>
                <input 
                  type="text" 
                  required
                  placeholder="Contoh: Es Batu, Susu, dll"
                  className="w-full px-4 py-2 mt-1 border rounded-lg focus:ring-brand-500 focus:border-brand-500"
                  value={expenseName}
                  onChange={e => setExpenseName(e.target.value)}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700">Nominal (Rp)</label>
                <input 
                  type="number" 
                  required
                  min="0"
                  className="w-full px-4 py-2 mt-1 border rounded-lg focus:ring-brand-500 focus:border-brand-500"
                  value={expenseAmount}
                  onChange={e => setExpenseAmount(e.target.value)}
                />
              </div>
              <div className="flex space-x-3 pt-2">
                <button 
                  type="button"
                  onClick={() => setShowExpenseModal(false)}
                  className="flex-1 py-2 border rounded-lg hover:bg-gray-50 font-semibold"
                >
                  Batal
                </button>
                <button 
                  type="submit"
                  className="flex-1 py-2 bg-brand-600 text-white rounded-lg hover:bg-brand-700 font-semibold"
                >
                  Simpan Belanja
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal End Shift Report */}
      {showEndShiftModal && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-md p-6 flex flex-col max-h-[90vh]">
            <h2 className="text-xl font-bold mb-2 text-gray-800">Laporan Akhir Shift</h2>
            <p className="text-xs text-gray-500 mb-4">Pastikan Anda telah menyalin laporan ini sebelum menutup shift.</p>
            
            <textarea 
              readOnly 
              className="w-full flex-1 p-3 border rounded bg-gray-50 text-sm font-mono whitespace-pre resize-none mb-4"
              value={endShiftReport}
            />

            <div className="flex flex-col space-y-3 mt-auto shrink-0">
              <button 
                onClick={() => {
                  navigator.clipboard.writeText(endShiftReport)
                    .then(() => alert('Laporan berhasil disalin ke WhatsApp / Clipboard!'))
                    .catch(() => alert('Gagal menyalin otomatis, silakan copy manual.'));
                }}
                className="w-full py-3 bg-green-500 text-white rounded-lg hover:bg-green-600 font-bold flex justify-center items-center shadow-md"
              >
                📋 Copy ke WhatsApp
              </button>
              <div className="flex space-x-3">
                <button 
                  onClick={() => setShowEndShiftModal(false)}
                  className="flex-1 py-2 border rounded-lg hover:bg-gray-50 font-semibold text-gray-700"
                >
                  Batal
                </button>
                <button 
                  onClick={confirmEndShift}
                  className="flex-1 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 font-bold shadow-md"
                >
                  🔒 Tutup Shift
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
