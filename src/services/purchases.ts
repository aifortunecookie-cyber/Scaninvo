import { Purchases, PurchasesOfferings, PurchasesPackage } from '@revenuecat/purchases-capacitor';
import { Capacitor } from '@capacitor/core';

// REVENUECAT API KEYS
const REVENUECAT_API_KEY_IOS = import.meta.env.VITE_REVENUECAT_APPLE_KEY || '';
const REVENUECAT_API_KEY_ANDROID = import.meta.env.VITE_REVENUECAT_GOOGLE_KEY || '';

export class PurchasesService {
    private static instance: PurchasesService;
    private initialized = false;

    private constructor() { }

    public static getInstance(): PurchasesService {
        if (!PurchasesService.instance) {
            PurchasesService.instance = new PurchasesService();
        }
        return PurchasesService.instance;
    }

    public async initialize(appUserID?: string): Promise<void> {
        if (this.initialized) return;

        if (Capacitor.isNativePlatform()) {
            try {
                const apiKey = Capacitor.getPlatform() === 'ios'
                    ? REVENUECAT_API_KEY_IOS
                    : REVENUECAT_API_KEY_ANDROID;

                if (!apiKey) {
                    console.warn(`RevenueCat API key is missing for platform: ${Capacitor.getPlatform()}`);
                    return;
                }

                console.log('Configuring RevenueCat with App User ID:', appUserID || 'anonymous');
                await Purchases.configure({
                    apiKey,
                    appUserID: appUserID || undefined
                });
                this.initialized = true;
                console.log('RevenueCat initialized successfully');
            } catch (error) {
                console.error('Failed to initialize RevenueCat:', error);
            }
        }
    }

    public async getOfferings(): Promise<PurchasesOfferings | null> {
        if (!this.initialized) await this.initialize();
        if (!this.initialized) {
            console.warn('RevenueCat not initialized. Missing API keys?');
            return null;
        }

        if (!Capacitor.isNativePlatform()) {
            console.log('Not on native platform, skipping offerings fetch');
            return null;
        }

        try {
            const offerings = await Purchases.getOfferings();
            return offerings;
        } catch (error) {
            console.error('Error fetching offerings:', error);
            return null;
        }
    }

    public async getActiveEntitlement(): Promise<'premium' | 'corporate' | 'free'> {
        if (!this.initialized) await this.initialize();
        if (!Capacitor.isNativePlatform() || !this.initialized) return 'free';

        try {
            const result = await Purchases.getCustomerInfo();
            const customerInfo = result.customerInfo;
            if (customerInfo?.entitlements?.active?.['corporate']) {
                return 'corporate';
            }
            if (customerInfo?.entitlements?.active?.['premium']) {
                return 'premium';
            }
            return 'free';
        } catch (e) {
            console.error('Failed to get customer info:', e);
            return 'free';
        }
    }

    public async purchasePackage(pkg: PurchasesPackage): Promise<{ success: boolean; tier?: 'premium' | 'corporate' }> {
        if (!this.initialized) await this.initialize();
        if (!this.initialized) {
            throw new Error('RevenueCat API key is missing or not initialized');
        }

        try {
            const { customerInfo } = await Purchases.purchasePackage({ aPackage: pkg });
            if (customerInfo?.entitlements?.active?.['corporate']) {
                return { success: true, tier: 'corporate' };
            }
            if (customerInfo?.entitlements?.active?.['premium']) {
                return { success: true, tier: 'premium' };
            }
            return { success: false };
        } catch (error: any) {
            if (error.userCancelled) {
                console.log('User cancelled purchase');
            } else {
                console.error('Purchase error:', error);
            }
            return { success: false };
        }
    }

    public async restorePurchases(): Promise<{ success: boolean; tier?: 'premium' | 'corporate' }> {
        if (!this.initialized) await this.initialize();
        if (!this.initialized) {
            throw new Error('RevenueCat API key is missing or not initialized');
        }

        try {
            const { customerInfo } = await Purchases.restorePurchases();
            if (customerInfo?.entitlements?.active?.['corporate']) {
                return { success: true, tier: 'corporate' };
            }
            if (customerInfo?.entitlements?.active?.['premium']) {
                return { success: true, tier: 'premium' };
            }
            return { success: false };
        } catch (error) {
            console.error('Restore error:', error);
            return { success: false };
        }
    }
}
