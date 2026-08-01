import { useState, useEffect } from 'react';
import { db, firebaseConfig } from '../firebase';
import { collection, query, where, onSnapshot, addDoc, deleteDoc, doc, setDoc } from 'firebase/firestore';
import { initializeApp, getApps } from 'firebase/app';
import { getAuth, createUserWithEmailAndPassword } from 'firebase/auth';

// Initialize Secondary App for creating users without logging out admin
const secondaryApp = getApps().find(app => app.name === 'Secondary') || initializeApp(firebaseConfig, 'Secondary');
const secondaryAuth = getAuth(secondaryApp);

export default function EmployeeManager() {
  const [employees, setEmployees] = useState([]);
  const [activeShifts, setActiveShifts] = useState({});
  const [orders, setOrders] = useState([]);

  const [showAddModal, setShowAddModal] = useState(false);
  const [newEmp, setNewEmp] = useState({ name: '', email: '', password: '', role: 'CASHIER' });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Fetch employees and their active shifts
  useEffect(() => {
    // 1. Fetch Employees
    const qEmp = query(collection(db, 'users'));
    const unsubEmp = onSnapshot(qEmp, (snap) => {
      const arr = [];
      snap.forEach(d => arr.push({ id: d.id, ...d.data() }));
      setEmployees(arr.filter(u => u.role !== 'ADMIN' || u.id === 'currentAdminId')); // Admin can see cashiers. For simplicity, we just filter role !== admin unless needed
    });

    // 2. Fetch Active Shifts
    const qShifts = query(collection(db, 'shifts'), where('status', '==', 'OPEN'));
    const unsubShifts = onSnapshot(qShifts, (snap) => {
      const shiftsObj = {};
      snap.forEach(d => {
        const data = d.data();
        shiftsObj[data.cashierId] = { id: d.id, ...data, cupsUsed: 0 };
      });
      setActiveShifts(shiftsObj);
    });

    // 3. Fetch Today's Orders to calculate cups used
    let startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const qOrders = query(collection(db, 'orders'), where('createdAt', '>=', startOfDay));
    const unsubOrders = onSnapshot(qOrders, (snap) => {
      const arr = [];
      snap.forEach(d => arr.push({ id: d.id, ...d.data() }));
      setOrders(arr);
    });

    return () => { unsubEmp(); unsubShifts(); unsubOrders(); };
  }, []);

  // Calculate live cups
  const getShiftData = (cashierId) => {
    const shift = activeShifts[cashierId];
    if (!shift) return null;

    let cupsUsed = 0;
    orders.forEach(order => {
      if (order.shiftId === shift.id) {
        order.items?.forEach(item => {
          if (item.isCoffee) cupsUsed += item.quantity;
        });
      }
    });
    return { ...shift, cupsUsed };
  };

  const handleGeneratePassword = () => {
    const randomPass = Math.random().toString(36).slice(-8);
    setNewEmp({ ...newEmp, password: randomPass });
  };

  const handleAddEmployee = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      // Create user in secondary auth
      const cred = await createUserWithEmailAndPassword(secondaryAuth, newEmp.email, newEmp.password);
      
      // Save to Firestore
      await setDoc(doc(db, 'users', cred.user.uid), {
        username: newEmp.name,
        role: newEmp.role,
        email: newEmp.email
      });

      setShowAddModal(false);
      setNewEmp({ name: '', email: '', password: '', role: 'CASHIER' });
    } catch (err) {
      console.error(err);
      setError(err.message);
    }
    setLoading(false);
  };

  const handleDeleteEmployee = async (id, role) => {
    if (role === 'ADMIN') {
      alert('Tidak bisa menghapus akun Admin dari sini.');
      return;
    }
    if (window.confirm('Yakin ingin mencabut akses karyawan ini? Mereka tidak akan bisa login lagi.')) {
      await deleteDoc(doc(db, 'users', id));
    }
  };

  return (
    <div className="p-4 md:p-8">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl md:text-3xl font-bold text-gray-800">Manajemen Karyawan</h1>
        <button 
          onClick={() => setShowAddModal(true)}
          className="px-4 py-2 bg-brand-600 text-white rounded hover:bg-brand-700 font-medium shadow-sm transition-colors"
        >
          + Tambah Karyawan
        </button>
      </div>

      <div className="bg-white rounded-xl shadow overflow-hidden border border-gray-100">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-100 text-gray-600 text-sm">
                <th className="p-4 font-semibold">Nama</th>
                <th className="p-4 font-semibold">Role</th>
                <th className="p-4 font-semibold">Status Shift</th>
                <th className="p-4 font-semibold">Pemakaian Cup</th>
                <th className="p-4 font-semibold text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {employees.filter(emp => emp.role === 'CASHIER').map(emp => {
                const shiftData = getShiftData(emp.id);
                return (
                  <tr key={emp.id} className="hover:bg-gray-50 transition-colors">
                    <td className="p-4">
                      <div className="font-medium text-gray-800">{emp.username}</div>
                      <div className="text-xs text-gray-500">{emp.email || 'No email'}</div>
                    </td>
                    <td className="p-4 text-sm text-gray-600">{emp.role}</td>
                    <td className="p-4">
                      {shiftData ? (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800">
                          <span className="w-2 h-2 mr-1.5 bg-green-500 rounded-full animate-pulse"></span>
                          ON SHIFT
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-800">
                          OFF SHIFT
                        </span>
                      )}
                    </td>
                    <td className="p-4">
                      {shiftData ? (
                        <div className="flex items-center space-x-2">
                          <div className="text-xl font-bold text-brand-600">{shiftData.cupsUsed}</div>
                          <div className="text-sm text-gray-500">/ {shiftData.startingCups} cup</div>
                        </div>
                      ) : (
                        <span className="text-gray-400 text-sm">-</span>
                      )}
                    </td>
                    <td className="p-4 text-right">
                      <button 
                        onClick={() => handleDeleteEmployee(emp.id, emp.role)}
                        className="text-red-500 hover:text-red-700 text-sm font-medium"
                      >
                        Hapus Akses
                      </button>
                    </td>
                  </tr>
                );
              })}
              {employees.filter(emp => emp.role === 'CASHIER').length === 0 && (
                <tr>
                  <td colSpan="5" className="p-8 text-center text-gray-500">
                    Belum ada data karyawan kasir.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showAddModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6 relative">
            <button 
              onClick={() => setShowAddModal(false)}
              className="absolute top-4 right-4 text-gray-400 hover:text-gray-600"
            >
              ✕
            </button>
            <h2 className="text-xl font-bold mb-4">Tambah Karyawan Baru</h2>
            {error && <div className="mb-4 p-3 bg-red-50 text-red-600 rounded text-sm">{error}</div>}
            
            <form onSubmit={handleAddEmployee} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Nama Lengkap</label>
                <input 
                  type="text" 
                  required
                  value={newEmp.name}
                  onChange={e => setNewEmp({...newEmp, name: e.target.value})}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-brand-500 focus:border-brand-500"
                  placeholder="Misal: Budi Santoso"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Email Karyawan</label>
                <input 
                  type="email" 
                  required
                  value={newEmp.email}
                  onChange={e => setNewEmp({...newEmp, email: e.target.value})}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-brand-500 focus:border-brand-500"
                  placeholder="kasir1@kopitakalar.com"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Role / Jabatan</label>
                <select 
                  value={newEmp.role}
                  onChange={e => setNewEmp({...newEmp, role: e.target.value})}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-brand-500 focus:border-brand-500"
                >
                  <option value="CASHIER">Kasir / Barista</option>
                  <option value="ADMIN">Admin</option>
                </select>
              </div>
              <div>
                <div className="flex justify-between mb-1">
                  <label className="block text-sm font-medium text-gray-700">Password</label>
                  <button type="button" onClick={handleGeneratePassword} className="text-xs text-brand-600 hover:underline">
                    Generate Acak
                  </button>
                </div>
                <input 
                  type="text" 
                  required
                  value={newEmp.password}
                  onChange={e => setNewEmp({...newEmp, password: e.target.value})}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-brand-500 focus:border-brand-500 font-mono"
                  placeholder="Ketik password atau Generate"
                />
              </div>
              <button 
                type="submit" 
                disabled={loading}
                className="w-full mt-6 bg-brand-600 text-white font-semibold py-2 rounded-lg hover:bg-brand-700 disabled:opacity-50"
              >
                {loading ? 'Menyimpan...' : 'Simpan Karyawan'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
