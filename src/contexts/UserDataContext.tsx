import React, { createContext, useContext, useState, useEffect, useMemo } from 'react';
import { db } from '../services/firebase';
import { doc, getDoc, setDoc, updateDoc, onSnapshot, collection, query, deleteDoc } from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { useAuth } from './AuthContext';
import { UserData, Receipt, AppSettings, UserProfile, MembershipInfo, Customer, Project, Analysis } from '../types';
import { AdMobService } from '../services/admob';
import { isV2Enabled } from '../services/v2/client';
import { V2DataService } from '../services/v2/data';
import { consumePendingV2AnalysisId } from '../services/ai';

interface UserDataContextType {
    userData: UserData | null;
    loading: boolean;
    refreshUserData: () => Promise<void>;
    addReceipt: (receipt: Receipt) => Promise<void>;
    updateSettings: (settings: Partial<AppSettings>) => Promise<void>;
    updateProfile: (profile: Partial<UserProfile>) => Promise<void>;
    deleteReceipt: (receiptId: string) => Promise<void>;
    updateReceipt: (updatedReceipt: Receipt) => Promise<void>;
    updateBudget: (budget: number) => Promise<void>;
    updateMembership: (membership: MembershipInfo) => Promise<void>;
    logSystemEvent: (type: string, details: any) => Promise<void>;
    // Corporate Filing
    addCustomer: (customer: Omit<Customer, 'id' | 'createdAt'>) => Promise<void>;
    updateCustomer: (customer: Customer) => Promise<void>;
    deleteCustomer: (customerId: string) => Promise<void>;
    addProject: (project: Omit<Project, 'id' | 'createdAt'>) => Promise<void>;
    updateProject: (project: Project) => Promise<void>;
    deleteProject: (projectId: string) => Promise<void>;
    addAnalysis: (analysis: Omit<Analysis, 'id' | 'timestamp'>) => Promise<string>;
    checkAiQuota: (type: 'general' | 'customer' | 'project', targetId?: string) => { allowed: boolean; remaining: number; message?: string };
    checkScanQuota: (forInvitedFolder?: boolean) => {
        allowed: boolean;
        canWatchAd?: boolean;
        remainingAdsToday?: number;
        message?: string;
    };
    watchAdForExtraScan: () => Promise<{ success: boolean; message: string }>;
}

const UserDataContext = createContext<UserDataContextType | undefined>(undefined);

import { Capacitor } from '@capacitor/core';

const getDefaultMembership = (): MembershipInfo => ({
    tier: 'free',
    status: 'active',
    platform: Capacitor.getPlatform() as 'web' | 'ios' | 'android',
    features: {
        maxReceiptsPerMonth: 10,
        dataRetentionDays: 30,
        allowExport: true,
        allowMultiUpload: false
    },
    lastUpdated: new Date().toISOString()
});

