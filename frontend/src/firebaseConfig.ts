import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";
import { getFunctions } from "firebase/functions";

const firebaseConfig = {
  apiKey: "AIzaSyDHSAsazyZemTgW4NtE_ozKjSxadPwv1Uk",
  authDomain: "legisafe.firebaseapp.com",
  projectId: "legisafe",
  storageBucket: "legisafe.firebasestorage.app",
  messagingSenderId: "441747545969",
  appId: "1:441747545969:web:9da06a75f93b9668cee0d0",
  measurementId: "G-7B4SFY1JQE"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const storage = getStorage(app);
const functions = getFunctions(app, 'us-central1');

export { app, auth, db, storage, functions };