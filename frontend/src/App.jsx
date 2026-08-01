import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { useState, useEffect } from 'react';
import Login from './pages/Login';
import CashierDashboard from './pages/CashierDashboard';
import AdminDashboard from './pages/AdminDashboard';
import ShiftInit from './pages/ShiftInit';

function App() {
  const [user, setUser] = useState(null);

  useEffect(() => {
    const storedUser = localStorage.getItem('user');
    if (storedUser) {
      setUser(JSON.parse(storedUser));
    }
  }, []);

  return (
    <Router>
      <div className="min-h-screen bg-gray-50">
        <Routes>
          <Route path="/login" element={<Login setUser={setUser} />} />
          
          <Route path="/cashier/init" element={
            user && user.role === 'CASHIER' ? <ShiftInit user={user} /> : <Navigate to="/login" />
          } />
          
          <Route path="/cashier/*" element={
            user && user.role === 'CASHIER' ? <CashierDashboard user={user} /> : <Navigate to="/login" />
          } />
          
          <Route path="/admin/*" element={
            user && user.role === 'ADMIN' ? <AdminDashboard user={user} /> : <Navigate to="/login" />
          } />

          <Route path="*" element={<Navigate to={user ? (user.role === 'ADMIN' ? '/admin' : '/cashier/init') : '/login'} />} />
        </Routes>
      </div>
    </Router>
  );
}

export default App;
