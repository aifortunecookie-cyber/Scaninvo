import React from 'react';
import { NavLink } from 'react-router-dom';
import { useTranslation } from '../../hooks/useTranslation';

export const BottomNav: React.FC = () => {
    const { t } = useTranslation();

    return (
        <nav className="bottom-nav">
            <NavLink
                to="/"
                className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
                end
            >
                <span className="nav-icon">📊</span>
                <span className="nav-label">{t('nav.home')}</span>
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
                className={({ isActive }) => `nav-item scan-action ${isActive ? 'active' : ''}`}
            >
                <span className="nav-icon">📸</span>
            </NavLink>

            <NavLink
                to="/reports"
                className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
            >
                <span className="nav-icon">✨</span>
                <span className="nav-label">{t('nav.reports')}</span>
            </NavLink>
            <NavLink
                to="/profile"
                className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
            >
                <span className="nav-icon">👤</span>
                <span className="nav-label">{t('nav.profile')}</span>
            </NavLink>
        </nav>
    );
};
