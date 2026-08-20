import React, { createContext, useContext, useEffect, useState } from 'react';
import {
    User,
    onAuthStateChanged,
    signOut,
    signInWithPopup,
    GoogleAuthProvider,
    signInWithEmailAndPassword,
    createUserWithEmailAndPassword,
    sendEmailVerification,
    sendPasswordResetEmail,
    signInWithCredential,
    OAuthProvider,
    deleteUser,
    reauthenticateWithCredential,
    EmailAuthProvider,
    signInAnonymously
} from 'firebase/auth';
import { doc, setDoc, serverTimestamp, deleteDoc, collection, getDocs } from 'firebase/firestore';
import { auth, db } from '../services/firebase';
import { Capacitor } from '@capacitor/core';
import { GoogleAuth } from '@codetrix-studio/capacitor-google-auth';
import { SignInWithApple, SignInWithAppleOptions, SignInWithAppleResponse } from '@capacitor-community/apple-sign-in';
import { clearV2Session, isV2Enabled, v2Request } from '../services/v2/client';

interface AuthContextType {
    currentUser: User | null;
    loading: boolean;
    logout: () => Promise<void>;
    loginWithGoogle: () => Promise<void>;
    loginWithApple: () => Promise<void>;
    loginWithEmail: (email: string, pass: string) => Promise<void>;
    registerWithEmail: (email: string, pass: string, displayName: string) => Promise<void>;
    sendVerificationEmail: () => Promise<void>;
    resetPassword: (email: string) => Promise<void>;
    deleteAccount: (password?: string) => Promise<void>;
    loginAsGuest: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [currentUser, setCurrentUser] = useState<User | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        // Initialize Google Auth for Capacitor
        try {
            GoogleAuth.initialize({
                clientId: Capacitor.getPlatform() === 'ios'
                    ? '63834002021-l08jteuba9707f35b42t83mgf6hcteef.apps.googleusercontent.com'
                    : '63834002021-pegs0p2pk8tf9u613hqpr5k5n2nq7p1u.apps.googleusercontent.com',
                scopes: ['profile', 'email'],
                grantOfflineAccess: true,
            });
        } catch (e) {
            console.error("Google Auth initialization failed", e);
        }

        const unsubscribe = onAuthStateChanged(auth, (user) => {
            setCurrentUser(user);
            setLoading(false);
        });

