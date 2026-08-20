import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { useTranslation } from '../../hooks/useTranslation';
import { LanguageSelector } from '../common/LanguageSelector';
import { CurrencySelector } from '../common/CurrencySelector';
import logoSrc from '../../assets/logo-header.png';

export const Header: React.FC = () => {
    const { currentUser, logout } = useAuth();
    const { t } = useTranslation();
    const navigate = useNavigate();
    const [showMenu, setShowMenu] = useState(false);
    const menuRef = useRef<HTMLDivElement>(null);

    // Close menu on outside click
    useEffect(() => {
        if (!showMenu) return;

        const handleClickOutside = (e: MouseEvent | TouchEvent) => {
            if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
                setShowMenu(false);
            }
        };

        // Use a small timeout to avoid the same click that opened the menu from immediately closing it
        const timer = setTimeout(() => {
            document.addEventListener('mousedown', handleClickOutside);
            document.addEventListener('touchstart', handleClickOutside);
        }, 10);

        return () => {
            clearTimeout(timer);
            document.removeEventListener('mousedown', handleClickOutside);
            document.removeEventListener('touchstart', handleClickOutside);
        };
    }, [showMenu]);

    const handleLogout = async () => {
        try {
            await logout();
            navigate('/login');
        } catch (error) {
            console.error('Logout failed', error);
        }
    };

    return (
        <header className="app-header">
            <div className="header-bar">
                <div className="header-brand" onClick={() => navigate('/')} style={{ cursor: 'pointer' }}>
                    <div className="brand-logo" style={{ width: '44px', height: '44px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <img src={logoSrc} alt="Scaninvo Logo" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                    </div>
                    <div className="brand-text">
                        <h1 className="app-title">{t('app.name')}</h1>
                        <p className="brand-subtitle">{t('app.subtitle')}</p>
                    </div>
                </div>

                <div className="header-actions" style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                    <button
                        onClick={() => navigate('/membership')}
                        className="btn"
                        title={t('nav.membership')}
                        style={{
                            background: 'transparent',
                            color: 'var(--text-primary)',
                            border: '1px solid var(--border)',
                            borderRadius: 'var(--radius-full)',
                            padding: '6px 12px',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '8px',
                            fontSize: '0.9rem'
                        }}
                    >
                        <span style={{ fontSize: '1.1rem' }}>💎</span>
                        <span>{t('nav.membership')}</span>
                    </button>

                    <div className="header-user" ref={menuRef}>
                        <button
                            className="user-menu-btn"
                            onClick={() => setShowMenu(!showMenu)}
                            style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
                        >
                            <span className="user-name desktop-only">{currentUser?.displayName || currentUser?.email}</span>
                            <div className="user-avatar" style={{ background: 'transparent', color: 'var(--text-primary)', fontSize: '1.4rem', border: 'none' }}>
                                ⚙️
                            </div>
                        </button>

                        {showMenu && (
                            <div className="user-dropdown">
                                <div className="mobile-only" style={{ padding: '0.5rem 1rem' }}>
                                    <LanguageSelector variant="inline" />
                                    <div style={{ marginTop: '0.8rem' }}>
                                        <CurrencySelector variant="dropdown" />
                                    </div>
                                </div>
                                <div className="dropdown-divider mobile-only" />

                                <button onClick={() => { setShowMenu(false); navigate('/profile'); }}>
                                    👤 {t('nav.profile')}
                                </button>
                                <button onClick={() => { setShowMenu(false); navigate('/settings'); }}>
                                    ⚙️ {t('profile.preferences.title')}
                                </button>
                                <div className="dropdown-divider" />
                                <button onClick={handleLogout} className="text-danger">
                                    🚪 {t('nav.logout')}
                                </button>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </header>
    );
};
