import React from 'react';
import { NavLink } from 'react-router-dom';
import { useTranslation } from '../../hooks/useTranslation';
import { useUserData } from '../../contexts/UserDataContext';

export const Sidebar: React.FC = () => {
    const { t } = useTranslation();
    const { userData } = useUserData();



    return (
        <aside className="app-sidebar">
            <nav className="sidebar-nav">
                <NavLink
                    to="/"
                    className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
                    end
                >
                    <span className="nav-icon">📊</span>
                    <span className="nav-label">{t('nav.dashboard')}</span>
                </NavLink>
                <NavLink
                    to="/reports"
                    className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
                >
                    <span className="nav-icon">📈</span>
                    <span className="nav-label">{t('nav.reports') || 'AI Rapor'}</span>
                </NavLink>
                <NavLink
                    to="/receipts"
                    className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
                >
                    <span className="nav-icon">🧾</span>
                    <span className="nav-label">{t('nav.receipts')}</span>
                </NavLink>
                <NavLink
                    to="/scan"
                    className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
                >
                    <span className="nav-icon">📸</span>
                    <span className="nav-label">{t('nav.upload')}</span>
                </NavLink>

                {/* Dosyalama - Show for corporate OR users with invited folders OR users with customers/projects */}
                {(userData?.membership?.tier?.includes('corporate') ||
                    (userData?.profile?.folderAccess?.length || 0) > 0 ||
                    (userData?.customers?.length || 0) > 0 ||
                    (userData?.projects?.length || 0) > 0) && (
                        <NavLink
                            to="/corporate"
                            className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
                        >
                            <span className="nav-icon">📁</span>
                            <span className="nav-label">Dosyalama</span>
                        </NavLink>
                    )}

                <NavLink
                    to="/profile"
                    className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
                >
                    <span className="nav-icon">👤</span>
                    <span className="nav-label">{t('nav.profile')}</span>
                </NavLink>
            </nav>
        </aside>
    );
};
