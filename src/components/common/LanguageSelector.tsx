import React from 'react';
import { useTranslation } from '../../hooks/useTranslation';
import { LanguageCode } from '../../types';

interface LanguageSelectorProps {
    variant?: 'dropdown' | 'inline';
}

export const LanguageSelector: React.FC<LanguageSelectorProps> = ({ variant = 'dropdown' }) => {
    const { t, language, setLanguage } = useTranslation();

    const languages: { code: LanguageCode; label: string; flag: string }[] = [
        { code: 'auto', label: t('language.option.auto', { defaultValue: 'Otomatik' }), flag: '🌍' },
        { code: 'tr', label: t('language.option.tr', { defaultValue: 'Türkçe' }), flag: '🇹🇷' },
        { code: 'en', label: t('language.option.en', { defaultValue: 'English' }), flag: '🇺🇸' },
        { code: 'de', label: t('language.option.de', { defaultValue: 'Deutsch' }), flag: '🇩🇪' }
    ];

    if (variant === 'inline') {
        return (
            <div style={{ display: 'flex', gap: '0.5rem' }}>
                {languages.map((lang) => (
                    <button
                        key={lang.code}
                        onClick={() => setLanguage(lang.code)}
                        style={{
                            background: language === lang.code ? 'var(--primary)' : 'var(--surface-elevated)',
                            color: language === lang.code ? '#fff' : 'var(--text-secondary)',
                            border: '1px solid var(--border)',
                            borderRadius: '8px',
                            padding: '0.4rem 0.8rem',
                            cursor: 'pointer',
                            fontSize: '0.9rem',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.4rem',
                            transition: 'all 0.2s'
                        }}
                    >
                        <span>{lang.flag}</span>
                        <span>{lang.code.toUpperCase()}</span>
                    </button>
                ))}
            </div>
        );
    }

    return (
        <div className="language-selector" style={{ position: 'relative', display: 'inline-block' }}>
            <select
                value={language}
                onChange={(e) => setLanguage(e.target.value as LanguageCode)}
                style={{
                    appearance: 'none',
                    background: 'var(--surface-elevated)',
                    color: 'var(--text-primary)',
                    border: '1px solid var(--border)',
                    borderRadius: '8px',
                    padding: '0.5rem 2rem 0.5rem 0.8rem',
                    fontSize: '0.9rem',
                    cursor: 'pointer',
                    outline: 'none'
                }}
            >
                {languages.map((lang) => (
                    <option key={lang.code} value={lang.code}>
                        {lang.flag} {lang.label}
                    </option>
                ))}
            </select>
            <div style={{
                position: 'absolute',
                right: '0.8rem',
                top: '50%',
                transform: 'translateY(-50%)',
                pointerEvents: 'none',
                color: 'var(--text-secondary)',
                fontSize: '0.8rem'
            }}>
                ▼
            </div>
        </div>
    );
};
