// ========== FIREBASE CONFIGURATION ==========
// REPLACE THIS WITH YOUR FIREBASE CONFIG FROM FIREBASE CONSOLE
const firebaseConfig = {
        apiKey: "AIzaSyBSaf2aLZ2GcNDPrifVaYvOpjp4akmGWak",
        authDomain: "all-necessary-links.firebaseapp.com",
        projectId: "all-necessary-links",
        storageBucket: "all-necessary-links.firebasestorage.app",
        messagingSenderId: "862033165488",
        appId: "1:862033165488:web:30059aa7b60d5d835a8f75"
    };

// Initialize Firebase
if (!firebase.apps.length) {
    firebase.initializeApp(firebaseConfig);
}
const db = firebase.firestore();

// Admin Secret (Change this!)
const ADMIN_SECRET = "admin123";

// Test Firebase connection
console.log("Firebase initialized:", db ? "✅ Success" : "❌ Failed");
