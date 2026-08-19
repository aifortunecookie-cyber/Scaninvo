import React, { useMemo } from 'react';
import { useUserData } from '../../contexts/UserDataContext';
import { useTranslation } from '../../hooks/useTranslation';

interface CurrencySelectorProps {
    variant?: 'dropdown' | 'inline';
    value?: string;
    onChange?: (currency: string) => void;
}

export const CurrencySelector: React.FC<CurrencySelectorProps> = ({ variant = 'dropdown', value, onChange }) => {
    const { userData, updateSettings } = useUserData();
    const { language, t } = useTranslation();

    const currencies = useMemo(() => {
        try {
            // Get all supported currencies from Intl API
            const supportedCurrencies = Intl.supportedValuesOf('currency');
            const displayNames = new Intl.DisplayNames(
                language === 'auto' ? undefined : [language],
                { type: 'currency' }
            );

            return supportedCurrencies.map(code => ({
                code,
                name: displayNames.of(code) || code,
                symbol: (0).toLocaleString(language === 'auto' ? undefined : language, { style: 'currency', currency: code, minimumFractionDigits: 0, maximumFractionDigits: 0 }).replace(/\d/g, '').trim()
            })).sort((a, b) => a.code.localeCompare(b.code));
        } catch (e) {
            console.error("Currency list generation failed", e);
            // Fallback to major currencies
            return [
                { code: 'TRY', name: 'Turkish Lira', symbol: '₺' },
                { code: 'USD', name: 'US Dollar', symbol: '$' },
                { code: 'EUR', name: 'Euro', symbol: '€' },
                { code: 'GBP', name: 'British Pound', symbol: '£' },
                { code: 'JPY', name: 'Japanese Yen', symbol: '¥' },
                { code: 'CNY', name: 'Chinese Yuan', symbol: '¥' },
                { code: 'RUB', name: 'Russian Ruble', symbol: '₽' },
                { code: 'INR', name: 'Indian Rupee', symbol: '₹' },
                { code: 'AZN', name: 'Azerbaijani Manat', symbol: '₼' },
                { code: 'AED', name: 'United Arab Emirates Dirham', symbol: 'د.إ' }
            ];
        }
    }, [language]);

    const currentCurrency = value !== undefined ? value : (userData?.settings?.currency || 'TRY');

    const handleChange = async (newCurrency: string) => {
        if (onChange) {
            onChange(newCurrency);
        } else if (updateSettings) {
            await updateSettings({ currency: newCurrency });
        }
    };

    if (variant === 'inline') {
        return (
            <select
                value={currentCurrency}
                onChange={(e) => handleChange(e.target.value)}
                style={{
                    padding: '0.4rem 0.8rem',
                    borderRadius: '8px',
                    border: '1px solid var(--border)',
                    background: 'var(--surface-elevated)',
                    color: 'var(--text-primary)',
                    fontSize: '0.9rem',
                    outline: 'none',
                    cursor: 'pointer'
                }}
            >
                {currencies.map(c => (
                    <option key={c.code} value={c.code}>
                        {c.code} - {c.symbol}
                    </option>
                ))}
            </select>
        );
    }

    return (
        <div className="currency-selector" style={{ position: 'relative', width: '100%' }}>
            <select
                value={currentCurrency}
                onChange={(e) => handleChange(e.target.value)}
                style={{
                    width: '100%',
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
                {currencies.map(c => (
                    <option key={c.code} value={c.code}>
                        {c.code} - {c.name} ({c.symbol})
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
