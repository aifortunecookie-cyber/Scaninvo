import { AdMob, RewardAdPluginEvents } from '@capacitor-community/admob';
import { Capacitor } from '@capacitor/core';

const TEST_ADS = {
    android: {
        interstitial: 'ca-app-pub-3940256099942544/1033173712',
        rewarded: 'ca-app-pub-3940256099942544/5224354917',
    },
    ios: {
        interstitial: 'ca-app-pub-3940256099942544/4411468910',
        rewarded: 'ca-app-pub-3940256099942544/1712485313',
    }
};

// Public production ad unit IDs. Environment variables can still override these
// values for a different AdMob account or release channel.
const PRODUCTION_ADS = {
    android: {
        interstitial: 'ca-app-pub-1148080339435668/7480695847',
        rewarded: 'ca-app-pub-1148080339435668/9726801410',
    },
    ios: {
        interstitial: 'ca-app-pub-1148080339435668/8317285313',
        rewarded: 'ca-app-pub-1148080339435668/1918106921',
    }
};

export class AdMobService {
    private static instance: AdMobService;
    private initialized = false;
    private isShowingAd = false;

    private readonly isTesting = import.meta.env.DEV || import.meta.env.VITE_ADMOB_TESTING === 'true';

    private constructor() { }

    public static getInstance(): AdMobService {
        if (!AdMobService.instance) {
            AdMobService.instance = new AdMobService();
        }
        return AdMobService.instance;
    }

    public async initialize(): Promise<void> {
        if (this.initialized) return;

        if (Capacitor.isNativePlatform()) {
            try {
                console.log('[AdMob] Initializing Google AdMob SDK on platform:', Capacitor.getPlatform());
                if (Capacitor.getPlatform() === 'ios') {
                    try {
                        const trackingStatus = await AdMob.trackingAuthorizationStatus();
                        if (trackingStatus.status === 'notDetermined') {
                            await AdMob.requestTrackingAuthorization();
                        }
                    } catch (attErr) {
                        console.warn('[AdMob] ATT authorization request notice:', attErr);
                    }
                }

                await AdMob.initialize({
                    initializeForTesting: this.isTesting,
                });
                this.initialized = true;
                console.log('[AdMob] Google AdMob SDK initialized successfully');
            } catch (error) {
                console.error('[AdMob] Failed to initialize AdMob SDK:', error);
            }
        } else {
            console.log('[AdMob] Browser environment detected. AdMob SDK is configured for native platforms (Android & iOS).');
            this.initialized = true;
        }
    }

    private getAdUnitId(type: 'interstitial' | 'rewarded'): string {
        const platform = Capacitor.getPlatform() === 'ios' ? 'ios' : 'android';
        if (this.isTesting) return TEST_ADS[platform][type];

        const environmentIds = {
            ios: {
                interstitial: import.meta.env.VITE_ADMOB_IOS_INTERSTITIAL_ID,
                rewarded: import.meta.env.VITE_ADMOB_IOS_REWARDED_ID,
            },
            android: {
                interstitial: import.meta.env.VITE_ADMOB_ANDROID_INTERSTITIAL_ID,
                rewarded: import.meta.env.VITE_ADMOB_ANDROID_REWARDED_ID,
            },
        };

        return environmentIds[platform][type] || PRODUCTION_ADS[platform][type];
    }

    /**
     * Shows an opening or interstitial ad directly via AdMob for free users
     */
    public async showAppOpenOrInterstitialAd(tier: string = 'free'): Promise<boolean> {
        if (tier !== 'free') {
            return false; // Paid users do not see ads
        }

        if (this.isShowingAd) return false;
        this.isShowingAd = true;

        if (!this.initialized) await this.initialize();

        if (Capacitor.isNativePlatform()) {
            try {
                const adId = this.getAdUnitId('interstitial');
                console.log('[AdMob] Loading Interstitial Ad:', adId);
                await AdMob.prepareInterstitial({ adId });
                await AdMob.showInterstitial();
                this.isShowingAd = false;
                return true;
            } catch (error) {
                console.warn('[AdMob] Interstitial ad error:', error);
                this.isShowingAd = false;
                return false;
            }
        } else {
            this.isShowingAd = false;
            return true;
        }
    }

    /**
     * Shows a rewarded ad directly via AdMob to grant +1 extra receipt scan for free users (max 10/day)
     */
    public async showRewardedAd(tier: string = 'free', v2UserId?: string): Promise<{ success: boolean; message?: string }> {
        if (!this.initialized) await this.initialize();

        if (this.isShowingAd) {
            return { success: false, message: 'Bir reklam zaten oynatılıyor.' };
        }

        this.isShowingAd = true;

        if (Capacitor.isNativePlatform()) {
            return new Promise(async (resolve) => {
                let rewardGranted = false;
                const adId = this.getAdUnitId('rewarded');

                try {
                    const rewardedListener = await AdMob.addListener(RewardAdPluginEvents.Rewarded, (reward) => {
                        console.log('[AdMob] User rewarded:', reward);
                        rewardGranted = true;
                    });

                    const dismissListener = await AdMob.addListener(RewardAdPluginEvents.Dismissed, () => {
                        rewardedListener.remove();
                        dismissListener.remove();
                        this.isShowingAd = false;
                        if (rewardGranted) {
                            resolve({ success: true });
                        } else {
                            resolve({ success: false, message: 'Reklam tamamlanmadan kapatıldı.' });
                        }
                    });

                    const failedListener = await AdMob.addListener(RewardAdPluginEvents.FailedToLoad, (err) => {
                        rewardedListener.remove();
                        dismissListener.remove();
                        failedListener.remove();
                        this.isShowingAd = false;
                        console.error('[AdMob] Failed to load rewarded ad:', err);
                        resolve({ success: false, message: 'Reklam yüklenemedi: ' + (err.message || 'Hata') });
                    });

                    console.log('[AdMob] Preparing Rewarded Video Ad:', adId);
                    await AdMob.prepareRewardVideoAd({ adId, ...(v2UserId ? { ssv: { userId: v2UserId } } : {}) });
                    await AdMob.showRewardVideoAd();
                } catch (error: any) {
                    this.isShowingAd = false;
                    console.error('[AdMob] Error showing rewarded ad:', error);
                    resolve({ success: false, message: 'Reklam gösterilirken hata oluştu: ' + (error.message || '') });
                }
            });
        } else {
            // Web / browser test fallback
            this.isShowingAd = false;
            return { success: true };
        }
    }
}
