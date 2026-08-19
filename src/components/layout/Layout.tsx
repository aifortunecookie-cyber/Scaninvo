import React from 'react';
import { Outlet } from 'react-router-dom';
import { Header } from './Header';
import { Sidebar } from './Sidebar';
import { BottomNav } from './BottomNav';
import { WelcomeModal } from '../modals/WelcomeModal';
import { VerificationModal } from '../auth/VerificationModal';

import { useUserData } from '../../contexts/UserDataContext';
import { AdMobService } from '../../services/admob';

export const Layout: React.FC = () => {
    const { userData } = useUserData();

    React.useEffect(() => {
        AdMobService.getInstance().initialize();

        const tier = userData?.membership?.tier || 'free';
        const hasShown = sessionStorage.getItem('admob_app_open_shown');

        if (tier === 'free' && !hasShown) {
            const timer = setTimeout(() => {
                AdMobService.getInstance().showAppOpenOrInterstitialAd(tier);
                sessionStorage.setItem('admob_app_open_shown', 'true');
            }, 1200);
            return () => clearTimeout(timer);
        }
    }, [userData?.membership?.tier]);

    return (
        <div className="app-layout">
            <Header />
            <div className="main-container">
                <Sidebar />
                <main className="content-area">
                    <Outlet />
                </main>
            </div>
            <BottomNav />
            <WelcomeModal />
            <VerificationModal />
        </div>
    );
};
