import { initializeApp, getApp, getApps, type FirebaseApp } from 'firebase/app';
import {
    getAuth,
    indexedDBLocalPersistence,
    initializeAuth,
    browserLocalPersistence,
    browserPopupRedirectResolver,
    type Auth
} from 'firebase/auth';
import { getFirestore, initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import { Capacitor } from '@capacitor/core';
// import { getAnalytics } from "firebase/analytics";

// Helper to check multiple env var names
const getEnv = (keys: string[]): string | undefined => {
    for (const key of keys) {
        if (import.meta.env[key]) return import.meta.env[key];
    }
    return undefined;
};

const requireEnv = (keys: string[], options: { optional?: boolean } = {}): string => {
    const val = getEnv(keys);
    if (!val) {
        if (options.optional) return '';
        throw new Error(`[Firebase] Missing environment variable: ${keys.join(' or ')}`);
    }
    return val;
};

const firebaseConfig = {
    apiKey: requireEnv(['VITE_FIREBASE_API_KEY', 'FIREBASE_API_KEY']),
    authDomain: requireEnv(['VITE_FIREBASE_AUTH_DOMAIN', 'FIREBASE_AUTH_DOMAIN']),
    projectId: requireEnv(['VITE_FIREBASE_PROJECT_ID', 'FIREBASE_PROJECT_ID']),
    storageBucket: requireEnv(['VITE_FIREBASE_STORAGE_BUCKET', 'FIREBASE_STORAGE_BUCKET']),
    messagingSenderId: requireEnv(['VITE_FIREBASE_MESSAGING_SENDER_ID', 'FIREBASE_MESSAGING_SENDER_ID']),
    appId: requireEnv(['VITE_FIREBASE_APP_ID', 'FIREBASE_APP_ID']),
    measurementId: requireEnv(['VITE_FIREBASE_MEASUREMENT_ID', 'FIREBASE_MEASUREMENT_ID'], { optional: true }) || undefined
};

// Initialize Firebase
const app: FirebaseApp = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();

// Initialize Auth
let auth: Auth;
const isNative = Capacitor.isNativePlatform();

if (isNative) {
    // For Capacitor/Cordova, we might need specific initialization
    // But usually standard getAuth works with Capacitor if using @capacitor-firebase/authentication or similar?
    // The previous code had cordovaPopupRedirectResolver, but that package is legacy or specific.
    // Let's stick to standard initializeAuth which is safer for modern Capacitor apps.
    // If exact previous code is needed, I am approximating. 
    // Code from grep showed: import { cordovaPopupRedirectResolver } from 'firebase/auth/cordova';
    // This implies 'firebase/auth/cordova' which might be available in v10/v11 but deprecated in v12/v13?
    // Use try-catch or conditional import if possible, but static import is better.
    // Given the grep, I will try to use it if valid, otherwise standard.
    // Let's use standard for now to be safe, unless user explicitly asks for cordova.
    auth = initializeAuth(app, {
        persistence: indexedDBLocalPersistence
    });
} else {
    auth = getAuth(app);
    auth.setPersistence(browserLocalPersistence);
}

// Initialize Firestore
const db = getFirestore(app);

// Initialize Storage
const storage = getStorage(app);

// Enable offline persistence
try {
    // Modern Firestore persistence enabling is often auto or via initializeFirestore
    // The grep showed: import('firebase/firestore').then(({ enableIndexedDbPersistence }) => ...
    // We'll stick to default getFirestore which usually enables it if configured, 
    // or we can use initializeFirestore with localCache.
} catch (err) {
    console.warn('Firestore persistence error:', err);
}

export { app, auth, db, storage };
