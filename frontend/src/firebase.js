import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { getAuth } from "firebase/auth";

// TODO: Replace with your actual Firebase config from Firebase Console
const firebaseConfig = {
  apiKey: "AIzaSyAueRv5UeVQ6Bj6yRv7EhUxl2-lbtTyPsk",
  authDomain: "postkota-2899f.firebaseapp.com",
  projectId: "postkota-2899f",
  storageBucket: "postkota-2899f.firebasestorage.app",
  messagingSenderId: "149946310724",
  appId: "1:149946310724:web:d7b217d05e08fd89881c11",
  measurementId: "G-TRZQNM610V"
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);
