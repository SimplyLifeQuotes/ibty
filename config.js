
window.IBTY_PUSH_URL = "https://ibty-push.vercel.app";// Import the functions you need from the SDKs you need
import { initializeApp } from "firebase/app";
import { getAnalytics } from "firebase/analytics";
// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyA30VwYWnuOPB1HOv3F1AiyEmvr3r_ur64",
  authDomain: "ibty-7b1ac.firebaseapp.com",
  projectId: "ibty-7b1ac",
  storageBucket: "ibty-7b1ac.firebasestorage.app",
  messagingSenderId: "645305107250",
  appId: "1:645305107250:web:15d98c5be4688e4818cd2b",
  measurementId: "G-CGJ8MHMRZ9"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const analytics = getAnalytics(app);
