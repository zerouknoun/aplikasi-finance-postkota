import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { auth, db } from '../firebase';
import { signInWithEmailAndPassword, createUserWithEmailAndPassword } from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';

import { Capacitor } from '@capacitor/core';

export default function Login({ setUser }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const navigate = useNavigate();

  const handleLogin = async (e) => {
    e.preventDefault();
    try {
      // 1. Authenticate with Firebase Auth
      const userCredential = await signInWithEmailAndPassword(auth, email, password);
      const firebaseUser = userCredential.user;

      // 2. Get User Role from Firestore 'users' collection
      const userDoc = await getDoc(doc(db, 'users', firebaseUser.uid));
      
      if (userDoc.exists()) {
        const userData = { id: firebaseUser.uid, ...userDoc.data() };
        const isNative = Capacitor.isNativePlatform();

        if (isNative) {
          // APLIKASI ANDROID (Hanya Kasir)
          if (userData.role !== 'CASHIER') {
            setError('Aplikasi Android ini khusus untuk Kasir.');
            auth.signOut();
            return;
          }
          localStorage.setItem('user', JSON.stringify(userData));
          setUser(userData);
          navigate('/cashier/init');
        } else {
          // WEBSITE VERCEL (Hanya Admin)
          if (userData.role !== 'ADMIN') {
            setError('Website ini khusus untuk Admin.');
            auth.signOut();
            return;
          }
          localStorage.setItem('user', JSON.stringify(userData));
          setUser(userData);
          navigate('/admin');
        }
      } else {
        setError('User role not found in database.');
      }
    } catch (err) {
      setError('Invalid email or password');
    }
  };

  const handleAutoSetup = async () => {
    try {
      setError('Sedang membuat akun Master...');
      
      // Setup Admin
      try {
        const adminCred = await createUserWithEmailAndPassword(auth, 'admin@kopitakalar.com', 'admin123');
        await setDoc(doc(db, 'users', adminCred.user.uid), {
          username: 'Admin Utama',
          role: 'ADMIN'
        });
      } catch (e) {
        if (e.code !== 'auth/email-already-in-use') throw e;
      }

      // Setup Cashier
      try {
        const kasirCred = await createUserWithEmailAndPassword(auth, 'kasir@kopitakalar.com', 'kasir123');
        await setDoc(doc(db, 'users', kasirCred.user.uid), {
          username: 'Kasir Shift',
          role: 'CASHIER'
        });
      } catch (e) {
        if (e.code !== 'auth/email-already-in-use') throw e;
      }

      setError('Akun berhasil dibuat! Silakan login.');
    } catch (err) {
      console.error(err);
      setError(`Gagal: ${err.message}. Pastikan Config Firebase benar dan Auth/Firestore sudah aktif.`);
    }
  };

  return (
    <div className="flex items-center justify-center min-h-screen bg-brand-900">
      <div className="w-full max-w-md p-8 space-y-6 bg-white rounded-2xl shadow-xl">
        <div className="text-center">
          <img src="/logo.png" alt="Logo" className="w-24 h-24 mx-auto mb-4 object-contain" />
          <h1 className="text-3xl font-bold text-brand-800">Kopi Takalar</h1>
          <p className="mt-2 text-sm text-gray-500">Sign in to your account</p>
        </div>
        
        {error && <div className="p-3 text-sm text-red-500 bg-red-50 rounded-lg">{error}</div>}
        
        <form className="space-y-4" onSubmit={handleLogin}>
          <div>
            <label className="block text-sm font-medium text-gray-700">Email</label>
            <input
              type="email"
              className="w-full px-4 py-2 mt-1 border rounded-lg focus:ring-brand-500 focus:border-brand-500"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              placeholder="admin@kopitakalar.com"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700">Password</label>
            <input
              type="password"
              className="w-full px-4 py-2 mt-1 border rounded-lg focus:ring-brand-500 focus:border-brand-500"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
          <button
            type="submit"
            className="w-full px-4 py-2 text-white bg-brand-600 rounded-lg hover:bg-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:ring-offset-2 transition-colors"
          >
            Sign In
          </button>
        </form>
        
        <div className="pt-4 mt-6 border-t border-gray-100 text-center">
          <button 
            onClick={handleAutoSetup}
            className="text-xs text-brand-600 hover:text-brand-800 underline"
          >
            Generate Akun Master Otomatis (Demo)
          </button>
        </div>
      </div>
    </div>
  );
}