export const UserDataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const { currentUser } = useAuth();

    // Split states to avoid race conditions
    const [userDoc, setUserDoc] = useState<Omit<UserData, 'receipts' | 'customers' | 'projects' | 'analyses'> | null>(null);
    const [receipts, setReceipts] = useState<Receipt[]>([]);
    const [customers, setCustomers] = useState<Customer[]>([]);
    const [projects, setProjects] = useState<Project[]>([]);
    const [analyses, setAnalyses] = useState<Analysis[]>([]);

    const [loading, setLoading] = useState(true);

    // Derived full userData state
    const userData: UserData | null = useMemo(() => {
        if (!userDoc) return null;
        return {
            ...userDoc,
            receipts,
            customers,
            projects,
            analyses
        };
    }, [userDoc, receipts, customers, projects, analyses]);

    useEffect(() => {
        if (!currentUser) {
            setUserDoc(null);
            setReceipts([]);
            setCustomers([]);
            setProjects([]);
            setAnalyses([]);
            setLoading(false);
            return;
        }

        // Guest users: provide in-memory data, NO Firestore reads/writes
        if (currentUser.isAnonymous) {
            setUserDoc({
                profile: {
                    uid: currentUser.uid,
                    email: '',
                    displayName: 'Misafir',
                    photoURL: null,
                    createdAt: new Date().toISOString(),
                    lastLoginAt: new Date().toISOString(),
                    provider: 'anonymous',
                    providerIds: ['anonymous'],
                    emailVerified: false
                },
                membership: {
                    tier: 'guest' as any,
                    status: 'active',
                    platform: 'web',
                    features: {
                        maxReceiptsPerMonth: 0,
                        dataRetentionDays: 0,
                        allowExport: false,
                        allowMultiUpload: false
                    },
                    lastUpdated: new Date().toISOString()
                },
                settings: {
                    language: 'auto' as any,
                    currency: 'TRY',
                    theme: 'dark'
                },
                monthlyBudget: 0
            } as any);
            setReceipts([]);
            setCustomers([]);
            setProjects([]);
            setAnalyses([]);
            setLoading(false);
            return;
        }

        if (isV2Enabled) {
            let active = true;
            setLoading(true);
            void Promise.all([
                V2DataService.bootstrap(),
                V2DataService.listReceipts(),
                V2DataService.listCustomers(),
                V2DataService.listProjects(),
                V2DataService.listAnalyses()
            ]).then(([bootstrap, v2Receipts, v2Customers, v2Projects, v2Analyses]) => {
                if (!active) return;
                setUserDoc(bootstrap as any);
                setReceipts(v2Receipts);
                setCustomers(v2Customers);
                setProjects(v2Projects);
                setAnalyses(v2Analyses);
                void V2DataService.syncMembership().then(synced=>{
                    if(active&&synced.synced&&synced.membership)setUserDoc(previous=>previous?{...previous,membership:synced.membership}:previous);
                }).catch(error=>console.warn('[V2] membership sync failed:',error));
            }).catch((error) => console.error('[V2] bootstrap failed:', error))
              .finally(() => { if (active) setLoading(false); });
            return () => { active = false; };
        }

        const userRef = doc(db, 'users', currentUser.email || currentUser.uid);

        // Fetch user profile and settings
        const unsubscribeUser = onSnapshot(userRef, async (docSnap) => {
            if (docSnap.exists()) {
                const data = docSnap.data() as UserData;
                // We only set the main document data here
                // eslint-disable-next-line @typescript-eslint/no-unused-vars
                const { receipts: _r, customers: _c, projects: _p, analyses: _a, ...mainData } = data as any;
                setUserDoc(mainData);
            } else {
                // Check if we have a legacy document with UID
                const legacyUserRef = doc(db, 'users', currentUser.uid);
                const legacyDocSnap = await getDoc(legacyUserRef);

                let initialData: UserData;

                if (legacyDocSnap.exists()) {
                    // MIGRATION: Copy data from legacy UID doc
                    console.log("Migrating user from UID to Email...", currentUser.uid, currentUser.email);
                    const legacyData = legacyDocSnap.data() as UserData;

                    initialData = {
                        ...legacyData,
                        profile: {
                            ...legacyData.profile,
                            email: currentUser.email || legacyData.profile.email || '',
                            lastLoginAt: new Date().toISOString()
                        }
                    };

                    // We preserve membership, settings, etc.
                    // Note: Subcollections (receipts, customers) are NOT automatically moved here.
                    // They remain under the UID path. Ideally we should move them or read from both.
                    // For now, this fixes the "Membership Reset" issue.
                } else {
                    // Initialize new user
                    initialData = {
                        profile: {
                            uid: currentUser.uid,
                            email: currentUser.email || '',
                            displayName: currentUser.displayName || '',
                            photoURL: currentUser.photoURL || null,
                            createdAt: new Date().toISOString(),
                            lastLoginAt: new Date().toISOString(),
                            provider: currentUser.providerData[0]?.providerId || 'password',
                            providerIds: currentUser.providerData.map(p => p.providerId),
                            emailVerified: currentUser.emailVerified
                        },
                        settings: {
                            currency: navigator.language.startsWith('tr') ? 'TRY' : (navigator.language.startsWith('de') ? 'EUR' : 'USD'),
                            language: 'auto',
                            theme: 'dark',
                            notifications: true
                        },
                        receipts: [],
                        membership: getDefaultMembership(),
                        monthlyBudget: 0
                    };
                }

                await setDoc(userRef, initialData);

                // MIGRATION PHASE 2: Copy Subcollections
                // If we found a legacy doc, we should attempt to copy its subcollections to the new path
                // to prevent data loss perception.
                if (legacyDocSnap.exists()) {
                    const migrateSubcollection = async (subName: string) => {
                        try {
                            const { getDocs, collection } = await import('firebase/firestore');
                            const legacySubRef = collection(legacyUserRef, subName);
                            const snap = await getDocs(legacySubRef);

                            if (snap.empty) return;

                            const newSubRef = collection(userRef, subName);

                            // We use map to create an array of promises. 
                            // Using setDoc with merge: true is safer.
                            await Promise.all(snap.docs.map(d =>
                                setDoc(doc(newSubRef, d.id), d.data(), { merge: true })
                            ));
                            console.log(`Migrated ${subName}: ${snap.size} documents.`);
                        } catch (e) {
                            console.error(`Error migrating ${subName}:`, e);
                        }
                    };

                    // Run migrations in background so UI doesn't freeze completely, 
                    // though we ideally want them before loading finishes.
                    // Given the critical nature, we'll await them.
                    try {
                        console.log("Starting subcollection migration...");
                        await Promise.all([
                            migrateSubcollection('receipts'),
                            migrateSubcollection('customers'),
                            migrateSubcollection('projects'),
                            migrateSubcollection('analyses')
                        ]);
                        console.log("Subcollection migration completed.");
                    } catch (e) {
                        console.error("Migration partial fail", e);
                    }
                }

                // Exclude arrays for local state mapping
                // eslint-disable-next-line @typescript-eslint/no-unused-vars
                const { receipts: _r, customers: _c, projects: _p, analyses: _a, ...mainData } = initialData as any;
                setUserDoc(mainData);
            }
            // We can lower the loading flag once the main user doc is loaded
            setLoading(false);
        }, (error) => {
            console.error("Error listening to user data:", error);
            setLoading(false);
        });

        // Listen to subcollections
        let unsubscribeReceipts: () => void = () => { };
        let unsubscribeCustomers: () => void = () => { };
        let unsubscribeProjects: () => void = () => { };
        let unsubscribeAnalyses: () => void = () => { };

        if (currentUser.email) {
            // Receipts
            const receiptsRef = collection(db, 'users', currentUser.email, 'receipts');
            const receiptsQ = query(receiptsRef);
            unsubscribeReceipts = onSnapshot(receiptsQ, (snapshot) => {
                const fetchedReceipts: Receipt[] = [];
                snapshot.forEach(doc => {
                    const data = doc.data();
                    fetchedReceipts.push({ ...data, id: doc.id } as Receipt);
                });
                fetchedReceipts.sort((a, b) => new Date(b.tarih).getTime() - new Date(a.tarih).getTime());
                setReceipts(fetchedReceipts);
            });

            // Customers
            const customersRef = collection(db, 'users', currentUser.email, 'customers');
            unsubscribeCustomers = onSnapshot(customersRef, (snapshot) => {
                const fetchedCustomers: Customer[] = [];
                snapshot.forEach(doc => {
                    fetchedCustomers.push({ ...doc.data(), id: doc.id } as Customer);
                });
                setCustomers(fetchedCustomers);
            });

            // Projects
            const projectsRef = collection(db, 'users', currentUser.email, 'projects');
            unsubscribeProjects = onSnapshot(projectsRef, (snapshot) => {
                const fetchedProjects: Project[] = [];
                snapshot.forEach(doc => {
                    fetchedProjects.push({ ...doc.data(), id: doc.id } as Project);
                });
                setProjects(fetchedProjects);
            });

            // Analyses
            const analysesRef = collection(db, 'users', currentUser.email, 'analyses');
            unsubscribeAnalyses = onSnapshot(analysesRef, (snapshot) => {
                const fetchedAnalyses: Analysis[] = [];
                snapshot.forEach(doc => {
                    fetchedAnalyses.push({ ...doc.data(), id: doc.id } as Analysis);
                });
                fetchedAnalyses.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
                setAnalyses(fetchedAnalyses);
            });
        }

        // Update last login
        updateDoc(userRef, {
            'profile.lastLoginAt': new Date().toISOString(),
            'profile.emailVerified': currentUser.emailVerified
        }).catch(() => { });

        return () => {
            unsubscribeUser();
            unsubscribeReceipts();
            unsubscribeCustomers();
            unsubscribeProjects();
            unsubscribeAnalyses();
        };
    }, [currentUser]);

    const refreshUserData = async () => {
        // Since we are using real-time listeners, manual refresh is mostly redundant for subcollections,
        // but can force re-fetch of the main document.
        if (!currentUser?.email) return;
        if (isV2Enabled) {
            const [bootstrap, v2Receipts, v2Customers, v2Projects, v2Analyses] = await Promise.all([
                V2DataService.bootstrap(), V2DataService.listReceipts(),
                V2DataService.listCustomers(), V2DataService.listProjects(), V2DataService.listAnalyses()
            ]);
            setUserDoc(bootstrap as any); setReceipts(v2Receipts); setCustomers(v2Customers); setProjects(v2Projects); setAnalyses(v2Analyses);
            return;
        }
        const userRef = doc(db, 'users', currentUser.email);
        const docSnap = await getDoc(userRef);
        if (docSnap.exists()) {
            const data = docSnap.data();
            // eslint-disable-next-line @typescript-eslint/no-unused-vars
            const { receipts: _r, customers: _c, projects: _p, analyses: _a, ...mainData } = data as any;
            setUserDoc(mainData);
        }
    };

    const getTodayDateString = (): string => {
        const now = new Date();
        const year = now.getFullYear();
        const month = String(now.getMonth() + 1).padStart(2, '0');
        const day = String(now.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
    };

    const checkScanQuota = (forInvitedFolder: boolean = false) => {
        if (!userData) return { allowed: false, message: 'Veri yükleniyor...' };

        // If scanning for an invited folder, skip user's own quota check
        // The receipt will be saved to owner's account, using their quota
        if (forInvitedFolder) {
            return { allowed: true };
        }

        const tier = userData.membership?.tier || 'free';
        const now = new Date();
        const startOfDayTimestamp = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
        const startOfMonthTimestamp = new Date(now.getFullYear(), now.getMonth(), 1).getTime();

        const dailyCount = receipts.filter(r => {
            const time = new Date(r.createdAt || r.tarih || 0).getTime();
            return time >= startOfDayTimestamp;
        }).length;

        const monthlyCount = receipts.filter(r => {
            const time = new Date(r.createdAt || r.tarih || 0).getTime();
            return time >= startOfMonthTimestamp;
        }).length;

        const todayStr = getTodayDateString();
        const adReward = userData.adRewardQuota?.date === todayStr
            ? userData.adRewardQuota
            : { date: todayStr, adsWatchedToday: 0, extraScansEarned: 0 };
        const extraAllowedToday = adReward.extraScansEarned || 0;
        const maxDailyLimit = 1 + extraAllowedToday;

        if (tier === 'free') {
            if (dailyCount >= maxDailyLimit) {
                const adsWatched = adReward.adsWatchedToday || 0;
                const canWatchMore = adsWatched < 10;
                const remainingAds = Math.max(0, 10 - adsWatched);
                return {
                    allowed: false,
                    canWatchAd: canWatchMore,
                    remainingAdsToday: remainingAds,
                    message: canWatchMore
                        ? `Günlük ücretsiz fiş tarama hakkınız (${maxDailyLimit}) doldu. Reklam izleyerek +1 ek hak kazanabilirsiniz (Bugün kalan: ${remainingAds}/10).`
                        : 'Bugün için maksimum reklam izleme ve tarama hakkınıza (11 fiş) ulaştınız. Sınırsız tarama için Premium plana geçebilirsiniz.'
                };
            }
            const monthlyExtra = isV2Enabled ? (adReward.monthlyExtraScans || 0) : (extraAllowedToday * 30);
            if (monthlyCount >= 30 + monthlyExtra) {
                return { allowed: false, message: 'Ücretsiz üyelikte aylık fiş tarama hakkınız dolmuştur.' };
            }
        } else if (tier.includes('premium') || tier.includes('personal')) {
            if (monthlyCount >= 1000) return { allowed: false, message: 'Aylık 1000 fiş tarama sınırına ulaştınız.' };
        } else if (tier.includes('corporate')) {
            if (monthlyCount >= 10000) return { allowed: false, message: 'Aylık 10000 fiş tarama sınırına ulaştınız.' };
        }

        return { allowed: true };
    };

    const watchAdForExtraScan = async (): Promise<{ success: boolean; message: string }> => {
        const todayStr = getTodayDateString();
        const currentAdReward = userData?.adRewardQuota?.date === todayStr
            ? userData.adRewardQuota
            : { date: todayStr, adsWatchedToday: 0, extraScansEarned: 0 };

        if ((currentAdReward.adsWatchedToday || 0) >= 10) {
            return {
                success: false,
                message: 'Bugünlük maksimum reklam izleme sınırına (10/10) ulaştınız.'
            };
        }

        try {
            const adResult = await AdMobService.getInstance().showRewardedAd(userData?.membership?.tier || 'free',isV2Enabled?userData?.profile?.uid:undefined);

            if (!adResult.success) {
                return {
                    success: false,
                    message: adResult.message || 'Reklam tamamlanamadı veya kapatıldı.'
                };
            }

            if (isV2Enabled) {
                if(import.meta.env.VITE_ADMOB_SSV_ENABLED==='true'){
                    for(let attempt=0;attempt<10;attempt++){
                        await new Promise(resolve=>setTimeout(resolve,1000));
                        const refreshed=await V2DataService.bootstrap();
                        if((refreshed.adRewardQuota?.extraScansEarned||0)>(currentAdReward.extraScansEarned||0)){
                            setUserDoc(prev=>prev?{...prev,adRewardQuota:refreshed.adRewardQuota}:null);
                            return {success:true,message:'Tebrikler! +1 Fiş tarama hakkı kazandınız.'};
                        }
                    }
                    return {success:false,message:'Reklam doğrulaması gecikti. Hakkınız doğrulama tamamlandığında otomatik eklenecek.'};
                }
                const reward = await V2DataService.claimAdReward(crypto.randomUUID());
                const updatedAdReward = { date: todayStr, adsWatchedToday: reward.ads_watched, extraScansEarned: reward.extra_scans,
                    monthlyExtraScans:(currentAdReward.monthlyExtraScans||0)+1 };
                setUserDoc(prev => prev ? { ...prev, adRewardQuota: updatedAdReward } : null);
                return { success: true, message: `Tebrikler! +1 Fiş tarama hakkı kazandınız. (Bugün izlenen: ${reward.ads_watched}/10)` };
            }

            const updatedAdReward = {
                date: todayStr,
                adsWatchedToday: (currentAdReward.adsWatchedToday || 0) + 1,
                extraScansEarned: (currentAdReward.extraScansEarned || 0) + 1
            };

            // Immediate local state update for zero-latency quota sync
            setUserDoc(prev => prev ? { ...prev, adRewardQuota: updatedAdReward } : null);

            if (currentUser?.email) {
                const userRef = doc(db, 'users', currentUser.email);
                await updateDoc(userRef, { adRewardQuota: updatedAdReward });
            }

            await logSystemEvent('ad_reward_scan_earned', {
                date: todayStr,
                adsWatchedToday: updatedAdReward.adsWatchedToday,
                extraScansEarned: updatedAdReward.extraScansEarned
            });

            return {
                success: true,
                message: `Tebrikler! +1 Fiş tarama hakkı kazandınız. (Bugün izlenen: ${updatedAdReward.adsWatchedToday}/10)`
            };
        } catch (error: any) {
            console.error('[AdMob] watchAdForExtraScan error:', error);
            return {
                success: false,
                message: error.message || 'Reklam oynatılırken bir hata oluştu.'
            };
        }
    };

    const addReceipt = async (receipt: Receipt) => {
        if (!currentUser?.email) return;
        if (isV2Enabled) {
            const created = await V2DataService.addReceipt(receipt);
            setReceipts(prev => [created, ...prev.filter(item => item.id !== created.id)]);
            return;
        }

        // First, determine if this is for an invited folder (affects quota check)
        let isForInvitedFolder = false;
        if (userData?.profile?.folderAccess) {
            const invitedFolder = userData.profile.folderAccess.find(access =>
                (receipt.projectId && access.folderId === receipt.projectId) ||
                (receipt.customerId && access.folderId === receipt.customerId)
            );
            if (invitedFolder && invitedFolder.invitedByEmail) {
                isForInvitedFolder = true;
            }
        }

        // Check quota - skip for invited folder scans (uses owner's quota)
        const quota = checkScanQuota(isForInvitedFolder);
        if (!quota.allowed) {
            throw new Error(quota.message);
        }

        const receiptId = `receipt_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        const newReceipt = {
            ...receipt,
            id: receiptId,
            userId: currentUser.uid,
            userEmail: currentUser.email,
            createdAt: new Date().toISOString()
        };

        let targetEmail = currentUser.email;

        // CHECK IF RECEIPT BELONGS TO AN INVITED FOLDER (Project or Customer)
        // If so, we must save it to the OWNER'S collection, not the invited user's.
        if (userData?.profile?.folderAccess) {
            const invitedFolder = userData.profile.folderAccess.find(access =>
                (receipt.projectId && access.folderId === receipt.projectId) ||
                (receipt.customerId && access.folderId === receipt.customerId)
            );

            if (invitedFolder && invitedFolder.invitedByEmail) {
                targetEmail = invitedFolder.invitedByEmail;
                console.log(`Routing receipt to owner: ${targetEmail} for folder: ${invitedFolder.folderName}`);
            }
        }

        const safeReceipt = Object.fromEntries(
            Object.entries(newReceipt).map(([key, value]) => [key, value === undefined ? null : value])
        );

        if (targetEmail !== currentUser.email) {
            // Use Cloud Function for cross-user writes
            console.log(`Submitting receipt via Cloud Function to ${targetEmail}`);
            const functions = getFunctions();
            const submitReceiptFn = httpsCallable(functions, 'submitReceipt');

            // Get display name from user profile or Firebase auth
            const uploaderDisplayName = userData?.profile?.displayName ||
                currentUser.displayName ||
                currentUser.email ||
                'Unknown';

            await submitReceiptFn({
                receipt: safeReceipt,
                targetOwnerEmail: targetEmail,
                uploaderDisplayName: uploaderDisplayName
            });
        } else {
            // Local write for own receipts
            await setDoc(doc(db, 'users', targetEmail, 'receipts', receiptId), safeReceipt);
        }
    };

    const updateSettings = async (settings: Partial<AppSettings>) => {
        if (!currentUser?.email) return;
        if (isV2Enabled) {
            await V2DataService.updateSettings(settings);
            setUserDoc(prev => prev ? { ...prev, settings: { ...prev.settings, ...settings } } : null);
            return;
        }
        const userRef = doc(db, 'users', currentUser.email);
        const updates: any = {};
        Object.keys(settings).forEach(key => {
            updates[`settings.${key}`] = (settings as any)[key];
        });
        await updateDoc(userRef, updates);
    };

    const updateProfile = async (profile: Partial<UserProfile>) => {
        if (!currentUser?.email) return;
        if (isV2Enabled) {
            await V2DataService.updateProfile(profile as any);
            setUserDoc(prev => prev ? { ...prev, profile: { ...prev.profile, ...profile } } : null);
            return;
        }
        const userRef = doc(db, 'users', currentUser.email);
        const updates: any = {};
        Object.keys(profile).forEach(key => {
            updates[`profile.${key}`] = (profile as any)[key];
        });
        await updateDoc(userRef, updates);
    };

    const deleteReceipt = async (receiptId: string) => {
        if (!currentUser?.email) return;
        if (isV2Enabled) {
            await V2DataService.deleteReceipt(receiptId);
            setReceipts(prev => prev.filter(receipt => receipt.id !== receiptId));
            return;
        }
        try {
            await deleteDoc(doc(db, 'users', currentUser.email, 'receipts', receiptId));
        } catch (error) {
            console.error("Error deleting receipt:", error);
        }
    };

    const updateReceipt = async (updatedReceipt: Receipt) => {
        if (!currentUser?.email) return;
        if (isV2Enabled) {
            const saved = await V2DataService.updateReceipt(updatedReceipt);
            setReceipts(prev => prev.map(receipt => receipt.id === saved.id ? saved : receipt));
            return;
        }
        try {
            const receiptRef = doc(db, 'users', currentUser.email, 'receipts', updatedReceipt.id);
            await updateDoc(receiptRef, { ...updatedReceipt });
        } catch (error) {
            console.error("Error updating receipt:", error);
        }
    };

    const updateBudget = async (budget: number) => {
        if (!currentUser?.email) return;
        if (isV2Enabled) {
            await V2DataService.updateSettings({ monthlyBudget: budget });
            setUserDoc(prev => prev ? { ...prev, monthlyBudget: budget } : null);
            return;
        }
        const userRef = doc(db, 'users', currentUser.email);
        await updateDoc(userRef, { monthlyBudget: budget });
    };

    const updateMembership = async (membership: MembershipInfo) => {
        if (!currentUser?.email) return;
        if (isV2Enabled) {
            const synced = await V2DataService.syncMembership();
            setUserDoc(prev => prev ? { ...prev, membership: synced.membership || membership } : null);
            return;
        }
        const userRef = doc(db, 'users', currentUser.email);
        await updateDoc(userRef, { membership });
    };

    const logSystemEvent = async (type: string, details: any) => {
        if (isV2Enabled) return;
        const { collection, addDoc } = await import('firebase/firestore');
        try {
            await addDoc(collection(db, 'system_logs'), {
                eventType: type,
                details,
                userId: currentUser?.uid,
                userEmail: currentUser?.email,
                timestamp: new Date().toISOString(),
                userAgent: navigator.userAgent
            });
        } catch (e) {
            console.error("Log error", e);
        }
    };

    const generateSlug = (name: string) => {
        return name.toLowerCase()
            .replace(/[^a-z0-9]/g, '_')
            .replace(/_+/g, '_')
            .trim();
    };

    const addCustomer = async (customerData: Omit<Customer, 'id' | 'createdAt'>) => {
        if (!currentUser?.email) return;
        if (isV2Enabled) { const customer = await V2DataService.addCustomer(customerData); setCustomers(prev => [...prev, customer]); return; }
        const slug = generateSlug(customerData.name);
        const newId = `cust_${slug}_${Math.random().toString(36).substr(2, 4)}`;
        const newCustomer: Customer = {
            ...customerData,
            id: newId,
            createdAt: new Date().toISOString()
        };
        await setDoc(doc(db, 'users', currentUser.email, 'customers', newId), newCustomer);
    };

    const updateCustomer = async (customer: Customer) => {
        if (!currentUser?.email) return;
        if (isV2Enabled) { const saved = await V2DataService.updateCustomer(customer); setCustomers(prev => prev.map(item => item.id === saved.id ? saved : item)); return; }
        await updateDoc(doc(db, 'users', currentUser.email, 'customers', customer.id), { ...customer });
    };

    const deleteCustomer = async (customerId: string) => {
        if (!currentUser?.email) return;
        if (isV2Enabled) { await V2DataService.deleteCustomer(customerId); setCustomers(prev => prev.filter(item => item.id !== customerId)); return; }
        await deleteDoc(doc(db, 'users', currentUser.email, 'customers', customerId));
    };

    const addProject = async (projectData: Omit<Project, 'id' | 'createdAt'>) => {
        if (!currentUser?.email) return;
        if (isV2Enabled) { const project = await V2DataService.addProject(projectData); setProjects(prev => [...prev, project]); return; }
        const slug = generateSlug(projectData.name);
        const newId = `proj_${slug}_${Math.random().toString(36).substr(2, 4)}`;
        const newProject: Project = {
            ...projectData,
            id: newId,
            createdAt: new Date().toISOString()
        };
        await setDoc(doc(db, 'users', currentUser.email, 'projects', newId), newProject);
    };

    const updateProject = async (project: Project) => {
        if (!currentUser?.email) return;
        if (isV2Enabled) { const saved = await V2DataService.updateProject(project); setProjects(prev => prev.map(item => item.id === saved.id ? saved : item)); return; }
        await updateDoc(doc(db, 'users', currentUser.email, 'projects', project.id), { ...project });
    };

    const deleteProject = async (projectId: string) => {
        if (!currentUser?.email) return;
        if (isV2Enabled) { await V2DataService.deleteProject(projectId); setProjects(prev => prev.filter(item => item.id !== projectId)); return; }
        await deleteDoc(doc(db, 'users', currentUser.email, 'projects', projectId));
    };

    const checkAiQuota = (type: 'general' | 'customer' | 'project', targetId?: string) => {
        if (!userData) return { allowed: false, remaining: 0, message: 'Kullanıcı verisi yüklenemedi.' };

        const tier = userData.membership.tier;
        const currentMonth = new Date().toISOString().slice(0, 7);
        const usage = userData.aiUsage?.lastResetMonth === currentMonth ? userData.aiUsage : { personalAnalysesUsed: 0, corporateAnalysesUsed: {}, lastResetMonth: currentMonth };

        let limit = 0;
        let used = 0;
        let canAnalyzeThisEntity = true;

        if (tier.includes('premium') || tier.includes('personal')) {
            limit = 1; // Updated to 1 per user request
            used = usage.personalAnalysesUsed;
        } else if (tier.includes('corporate')) {
            const usedEntitiesCount = Object.keys(usage.corporateAnalysesUsed).length;
            const quotaKey = targetId || '__general__';
            const isEntityAlreadyUsed = (usage.corporateAnalysesUsed[quotaKey] || 0) > 0;

            limit = 50;
            used = usedEntitiesCount;

            if (targetId && isEntityAlreadyUsed) {
                canAnalyzeThisEntity = false;
            } else if (usedEntitiesCount >= 50) {
                canAnalyzeThisEntity = false;
            }
        } else {
            limit = 0;
            used = 0;
        }

        const remaining = Math.max(0, limit - used);
        const allowed = tier.includes('corporate')
            ? canAnalyzeThisEntity
            : remaining > 0;

        let message = undefined;
        if (!allowed) {
            if (limit === 0) {
                message = 'AI Analiz özelliği üyeliğinize dahil değil.';
            } else if (tier.includes('corporate')) {
                const usedEntitiesCount = Object.keys(usage.corporateAnalysesUsed).length;
                if (usedEntitiesCount >= 50 && !targetId) {
                    message = 'Aylık 50 farklı klasör analiz sınırına ulaştınız.';
                } else {
                    message = 'Bu klasör için bu ayki analiz hakkınızı kullandınız. (Toplam limit: 50 farklı klasör)';
                }
            } else {
                message = 'Bu ayki kullanım limitinizi doldurdunuz.';
            }
        }

        return {
            allowed,
            remaining,
            message
        };
    };

    const addAnalysis = async (analysisData: Omit<Analysis, 'id' | 'timestamp'>): Promise<string> => {
        if (!currentUser?.email) throw new Error('User not authenticated');

        if (isV2Enabled) {
            const id=consumePendingV2AnalysisId(analysisData.type,analysisData.targetId,analysisData.receiptIds);
            if(!id) throw new Error('V2 analiz kaydı bulunamadı.');
            const [latestAnalyses,bootstrap]=await Promise.all([V2DataService.listAnalyses(),V2DataService.bootstrap()]);
            setAnalyses(latestAnalyses);setUserDoc(previous=>previous?{...previous,...bootstrap}:bootstrap as any);
            return id;
        }

        const quota = checkAiQuota(analysisData.type, analysisData.targetId);
        if (!quota.allowed) {
            throw new Error(quota.message);
        }

        let slugName = 'general';
        let prefix = 'analysis';

        if (analysisData.type === 'customer' && analysisData.targetId) {
            const customer = customers.find(c => c.id === analysisData.targetId);
            slugName = customer ? customer.name : 'cust';
            prefix = 'cust';
        } else if (analysisData.type === 'project' && analysisData.targetId) {
            const project = projects.find(p => p.id === analysisData.targetId);
            slugName = project ? project.name : 'proj';
            prefix = 'proj';
        } else {
            prefix = 'gen_report';
        }

        const dateStr = new Date().toISOString().slice(0, 16).replace(/[:T-]/g, ''); // YYYYMMDDHHMM
        const safeName = generateSlug(slugName);
        const analysisId = `${prefix}_${safeName}_${dateStr}_${Math.random().toString(36).substr(2, 4)}`;

        const newAnalysis: Analysis = {
            ...analysisData,
            id: analysisId,
            timestamp: new Date().toISOString()
        };

        const analysesRef = collection(db, 'users', currentUser.email, 'analyses');
        await setDoc(doc(analysesRef, analysisId), newAnalysis);

        // Update usage count logic
        const userRef = doc(db, 'users', currentUser.email);
        const currentUsage = userData?.aiUsage || { personalAnalysesUsed: 0, corporateAnalysesUsed: {}, lastResetMonth: new Date().toISOString().slice(0, 7) };
        const currentMonth = new Date().toISOString().slice(0, 7);

        let updatedUsage = { ...currentUsage };
        if (updatedUsage.lastResetMonth !== currentMonth) {
            updatedUsage = { personalAnalysesUsed: 0, corporateAnalysesUsed: {}, lastResetMonth: currentMonth };
        }

        if (analysisData.type === 'general') {
            updatedUsage.personalAnalysesUsed += 1;
        } else if (analysisData.targetId) {
            updatedUsage.corporateAnalysesUsed = updatedUsage.corporateAnalysesUsed || {};
            updatedUsage.corporateAnalysesUsed[analysisData.targetId] = (updatedUsage.corporateAnalysesUsed[analysisData.targetId] || 0) + 1;
        }

        await updateDoc(userRef, { aiUsage: updatedUsage });

        return analysisId;
    };

    const value = useMemo(() => ({
        userData,
        loading,
        refreshUserData,
        addReceipt,
        updateSettings,
        updateProfile,
        deleteReceipt,
        updateReceipt,
        updateBudget,
        updateMembership,
        logSystemEvent,
        addCustomer,
        updateCustomer,
        deleteCustomer,
        addProject,
        updateProject,
        deleteProject,
        addAnalysis,
        checkAiQuota,
        checkScanQuota,
        watchAdForExtraScan
    }), [userData, loading]); // Dependencies: only re-create when data changes

    return (
        <UserDataContext.Provider value={value}>
            {children}
        </UserDataContext.Provider>
    );
};

export const useUserData = () => {
    const context = useContext(UserDataContext);
    if (context === undefined) {
        throw new Error('useUserData must be used within a UserDataProvider');
    }
    return context;
};
