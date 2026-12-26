
import { initializeApp } from "https://www.gstatic.com/firebasejs/12.0.0/firebase-app.js";

import { getAuth } from "https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js";

import { getFirestore } from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyDhg4pV-6FjPyeasXMQtLyKM85inYZ5LL8",
  authDomain: "medibook-irbid.firebaseapp.com",
  projectId: "medibook-irbid",
  storageBucket: "medibook-irbid.firebasestorage.app",
  messagingSenderId: "196249483441",
  appId: "1:196249483441:web:a7f8d6deff93a254428a90",
  measurementId: "G-L8CC7C6ZRY"
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);

export const db = getFirestore(app);

