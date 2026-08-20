import React, { useMemo, useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useUserData } from '../contexts/UserDataContext';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from '../hooks/useTranslation';
import { CATEGORY_DEFINITIONS } from '../constants/categories';
import { db } from '../services/firebase';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { convertCurrency } from '../services/exchangeRate';
import { Receipt } from '../types';
import {
    LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
    PieChart, Pie, Cell, Legend
} from 'recharts';
import { PullToRefresh } from '../components/layout/PullToRefresh';
import { isV2Enabled } from '../services/v2/client';
import { V2DataService } from '../services/v2/data';

const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#8884d8', '#82ca9d', '#ffc658'];

export const Dashboard: React.FC = () => {
    const { currentUser } = useAuth();
    const { userData, loading } = useUserData();
    const { t, language } = useTranslation();
    const navigate = useNavigate();

    const [selectedMonth, setSelectedMonth] = useState<number | 'all'>(new Date().getMonth());
    const [selectedYear, setSelectedYear] = useState<number>(new Date().getFullYear());
    const [dashboardFilter, setDashboardFilter] = useState<string>('personal');

    // External receipts for invited folder viewing
    const [externalReceipts, setExternalReceipts] = useState<Receipt[]>([]);

    // Fetch external receipts when viewing invited folder
    useEffect(() => {
        if (!dashboardFilter.startsWith('invited_') || !userData?.profile?.folderAccess || !currentUser) {
            setExternalReceipts(prev => prev.length === 0 ? prev : []);
            return;
        }

        const parts = dashboardFilter.split('_');
        const folderType = parts[1];
        const folderId = parts.slice(2).join('_');

        const access = userData.profile.folderAccess.find(f => f.folderId === folderId);
        if (!access || !access.invitedByEmail) {
            setExternalReceipts(prev => prev.length === 0 ? prev : []);
            return;
        }

        if(isV2Enabled){let active=true;void V2DataService.listSharedReceipts(folderType as 'customer'|'project',folderId).then(r=>{if(active)setExternalReceipts(r)}).catch(console.error);return()=>{active=false};}

        // Listen to owner's receipts, filtered by folder and uploadedBy current user
        const ownerEmail = access.invitedByEmail;
        const q = query(
            collection(db, 'users', ownerEmail, 'receipts'),
            where(folderType === 'customer' ? 'customerId' : 'projectId', '==', folderId),
            where('uploadedBy', '==', currentUser.uid)
        );

        const unsubscribe = onSnapshot(q, (snapshot) => {
            const receipts = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Receipt));
            setExternalReceipts(receipts);
        }, (error) => {
            console.error('Error fetching external receipts:', error);
        });

        return () => unsubscribe();
    }, [dashboardFilter, userData?.profile?.folderAccess, currentUser]);

    // Filtered Receipts Calculation
    const filteredReceipts = useMemo(() => {
        if (!userData || !userData.receipts) return [];

        let receipts = userData.receipts;
        if (dashboardFilter === 'personal') {
            receipts = userData.receipts.filter(r => !r.customerId && !r.projectId);
        } else if (dashboardFilter.startsWith('customer_')) {
            const customerId = dashboardFilter.replace('customer_', '');
            receipts = userData.receipts.filter(r => r.customerId === customerId);
        } else if (dashboardFilter.startsWith('project_')) {
            const projectId = dashboardFilter.replace('project_', '');
            receipts = userData.receipts.filter(r => r.projectId === projectId);
        } else if (dashboardFilter.startsWith('invited_')) {
            // Invited folder selected - use external receipts fetched from owner's DB
            receipts = externalReceipts;
        }
        return receipts;
    }, [userData, dashboardFilter, externalReceipts]);

    const userCurrency = userData?.settings.currency || 'TRY';
    const [tempConversions, setTempConversions] = useState<Record<string, number>>({});

    // Dynamic currency conversion effect
    useEffect(() => {
        const fetchConversions = async () => {
            const needsConversion = filteredReceipts.filter(r => {
                const rCurrency = r.currency || 'TRY';
                if (rCurrency === userCurrency) return false;
                if (r.convertedAmount && r.targetCurrency === userCurrency) return false;
                // If we already tried and failed (stored as -1) or succeeded
                if (tempConversions[r.id] !== undefined) return false;
                return true;
            });

            if (needsConversion.length === 0) return;

            const newConversions: Record<string, number> = {};

            await Promise.all(needsConversion.map(async (r) => {
                const effectiveRCurrency = r.currency || 'TRY';
                let date = new Date().toISOString().split('T')[0]; // Fallback to today

                try {
                    if (r.tarih) {
                        // Attempt to parse ISO string or fallback
                        const d = new Date(r.tarih);
                        if (!isNaN(d.getTime())) {
                            date = d.toISOString().split('T')[0];
                        }
                    }
                } catch (e) {
                    console.warn('Invalid date for receipt:', r.id);
                }

                const result = await convertCurrency(r.toplam_tutar, effectiveRCurrency, userCurrency, date);

                if (result) {
                    newConversions[r.id] = result.convertedAmount;
                } else {
                    // Mark as failed/processed to prevent retry loop
                    newConversions[r.id] = -1;
                }
            }));

            if (Object.keys(newConversions).length > 0) {
                setTempConversions(prev => ({ ...prev, ...newConversions }));
            }
        };

        if (filteredReceipts.length > 0) {
            fetchConversions();
        }
    }, [filteredReceipts, userCurrency, tempConversions]);

    // Clear temp conversions when user currency changes to force re-calculation
    useEffect(() => {
        setTempConversions({});
    }, [userCurrency]);

    const stats = useMemo(() => {
        if (!userData || !userData.receipts) return {
            totalReceipts: 0,
            monthlySpend: 0,
            budget: 0,
            chartData: [],
            categoryData: [],
            monthlyChange: 0
        };

        // Use pre-calculated filteredReceipts

        const now = new Date();
        let startOfMonth, endOfMonth;

        if (selectedMonth === 'all') {
            // All months in the year
            startOfMonth = new Date(selectedYear, 0, 1);
            endOfMonth = new Date(selectedYear, 11, 31);
        } else {
            startOfMonth = new Date(selectedYear, selectedMonth, 1);
            endOfMonth = new Date(selectedYear, selectedMonth + 1, 0);
        }

        const startOfLastMonth = new Date(selectedYear, selectedMonth === 'all' ? -1 : selectedMonth - 1, 1);
        const endOfLastMonth = new Date(selectedYear, selectedMonth === 'all' ? 0 : selectedMonth, 0);

        let isLoading = false;

        // Helper: Get amount in user's currency (uses convertedAmount for foreign currency)
        const getEffectiveAmount = (r: Receipt): number => {
            const rCurrency = r.currency || 'TRY';

            // 1. Same currency
            if (rCurrency === userCurrency) {
                return r.toplam_tutar;
            }

            // 2. Check temp conversions (dynamic calculation)
            if (tempConversions[r.id] !== undefined) {
                return tempConversions[r.id] === -1 ? r.toplam_tutar : tempConversions[r.id];
            }

            // 3. Check stored conversions (valid only if target matches)
            if (r.convertedAmount && r.targetCurrency === userCurrency) {
                return r.convertedAmount;
            }

            // 4. Legacy check: If targetCurrency is missing but convertedAmount exists.
            if (r.convertedAmount && !r.targetCurrency && userCurrency === 'TRY') {
                return r.convertedAmount;
            }

            // 5. Fallback: Needs conversion but not available yet
            isLoading = true;
            return 0; // Return 0 to avoid wrong summation
        };

        // Monthly Spend Calculation (for selected month)
        const monthlyReceipts = filteredReceipts.filter(r => {
            const receiptDate = new Date(r.tarih);
            if (selectedMonth === 'all') {
                return receiptDate.getFullYear() === selectedYear;
            }
            return receiptDate.getMonth() === selectedMonth && receiptDate.getFullYear() === selectedYear;
        });

        const lastMonthReceipts = filteredReceipts.filter(r => {
            const receiptDate = new Date(r.tarih);
            return receiptDate >= startOfLastMonth && receiptDate <= endOfLastMonth;
        });

        const monthlySpend = monthlyReceipts.reduce((sum, r) => sum + getEffectiveAmount(r), 0);
        const lastMonthSpend = lastMonthReceipts.reduce((sum, r) => sum + getEffectiveAmount(r), 0);
        const monthlyChange = lastMonthSpend > 0
            ? ((monthlySpend - lastMonthSpend) / lastMonthSpend) * 100
            : 0;

        // Chart Data: Last 12 Months for selected year
        const chartData = [];
        for (let i = 0; i < 12; i++) {
            const d = new Date(selectedYear, i, 1);
            const monthKey = `months.${d.toLocaleString('en-US', { month: 'long' }).toLowerCase()}`;
            const monthName = t(monthKey) !== monthKey ? t(monthKey).substring(0, 3) : d.toLocaleDateString(language === 'tr' ? 'tr-TR' : (language === 'de' ? 'de-DE' : 'en-US'), { month: 'short' });

            const total = filteredReceipts
                .filter(r => {
                    const rd = new Date(r.tarih);
                    return rd.getMonth() === i && rd.getFullYear() === selectedYear;
                })
                .reduce((sum, r) => sum + getEffectiveAmount(r), 0);

            chartData.push({ name: monthName, tutar: total });
        }

        // Category Data: Distribution for selected month
        const categoryMap = new Map<string, number>();
        monthlyReceipts.forEach(r => {
            const current = categoryMap.get(r.kategori) || 0;
            categoryMap.set(r.kategori, current + getEffectiveAmount(r));
        });

        const categoryData = Array.from(categoryMap.entries())
            .map(([name, value]) => ({ name, value }))
            .sort((a, b) => b.value - a.value)
            .slice(0, 5);



        // Foreign currency breakdown for selected month
        const foreignCurrencyMap = new Map<string, { total: number; count: number; convertedTotal: number }>();
        monthlyReceipts.forEach(r => {
            const receiptCurrency = r.currency || userCurrency;
            if (receiptCurrency !== userCurrency) {
                const existing = foreignCurrencyMap.get(receiptCurrency) || { total: 0, count: 0, convertedTotal: 0 };
                foreignCurrencyMap.set(receiptCurrency, {
                    total: existing.total + r.toplam_tutar,
                    count: existing.count + 1,
                    convertedTotal: existing.convertedTotal + getEffectiveAmount(r)
                });
            }
        });

        const foreignCurrencyStats = Array.from(foreignCurrencyMap.entries())
            .map(([currency, data]) => ({ currency, ...data }))
            .sort((a, b) => b.total - a.total);

        return {
            isLoading,
            totalReceipts: filteredReceipts.length,
            monthlySpend,
            budget: userData.monthlyBudget,
            chartData,
            categoryData,
            monthlyChange,
            foreignCurrencyStats
        };
    }, [userData, selectedMonth, selectedYear, t, language, dashboardFilter, externalReceipts, tempConversions]);

    if (loading) {
        return (
            <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh' }}>
                <div className="loading"></div>
            </div>
        );
    }

    const currency = userData?.settings.currency || 'TRY';
    const currencyMap: Record<string, string> = { TRY: '₺', USD: '$', EUR: '€', GBP: '£', CHF: 'CHF' };
    const currencySymbol = currencyMap[currency] || currency;

    const budgetUsage = stats.budget > 0 ? (stats.monthlySpend / stats.budget) * 100 : 0;
    const isOverBudget = budgetUsage > 100;

    const months = [
        t('months.january'), t('months.february'), t('months.march'), t('months.april'),
        t('months.may'), t('months.june'), t('months.july'), t('months.august'),
        t('months.september'), t('months.october'), t('months.november'), t('months.december')
    ];

    const years = Array.from({ length: 5 }, (_, i) => new Date().getFullYear() - i);

    const handleRefresh = async () => {
        // Clear exchange rate cache to force new attempts
        localStorage.removeItem('exchangeRateCache');
        // Give a slight delay before reload
        await new Promise(r => setTimeout(r, 600));
        window.location.reload();
    };

    return (
        <PullToRefresh onRefresh={handleRefresh}>
            <div style={{ maxWidth: 'var(--content-max-width)', margin: '0 auto' }}>
                {/* Welcome Section */}
                <div style={{ marginBottom: 'var(--space-8)' }}>
                    <h1 style={{ marginBottom: 'var(--space-2)' }}>
                        {t('dashboard.title')}
                    </h1>
                    <p style={{ color: 'var(--text-secondary)' }}>
                        {t('dashboard.overview')}
                    </p>
                </div>

                {/* Dashboard Quick Filter (Personal vs Corporate vs Invited) */}
                {((userData?.customers?.length || 0) > 0 || (userData?.projects?.length || 0) > 0 || (userData?.profile?.folderAccess?.length || 0) > 0) ? (
                    <div style={{ marginBottom: 'var(--space-6)', display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
                        <span style={{ fontWeight: 600, color: 'var(--text-secondary)' }}>{t('dashboard.filter.label')}</span>
                        <select
                            value={dashboardFilter}
                            onChange={e => setDashboardFilter(e.target.value)}
                            className="form-select"
                            style={{ minWidth: '200px', fontWeight: 600 }}
                        >
                            <option value="personal">{t('dashboard.filter.personal')}</option>

                            {/* Owned Customers */}
                            {userData?.customers?.map(c => (
                                <option key={c.id} value={`customer_${c.id}`}>{t('dashboard.filter.customer', { name: c.name })}</option>
                            ))}

                            {/* Owned Projects */}
                            {userData?.projects?.map(p => (
                                <option key={p.id} value={`project_${p.id}`}>{t('dashboard.filter.project', { name: p.name })}</option>
                            ))}

                            {/* Invited Folders - Show for ALL users */}
                            {(userData?.profile?.folderAccess?.length || 0) > 0 && (
                                <optgroup label={t('dashboard.filter.invitedFolders')}>
                                    {userData?.profile?.folderAccess?.map(f => (
                                        <option key={`invited_${f.folderId}`} value={`invited_${f.folderType}_${f.folderId}`}>
                                            {f.folderName} {t('dashboard.filter.invitedLabel')}
                                        </option>
                                    ))}
                                </optgroup>
                            )}
                        </select>
                    </div>
                ) : null}

                {/* Month/Year Filters */}
                <div style={{
                    display: 'flex',
                    gap: 'var(--space-4)',
                    marginBottom: 'var(--space-8)',
                    flexWrap: 'wrap',
                    alignItems: 'center'
                }}>
                    <div>
                        <label style={{ display: 'block', marginBottom: 'var(--space-2)', fontWeight: 600 }}>
                            {t('dashboard.monthSelector.label')}
                        </label>
                        <select
                            value={selectedMonth}
                            onChange={(e) => setSelectedMonth(e.target.value === 'all' ? 'all' : Number(e.target.value))}
                            style={{ minWidth: '150px' }}
                        >
                            <option value="all">{t('dashboard.monthAll')}</option>
                            {months.map((month, index) => (
                                <option key={index} value={index}>{month}</option>
                            ))}
                        </select>
                    </div>
                    <div>
                        <label style={{ display: 'block', marginBottom: 'var(--space-2)', fontWeight: 600 }}>
                            {t('dashboard.yearSelector.label')}
                        </label>
                        <select
                            value={selectedYear}
                            onChange={(e) => setSelectedYear(Number(e.target.value))}
                            style={{ minWidth: '120px' }}
                        >
                            {years.map(year => (
                                <option key={year} value={year}>{year}</option>
                            ))}
                        </select>
                    </div>
                </div>

                {/* Summary Cards Grid */}
                <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
                    gap: 'var(--space-6)',
                    marginBottom: 'var(--space-8)'
                }}>
                    {/* Total Receipts Card */}
                    <div className="card" style={{ position: 'relative', overflow: 'hidden' }}>
                        <div style={{
                            position: 'absolute',
                            top: '-20px',
                            right: '-20px',
                            fontSize: '5rem',
                            opacity: 0.1
                        }}>🧾</div>
                        <h3 className="card-title">{t('dashboard.stats.receiptCountMonth')}</h3>
                        <p className="card-value">{stats.totalReceipts}</p>
                        <p style={{
                            color: 'var(--text-muted)',
                            marginTop: 'var(--space-2)'
                        }}>
                            {t('dashboard.stats.receiptCountAll')}
                        </p>
                    </div>

                    {/* Monthly Spend Card */}
                    <div className="card" style={{ position: 'relative', overflow: 'hidden' }}>
                        <div style={{
                            position: 'absolute',
                            top: '-20px',
                            right: '-20px',
                            fontSize: '5rem',
                            opacity: 0.1
                        }}>💰</div>
                        <h3 className="card-title">{t('dashboard.stats.totalSpentMonth')}</h3>
                        <p className="card-value" style={{
                            background: 'linear-gradient(135deg, var(--primary), var(--primary-light))',
                            WebkitBackgroundClip: 'text',
                            WebkitTextFillColor: 'transparent',
                            backgroundClip: 'text'
                        }}>
                            {stats.isLoading ? '...' : stats.monthlySpend.toFixed(2)} {currencySymbol}
                        </p>
                        {stats.monthlyChange !== 0 && (
                            <div style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 'var(--space-2)',
                                marginTop: 'var(--space-2)',
                                color: stats.monthlyChange > 0 ? 'var(--danger)' : 'var(--success)'
                            }}>
                                <span>{stats.monthlyChange > 0 ? '↗' : '↘'}</span>
                                <span>{Math.abs(stats.monthlyChange).toFixed(1)}%</span>
                            </div>
                        )}
                    </div>

                    {/* Budget Card */}
                    <div className="card" style={{
                        position: 'relative',
                        overflow: 'hidden',
                        borderColor: isOverBudget ? 'var(--danger)' : 'var(--border)'
                    }}>
                        <div style={{
                            position: 'absolute',
                            top: '-20px',
                            right: '-20px',
                            fontSize: '5rem',
                            opacity: 0.1
                        }}>🎯</div>
                        <h3 className="card-title">{t('dashboard.budgetTracker')}</h3>
                        <p className="card-value">
                            {stats.budget > 0 ? (stats.isLoading ? '...' : `${stats.budget.toFixed(2)} ${currencySymbol}`) : t('budget.notSet')}
                        </p>
                        {stats.budget > 0 && (
                            <div style={{ marginTop: 'var(--space-3)' }}>
                                <div style={{
                                    width: '100%',
                                    height: '8px',
                                    background: 'var(--surface)',
                                    borderRadius: 'var(--radius-full)',
                                    overflow: 'hidden'
                                }}>
                                    <div style={{
                                        width: `${Math.min(budgetUsage, 100)}%`,
                                        height: '100%',
                                        background: isOverBudget
                                            ? 'var(--danger)'
                                            : budgetUsage > 80
                                                ? 'var(--warning)'
                                                : 'var(--success)',
                                        transition: 'width 0.5s ease',
                                        borderRadius: 'var(--radius-full)'
                                    }}></div>
                                </div>
                                <p style={{
                                    color: 'var(--text-muted)',
                                    marginTop: 'var(--space-2)'
                                }}>
                                    {isOverBudget
                                        ? t('budget.overLimit', { amount: stats.isLoading ? '...' : `${(stats.monthlySpend - stats.budget).toFixed(0)}` })
                                        : t('budget.remaining', { amount: stats.isLoading ? '...' : `${(stats.budget - stats.monthlySpend).toFixed(0)}` })
                                    }
                                </p>
                            </div>
                        )}
                    </div>
                </div>

                {/* Foreign Currency Spending - Compact inline */}
                {stats.foreignCurrencyStats && stats.foreignCurrencyStats.length > 0 && (
                    <div style={{
                        marginBottom: 'var(--space-6)',
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: 'var(--space-3)'
                    }}>
                        {stats.foreignCurrencyStats.map(fc => {
                            const flagMap: Record<string, string> = { EUR: '🇪🇺', USD: '🇺🇸', GBP: '🇬🇧', CHF: '🇨🇭', TRY: '🇹🇷' };
                            const fcSymbol = flagMap[fc.currency] || fc.currency;
                            const userSymbol = currencySymbol;
                            const flag = flagMap[fc.currency] || '';
                            return (
                                <div key={fc.currency} style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '6px',
                                    padding: '6px 12px',
                                    background: 'var(--surface)',
                                    borderRadius: 'var(--radius-md)',
                                    border: '1px solid var(--border)',
                                    fontSize: '0.82rem'
                                }}>
                                    <span>{flag}</span>
                                    <span style={{ fontWeight: 700 }}>{fc.total.toFixed(2)} {fc.currency}</span>
                                    <span style={{ color: 'var(--text-muted)' }}>=</span>
                                    <span style={{ fontWeight: 600, color: 'var(--primary)' }}>
                                        {stats.isLoading ? '...' : `${fc.convertedTotal.toFixed(2)} ${userSymbol}`}
                                    </span>
                                    <span style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>({fc.count} {t('dashboard.foreignCurrency.receiptCount')})</span>
                                </div>
                            );
                        })}
                    </div>
                )}

                {/* Charts Section */}
                <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
                    gap: 'var(--space-6)',
                    marginBottom: 'var(--space-8)'
                }}>
                    {/* Category List */}
                    <div className="card">
                        <h3 style={{
                            marginBottom: 'var(--space-6)',
                            fontWeight: 700
                        }}>📊 {t('dashboard.categoryChartTitle')}</h3>
                        {stats.categoryData.length > 0 ? (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
                                {stats.categoryData.map((category, index) => {
                                    const total = (stats.categoryData as Array<{ name: string; value: number }>).reduce((sum, c) => sum + c.value, 0);
                                    const percentage = (category.value / total) * 100;
                                    return (
                                        <div key={index} style={{
                                            padding: 'var(--space-4)',
                                            background: 'var(--surface)',
                                            borderRadius: 'var(--radius-md)',
                                            borderLeft: `4px solid ${COLORS[index % COLORS.length]}`
                                        }}>
                                            <div style={{
                                                display: 'flex',
                                                justifyContent: 'space-between',
                                                alignItems: 'center',
                                                marginBottom: 'var(--space-2)'
                                            }}>
                                                <span style={{ fontWeight: 600 }}>
                                                    {t(`categories.${CATEGORY_DEFINITIONS.find(c => c.canonical === category.name)?.key || 'other'}`)}
                                                </span>
                                                <span style={{
                                                    fontWeight: 800,
                                                    color: COLORS[index % COLORS.length]
                                                }}>
                                                    {percentage.toFixed(1)}%
                                                </span>
                                            </div>
                                            <div style={{
                                                color: 'var(--text-secondary)'
                                            }}>
                                                {stats.isLoading ? '...' : category.value.toFixed(2)} {currencySymbol}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        ) : (
                            <div style={{
                                textAlign: 'center',
                                padding: 'var(--space-8)',
                                color: 'var(--text-muted)'
                            }}>
                                {t('dashboard.noCategoryData')}
                            </div>
                        )}
                    </div>

                    {/* Trend Chart */}
                    <div className="card">
                        <h3 style={{
                            marginBottom: 'var(--space-6)',
                            fontWeight: 700
                        }}>📈 {t('dashboard.trendChartTitle')}</h3>
                        <div style={{ width: '100%', height: '300px' }}>
                            <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
                                <LineChart data={stats.chartData}>
                                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                                    <XAxis
                                        dataKey="name"
                                        stroke="var(--text-muted)"
                                        style={{ fontSize: '0.8rem' }}
                                    />
                                    <YAxis
                                        stroke="var(--text-muted)"
                                        style={{ fontSize: '0.8rem' }}
                                    />
                                    <Tooltip
                                        contentStyle={{
                                            backgroundColor: 'var(--surface-elevated)',
                                            border: '1px solid var(--border)',
                                            borderRadius: 'var(--radius-md)',
                                            color: 'var(--text-primary)',
                                            boxShadow: 'var(--shadow-lg)'
                                        }}
                                        itemStyle={{ color: 'var(--primary)' }}
                                    />
                                    <Line
                                        type="monotone"
                                        dataKey="tutar"
                                        stroke="var(--primary)"
                                        strokeWidth={3}
                                        dot={{ r: 6, fill: 'var(--primary)' }}
                                        activeDot={{ r: 8 }}
                                        name={t('dashboard.stats.trendDataset')}
                                    />
                                </LineChart>
                            </ResponsiveContainer>
                        </div>
                    </div>
                </div>
            </div>
        </PullToRefresh>
    );
};
