// ========== FIREBASE CONFIGURATION ==========
const firebaseConfig = {
  apiKey: "AIzaSyAbVzoDqXe3OPcOhD61aZfE157g875Sr9s",
  authDomain: "link-baba-7899c.firebaseapp.com",
  projectId: "link-baba-7899c",
  storageBucket: "link-baba-7899c.firebasestorage.app",
  messagingSenderId: "505276789413",
  appId: "1:505276789413:web:507c3a51f083b7f97f934c",
  measurementId: "G-4SL65RFJ01"
};

if (!firebase.apps.length) {
  firebase.initializeApp(firebaseConfig);
}
const db = firebase.firestore();
const auth = firebase.auth();

const ADMIN_SECRET = "admin124";

console.log("Firebase initialized:", db ? "✅ Success" : "❌ Failed");