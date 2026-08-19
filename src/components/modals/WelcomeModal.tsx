import React, { useState, useEffect } from 'react';
import { useTranslation } from '../../hooks/useTranslation';

export const WelcomeModal: React.FC = () => {
    const [isOpen, setIsOpen] = useState(false);
    const [dontShowAgain, setDontShowAgain] = useState(false);
    const { t } = useTranslation();

    useEffect(() => {
        const hasSeenWelcome = localStorage.getItem('hasSeenWelcome');
        if (!hasSeenWelcome) {
            setIsOpen(true);
        }
    }, []);

    const handleClose = () => {
        if (dontShowAgain) {
            localStorage.setItem('hasSeenWelcome', 'true');
        }
        setIsOpen(false);
    };

    if (!isOpen) return null;

    return (
        <div style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.7)',
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            zIndex: 1000,
            padding: '1rem'
        }}>
            <div style={{
                backgroundColor: 'var(--surface)',
                color: 'var(--text-primary)',
                borderRadius: '16px',
                padding: '2rem',
                maxWidth: '500px',
                width: '100%',
                boxShadow: '0 10px 25px rgba(0,0,0,0.5)',
                border: '1px solid var(--border)'
            }}>
                <div style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
                    <div style={{ fontSize: '3rem', marginBottom: '1rem' }}>👋</div>
                    <h2 style={{ marginBottom: '0.5rem', color: 'var(--primary)' }}>{t('intro.title')}</h2>
                    <p style={{ color: 'var(--text-secondary)' }}>{t('intro.subtitle')}</p>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginBottom: '2rem' }}>
                    <div style={{ display: 'flex', gap: '1rem', alignItems: 'flex-start' }}>
                        <span style={{ fontSize: '1.5rem', background: 'var(--surface-elevated)', padding: '0.5rem', borderRadius: '8px' }}>📸</span>
                        <div>
                            <h4 style={{ marginBottom: '0.25rem' }}>{t('intro.point.scan.title')}</h4>
                            <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>{t('intro.point.scan')}</p>
                        </div>
                    </div>

                    <div style={{ display: 'flex', gap: '1rem', alignItems: 'flex-start' }}>
                        <span style={{ fontSize: '1.5rem', background: 'var(--surface-elevated)', padding: '0.5rem', borderRadius: '8px' }}>📊</span>
                        <div>
                            <h4 style={{ marginBottom: '0.25rem' }}>{t('intro.point.organize.title')}</h4>
                            <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>{t('intro.point.organize')}</p>
                        </div>
                    </div>

                    <div style={{ display: 'flex', gap: '1rem', alignItems: 'flex-start' }}>
                        <span style={{ fontSize: '1.5rem', background: 'var(--surface-elevated)', padding: '0.5rem', borderRadius: '8px' }}>📑</span>
                        <div>
                            <h4 style={{ marginBottom: '0.25rem' }}>{t('intro.point.report.title')}</h4>
                            <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>{t('intro.point.report')}</p>
                        </div>
                    </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                    <button
                        onClick={handleClose}
                        className="btn btn-primary btn-large"
                        style={{ width: '100%' }}
                    >
                        {t('intro.dismiss')}
                    </button>

                    <label style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '0.5rem',
                        cursor: 'pointer',
                        color: 'var(--text-secondary)',
                        fontSize: '0.9rem'
                    }}>
                        <input
                            type="checkbox"
                            checked={dontShowAgain}
                            onChange={(e) => setDontShowAgain(e.target.checked)}
                            style={{ width: 'auto' }}
                        />
                        {t('intro.neverShow')}
                    </label>
                </div>
            </div>
        </div>
    );
};
