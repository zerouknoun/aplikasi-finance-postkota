import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { db, auth } from '../firebase';
import { collection, addDoc, setDoc, doc, serverTimestamp, query, where, getDocs } from 'firebase/firestore';

export default function ShiftInit({ user }) {
  const [startingCups, setStartingCups] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    const checkActiveShift = async () => {
      // Cek localStorage dulu untuk mempercepat dan mendukung offline
      const savedShiftId = localStorage.getItem('activeShiftId');
      if (savedShiftId) {
        navigate('/cashier', { replace: true });
        return;
      }

      try {
        const q = query(
          collection(db, 'shifts'), 
          where('userId', '==', user.id),
          where('status', '==', 'ACTIVE')
        );
        const querySnapshot = await getDocs(q);

        if (!querySnapshot.empty) {
          // Shift is already active, skip this screen
          localStorage.setItem('activeShiftId', querySnapshot.docs[0].id);
          navigate('/cashier', { replace: true });
        } else {
          setIsLoading(false);
        }
      } catch (err) {
        console.error("Error checking active shift:", err);
        setIsLoading(false);
      }
    };
    checkActiveShift();
  }, [user, navigate]);

  const handleStartShift = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    try {
      // Check if active shift exists
      const q = query(
        collection(db, 'shifts'), 
        where('userId', '==', user.id),
        where('status', '==', 'ACTIVE')
      );
      const querySnapshot = await getDocs(q);

      if (!querySnapshot.empty) {
        // Shift already active
        localStorage.setItem('activeShiftId', querySnapshot.docs[0].id);
        navigate('/cashier', { replace: true });
        return;
      }

      // Create new shift (Offline friendly)
      const newShiftRef = doc(collection(db, 'shifts'));
      setDoc(newShiftRef, {
        userId: user.id,
        username: user.username,
        startingCups: parseInt(startingCups),
        cupsUsed: 0,
        status: 'ACTIVE',
        startTime: serverTimestamp()
      });
      
      localStorage.setItem('activeShiftId', newShiftRef.id);
      navigate('/cashier', { replace: true });
    } catch (err) {
      console.error(err);
      setError('Failed to start shift');
      setIsLoading(false);
    }
  };

  const handleLogout = () => {
    auth.signOut();
    localStorage.removeItem('user');
    localStorage.removeItem('activeShiftId');
    window.location.href = '/login';
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gray-100">
        <div className="flex flex-col items-center">
          <div className="w-12 h-12 border-4 border-brand-500 border-t-transparent rounded-full animate-spin mb-4"></div>
          <p className="text-gray-600 font-medium">Memeriksa status shift...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-center justify-center min-h-screen bg-gray-100">
      <div className="w-full max-w-md p-8 space-y-6 bg-white rounded-2xl shadow-xl">
        <div className="text-center">
          <h2 className="text-2xl font-bold text-gray-800">Start Your Shift</h2>
          <p className="mt-2 text-sm text-gray-500">Welcome, {user.username || 'Cashier'}. Please enter the starting stock for today.</p>
        </div>
        
        {error && <div className="p-3 text-sm text-red-500 bg-red-50 rounded-lg">{error}</div>}
        
        <form className="space-y-4" onSubmit={handleStartShift}>
          <div>
            <label className="block text-sm font-medium text-gray-700">Starting Cup Count</label>
            <input
              type="number"
              min="0"
              className="w-full px-4 py-2 mt-1 border rounded-lg focus:ring-brand-500 focus:border-brand-500"
              value={startingCups}
              onChange={(e) => setStartingCups(e.target.value)}
              required
            />
          </div>
          <div className="flex space-x-3">
            <button
              type="button"
              onClick={handleLogout}
              className="w-1/3 px-4 py-2 text-gray-700 bg-gray-200 rounded-lg hover:bg-gray-300 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="w-2/3 px-4 py-2 text-white bg-brand-600 rounded-lg hover:bg-brand-700 transition-colors"
            >
              Start Shift
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
