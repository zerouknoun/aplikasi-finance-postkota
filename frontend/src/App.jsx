import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { useState, useEffect } from 'react';
import Login from './pages/Login';
import CashierDashboard from './pages/CashierDashboard';
import AdminDashboard from './pages/AdminDashboard';
import ShiftInit from './pages/ShiftInit';
import { auth, db } from './firebase';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';

import { Capacitor } from '@capacitor/core';

function App() {
  const [user, setUser] = useState(() => {
    const storedUser = localStorage.getItem('user');
    return storedUser ? JSON.parse(storedUser) : null;
  });

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        try {
          const userDoc = await getDoc(doc(db, 'users', firebaseUser.uid));
          if (userDoc.exists()) {
            const userData = { id: firebaseUser.uid, ...userDoc.data() };
            localStorage.setItem('user', JSON.stringify(userData));
            setUser(userData);
          }
        } catch (err) {
          console.error("Auth restore error:", err);
        }
      } else {
        localStorage.removeItem('user');
        setUser(null);
      }
    });
    return () => unsubscribe();
  }, []);

  const isNative = Capacitor.isNativePlatform();

  return (
    <Router>
      <div className="min-h-screen bg-gray-50">
        <Routes>
          <Route path="/login" element={<Login setUser={setUser} />} />
          
          <Route path="/cashier/init" element={
            user && user.role === 'CASHIER' && isNative ? <ShiftInit user={user} /> : <Navigate to="/login" />
          } />
          
          <Route path="/cashier/*" element={
            user && user.role === 'CASHIER' && isNative ? <CashierDashboard user={user} /> : <Navigate to="/login" />
          } />
          
          <Route path="/admin/*" element={
            user && user.role === 'ADMIN' && !isNative ? <AdminDashboard user={user} /> : <Navigate to="/login" />
          } />

          <Route path="*" element={<Navigate to={user ? (isNative && user.role === 'CASHIER' ? '/cashier/init' : (!isNative && user.role === 'ADMIN' ? '/admin' : '/login')) : '/login'} />} />
        </Routes>
      </div>
    </Router>
  );
}

export default App;
