import React, { useState, useEffect } from 'react';
import { useUserData } from '../../contexts/UserDataContext';
import { useTranslation } from '../../hooks/useTranslation';
import { LanguageSelector } from '../../components/common/LanguageSelector';
import { CurrencySelector } from '../../components/common/CurrencySelector';

export const Settings: React.FC = () => {
    const { userData, loading, updateSettings } = useUserData();
    const { t } = useTranslation();
    const [currency, setCurrency] = useState<string>('TRY');
    const [theme, setTheme] = useState<'dark' | 'light'>('dark');
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState('');
    const [isSuccess, setIsSuccess] = useState(false);

    useEffect(() => {
        if (userData?.settings) {
            setCurrency(userData.settings.currency || 'TRY');
            setTheme(userData.settings.theme || 'dark');

            // Apply theme immediately
            if (userData.settings.theme === 'light') {
                document.documentElement.setAttribute('data-theme', 'light');
            } else {
                document.documentElement.removeAttribute('data-theme');
            }
        }
    }, [userData]);

    // Also apply when local state changes (preview)
    useEffect(() => {
        if (theme === 'light') {
            document.documentElement.setAttribute('data-theme', 'light');
        } else {
            document.documentElement.removeAttribute('data-theme');
        }
    }, [theme]);

    const handleSave = async () => {
        setSaving(true);
        setMessage('');
        try {
            await updateSettings({
                currency: currency || 'TRY',
                theme: theme || 'dark',
                language: userData?.settings?.language || 'tr'
            });
            setIsSuccess(true);
            setMessage(t('settings.saved'));
        } catch (error) {
            setIsSuccess(false);
            setMessage(t('settings.error'));
            console.error(error);
        } finally {
            setSaving(false);
        }
    };

    if (loading) {
        return <div>{t('loading.message')}</div>;
    }

    return (
        <div className="settings-container">
            <h1 style={{ marginBottom: '2rem' }}>{t('profile.preferences.title')}</h1>

            <div style={{ maxWidth: '600px' }}>
                <div style={{ marginBottom: '2rem' }}>
                    <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 'bold' }}>
                        {t('profile.preferences.currencyLabel')}
                    </label>
                    <CurrencySelector variant="inline" value={currency} onChange={setCurrency} />
                </div>

                <div style={{ marginBottom: '2rem' }}>
                    <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 'bold' }}>
                        {t('profile.preferences.languageLabel')}
                    </label>
                    <div style={{
                        width: '100%',
                        padding: '0.5rem',
                        backgroundColor: 'var(--surface-elevated)',
                        border: '1px solid var(--border)',
                        borderRadius: '8px'
                    }}>
                        <LanguageSelector variant="inline" />
                    </div>
                </div>

                <div style={{ marginBottom: '2rem' }}>
                    <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 'bold' }}>
                        {t('theme.toggle')}
                    </label>
                    <select
                        value={theme}
                        onChange={(e) => setTheme(e.target.value as 'dark' | 'light')}
                        style={{
                            width: '100%',
                            padding: '0.75rem',
                            backgroundColor: 'var(--surface-elevated)',
                            border: '1px solid var(--border)',
                            borderRadius: '8px',
                            color: 'var(--text-primary)'
                        }}
                    >
                        <option value="dark">{t('theme.dark')}</option>
                        <option value="light">{t('theme.light')}</option>
                    </select>
                </div>

                {message && (
                    <div style={{
                        padding: '1rem',
                        marginBottom: '1rem',
                        backgroundColor: isSuccess ? '#4CAF50' : '#ff5555',
                        borderRadius: '8px',
                        color: '#fff'
                    }}>
                        {message}
                    </div>
                )}

                <button
                    onClick={handleSave}
                    disabled={saving}
                    style={{
                        padding: '1rem 2rem',
                        backgroundColor: saving ? '#666' : '#4CAF50',
                        color: '#fff',
                        border: 'none',
                        borderRadius: '8px',
                        cursor: saving ? 'not-allowed' : 'pointer',
                        fontWeight: 'bold'
                    }}
                >
                    {saving ? t('profile.status.saving') : t('profile.updateButton')}
                </button>
            </div>
        </div>
    );
};