        return unsubscribe;
    }, []);

    const logout = async () => {
        clearV2Session();
        await signOut(auth);
    };

    const loginWithGoogle = async () => {
        try {
            const isNative = Capacitor.isNativePlatform();

            if (isNative) {
                const googleUser = await GoogleAuth.signIn();
                const idToken = googleUser.authentication.idToken;
                const credential = GoogleAuthProvider.credential(idToken);
                await signInWithCredential(auth, credential);
            } else {
                const provider = new GoogleAuthProvider();
                provider.setCustomParameters({ prompt: 'select_account' });
                await signInWithPopup(auth, provider);
            }
        } catch (error) {
            console.error("Login failed", error);
            throw error;
        }
    };

    const loginWithApple = async () => {
        try {
            const isNative = Capacitor.isNativePlatform();
            const isIOS = Capacitor.getPlatform() === 'ios';
            const platform = Capacitor.getPlatform();

            console.log('[Apple Sign In] ===== START =====');
            console.log('[Apple Sign In] Platform:', platform);
            console.log('[Apple Sign In] isNative:', isNative);
            console.log('[Apple Sign In] isIOS:', isIOS);
            console.log('[Apple Sign In] Will use native path:', isNative && isIOS);

            if (isNative && isIOS) {
                // Generate a random nonce
                const generateNonce = (length: number): string => {
                    const charset = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
                    let result = '';
                    const values = new Uint8Array(length);
                    crypto.getRandomValues(values);
                    for (let i = 0; i < length; i++) {
                        result += charset[values[i] % charset.length];
                    }
                    return result;
                };

                // SHA256 hash function
                const sha256 = async (plain: string): Promise<string> => {
                    const encoder = new TextEncoder();
                    const data = encoder.encode(plain);
                    const hash = await crypto.subtle.digest('SHA-256', data);
                    const hashArray = Array.from(new Uint8Array(hash));
                    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
                };

                const rawNonce = generateNonce(32);
                const hashedNonce = await sha256(rawNonce);

                console.warn('[Apple Sign In] ===== STARTING ROBUST FLOW =====');
                console.warn('[Apple Sign In] Platform Env:', JSON.stringify({
                    platform: Capacitor.getPlatform(),
                    isNative,
                    isIOS
                }));

                // Simplified Native Options - No redirectURI needed for native
                const options: SignInWithAppleOptions = {
                    clientId: 'com.scaninvo.app',
                    scopes: 'email name',
                    state: generateNonce(16),
                    nonce: hashedNonce,
                    redirectURI: 'https://scaninvoapp.firebaseapp.com/__/auth/handler', // Required by type, even if unused natively
                };

                console.warn('[Apple Sign In] Requesting native authorization...');
                const result: SignInWithAppleResponse = await SignInWithApple.authorize(options);

                console.warn('[Apple Sign In] Native authorization complete.');

                const idToken = result.response.identityToken;
                const authCode = result.response.authorizationCode;

                if (!idToken) {
                    console.error('[Apple Sign In] CRITICAL: No identityToken received!');
                    throw new Error('No identity token received from Apple');
                }

                console.warn('[Apple Sign In] Token Details (Masked):', {
                    idTokenFirst10: idToken.substring(0, 10) + '...',
                    idTokenLength: idToken.length,
                    authCodeLength: authCode ? authCode.length : 0,
                    rawNonceLength: rawNonce.length
                });

                // Create Firebase credential using ONLY idToken and rawNonce
                // This is the most compatible mode (Client-side verify)
                console.warn('[Apple Sign In] Creating basic Firebase credential...');
                const provider = new OAuthProvider('apple.com');

                const credential = provider.credential({
                    idToken: idToken,
                    rawNonce: rawNonce
                });

                console.warn('[Apple Sign In] Signing in to Firebase...');
                await signInWithCredential(auth, credential);
                console.warn('[Apple Sign In] SUCCESS: Firebase sign in complete!');
            } else {
                // Fallback to web popup for non-iOS platforms
                const provider = new OAuthProvider('apple.com');
                provider.addScope('email');
                provider.addScope('name');
                await signInWithPopup(auth, provider);
            }
        } catch (error: any) {
            console.error("Apple Login failed", error);
            console.error("Error code:", error?.code);
            console.error("Error message:", error?.message);
            throw error;
        }
    };

    const loginWithEmail = async (email: string, pass: string) => {
        await signInWithEmailAndPassword(auth, email, pass);
    };

    const registerWithEmail = async (email: string, pass: string, displayName: string) => {
        const result = await createUserWithEmailAndPassword(auth, email, pass);

        // Send verification email immediately using the result user
        if (result.user) {
            await sendEmailVerification(result.user, actionCodeSettings);
        }

        // Create user document in Firestore
        try {
            await setDoc(doc(db, 'users', email), {
                profile: {
                    uid: result.user.uid,
                    email: email,
                    displayName: displayName,
                    photoURL: null,
                    createdAt: new Date().toISOString(),
                    lastLoginAt: new Date().toISOString(),
                    provider: 'password',
                    providerIds: ['password'],
                    emailVerified: false
                },
                membership: {
                    tier: 'free',
                    status: 'active',
                    platform: 'web',
                    features: {
                        maxReceiptsPerMonth: 30, // Updated to correct limit
                        dataRetentionDays: 30,
                        allowExport: true,
                        allowMultiUpload: false
                    },
                    lastUpdated: new Date().toISOString()
                },
                settings: {
                    language: 'auto',
                    currency: 'TRY',
                    theme: 'dark'
                },
                monthlyBudget: 0
            });
        } catch (error) {
            console.error("Error creating user document:", error);
        }
    };

    const loginAsGuest = async () => {
        try {
            await signInAnonymously(auth);
            // No Firestore document created — guest data is handled in-memory by UserDataContext
        } catch (error) {
            console.error("Guest login failed:", error);
            throw error;
        }
    };

    const actionCodeSettings = {
        url: 'https://app.scaninvo.com/login',
        handleCodeInApp: false, // Changed to false to prevent mobile app deep linking issues on web
    };

    const sendVerificationEmail = async () => {
        if (currentUser) {
            await sendEmailVerification(currentUser, actionCodeSettings);
        }
    };

    const resetPassword = async (email: string) => {
        await sendPasswordResetEmail(auth, email, actionCodeSettings);
    };

    const deleteAccount = async (password?: string) => {
        if (!currentUser) throw new Error('No user logged in');

        const email = currentUser.email;

        try {
            // 0. Re-authenticate
            if (currentUser.providerData.some(p => p.providerId === 'password')) {
                if (!password) throw new Error('Password required for deletion');
                const credential = EmailAuthProvider.credential(currentUser.email!, password);
                await reauthenticateWithCredential(currentUser, credential);
            } else {
                // For Google/Apple, refreshing the token might be enough, 
                // or we could implementing provider-specific re-auth if needed.
                // For now, we assume recent login or session is valid enough, 
                // but checking `currentUser.getIdToken(true)` forces refresh.
                await currentUser.getIdToken(true);
            }

            if (email) {
                if(isV2Enabled){await v2Request('/v2/account',{method:'DELETE',body:JSON.stringify({firebaseIdToken:await currentUser.getIdToken(true)})});clearV2Session();}
                // 1. Delete Subcollections (Manual recursive delete)
                const subcollections = ['receipts', 'customers', 'projects', 'analyses'];

                for (const subName of subcollections) {
                    try {
                        const subRef = collection(db, 'users', email, subName);
                        const snapshot = await getDocs(subRef);

                        // Delete in batches of 10 to avoid limits if any, though Promise.all is fine for small sets
                        const batchSize = 10;
                        for (let i = 0; i < snapshot.docs.length; i += batchSize) {
                            const chunk = snapshot.docs.slice(i, i + batchSize);
                            await Promise.all(chunk.map(doc => deleteDoc(doc.ref)));
                        }
                        console.log(`Successfully deleted subcollection: ${subName}`);
                    } catch (subError) {
                        console.error(`Failed to delete subcollection ${subName}:`, subError);
                        // Continue to next subcollection even if one fails
                    }
                }

                // 2. Delete Main Firestore Doc
                await deleteDoc(doc(db, 'users', email));
            }

            // 3. Delete Auth User
            await deleteUser(currentUser);

            // 4. Clear state
            setCurrentUser(null);

        } catch (error) {
            console.error("Error deleting account:", error);
            throw error;
        }
    };

    const value = {
        currentUser,
        loading,
        logout,
        loginWithGoogle,
        loginWithApple,
        loginWithEmail,
        registerWithEmail,
        sendVerificationEmail,
        resetPassword,
        deleteAccount,
        loginAsGuest
    };

    return (
        <AuthContext.Provider value={value}>
            {!loading && children}
        </AuthContext.Provider>
    );
};

export const useAuth = () => {
    const context = useContext(AuthContext);
    if (context === undefined) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
};
