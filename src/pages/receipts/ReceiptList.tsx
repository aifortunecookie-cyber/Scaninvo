import React, { useState, useMemo, useEffect } from 'react';
import { useUserData } from '../../contexts/UserDataContext';
import { useAuth } from '../../contexts/AuthContext';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from '../../hooks/useTranslation';
import { Receipt } from '../../types';
import { ReceiptDetailModal } from '../../components/receipts/ReceiptDetailModal';
import { exportReceiptsToExcel } from '../../utils/export';
import { CATEGORY_DEFINITIONS } from '../../constants/categories';
import { MultiUploadModal } from '../../components/receipts/MultiUploadModal';
import { db } from '../../services/firebase';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { PullToRefresh } from '../../components/layout/PullToRefresh';
import { isV2Enabled } from '../../services/v2/client';
import { V2DataService } from '../../services/v2/data';

type SortField = 'date' | 'amount';
type SortOrder = 'asc' | 'desc';

export const ReceiptList: React.FC = () => {
    const { userData, loading, deleteReceipt } = useUserData();
    const { currentUser } = useAuth();
    const { t, language } = useTranslation();
    const navigate = useNavigate();

    // Filter States
    const [searchTerm, setSearchTerm] = useState('');
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');
    const [selectedCategory, setSelectedCategory] = useState('');
    const [minAmount, setMinAmount] = useState('');
    const [maxAmount, setMaxAmount] = useState('');
    const [folderFilter, setFolderFilter] = useState('');

    const [showFilters, setShowFilters] = useState(false);
    const [sortField, setSortField] = useState<'date' | 'amount' | 'created'>('created');
    const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
    const [viewMode, setViewMode] = useState<'card' | 'table'>('card');

    const [selectedReceipt, setSelectedReceipt] = useState<Receipt | null>(null);
    const [showMultiUpload, setShowMultiUpload] = useState(false);
    const [showUpgradeModal, setShowUpgradeModal] = useState(false);

    // External receipts for invited folder viewing
    const [externalReceipts, setExternalReceipts] = useState<Receipt[]>([]);

    // Fetch external receipts when filtering by invited folder
    useEffect(() => {
        // Check if folder filter is for an invited folder
        const invitedAccess = userData?.profile?.folderAccess?.find(f =>
            folderFilter === `customer_${f.folderId}` || folderFilter === `project_${f.folderId}`
        );

        if (!invitedAccess || !invitedAccess.invitedByEmail || !currentUser) {
            setExternalReceipts([]);
            return;
        }

        const ownerEmail = invitedAccess.invitedByEmail;
        if(isV2Enabled){let active=true;void V2DataService.listSharedReceipts(invitedAccess.folderType,invitedAccess.folderId).then(r=>{if(active)setExternalReceipts(r)}).catch(console.error);return()=>{active=false};}
        const q = query(
            collection(db, 'users', ownerEmail, 'receipts'),
            where(invitedAccess.folderType === 'customer' ? 'customerId' : 'projectId', '==', invitedAccess.folderId),
            where('uploadedBy', '==', currentUser.uid)
        );

        const unsubscribe = onSnapshot(q, (snapshot) => {
            const receipts = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Receipt));
            setExternalReceipts(receipts);
        }, (error) => {
            console.error('Error fetching external receipts:', error);
        });

        return () => unsubscribe();
    }, [folderFilter, userData?.profile?.folderAccess, currentUser]);

    const receipts = userData?.receipts || [];

    const filteredAndSortedReceipts = useMemo(() => {
        // Check if filtering by invited folder - use external receipts
        const invitedAccess = userData?.profile?.folderAccess?.find(f =>
            folderFilter === `customer_${f.folderId}` || folderFilter === `project_${f.folderId}`
        );

        const sourceReceipts = invitedAccess ? externalReceipts : receipts;

        return sourceReceipts
            .filter(r => {
                // Search Term
                const merchant = (r.isletme_adi || '').toString().toLowerCase();
                const category = (r.kategori || '').toString().toLowerCase();
                const search = searchTerm.toLowerCase();
                const matchesSearch = merchant.includes(search) || category.includes(search);

                if (!matchesSearch) return false;

                // Date Range
                const receiptDate = new Date(r.tarih);
                if (startDate && receiptDate < new Date(startDate)) return false;
                if (endDate && receiptDate > new Date(endDate)) return false;

                // Category
                if (selectedCategory && r.kategori !== selectedCategory) return false;

                // Amount Range
                if (minAmount && r.toplam_tutar < parseFloat(minAmount)) return false;
                if (maxAmount && r.toplam_tutar > parseFloat(maxAmount)) return false;

                // Folder Filter
                if (folderFilter === 'personal') {
                    if (r.customerId || r.projectId) return false;
                } else if (folderFilter.startsWith('customer_')) {
                    const customerId = folderFilter.replace('customer_', '');
                    if (r.customerId !== customerId) return false;
                } else if (folderFilter.startsWith('project_')) {
                    const projectId = folderFilter.replace('project_', '');
                    if (r.projectId !== projectId) return false;
                }

                return true;
            })
            .sort((a, b) => {
                if (sortField === 'created') {
                    const dateA = new Date(a.createdAt || a.tarih).getTime();
                    const dateB = new Date(b.createdAt || b.tarih).getTime();
                    return sortOrder === 'asc' ? dateA - dateB : dateB - dateA;
                } else if (sortField === 'date') {
                    const dateA = new Date(a.tarih).getTime();
                    const dateB = new Date(b.tarih).getTime();
                    return sortOrder === 'asc' ? dateA - dateB : dateB - dateA;
                } else {
                    return sortOrder === 'asc'
                        ? a.toplam_tutar - b.toplam_tutar
                        : b.toplam_tutar - a.toplam_tutar;
                }
            });
    }, [receipts, externalReceipts, searchTerm, startDate, endDate, selectedCategory, minAmount, maxAmount, folderFilter, sortField, sortOrder, userData?.profile?.folderAccess]);

    // Detect duplicate receipts in the list (same merchant + date + amount)
    const duplicateIds = useMemo(() => {
        const ids = new Set<string>();
        const allReceipts = filteredAndSortedReceipts;
        for (let i = 0; i < allReceipts.length; i++) {
            for (let j = i + 1; j < allReceipts.length; j++) {
                const a = allReceipts[i];
                const b = allReceipts[j];
                const nameA = (a.isletme_adi || '').toString().toLowerCase().trim();
                const nameB = (b.isletme_adi || '').toString().toLowerCase().trim();
                const dateA = (a.tarih || '').substring(0, 10);
                const dateB = (b.tarih || '').substring(0, 10);
                if (nameA.length > 0 && nameA === nameB && dateA === dateB && Math.abs((a.toplam_tutar || 0) - (b.toplam_tutar || 0)) < 0.01) {
                    ids.add(a.id);
                    ids.add(b.id);
                }
            }
        }
        return ids;
    }, [filteredAndSortedReceipts]);

    const currencySymbol = userData?.settings.currency === 'TRY' ? '₺' :
        userData?.settings.currency === 'USD' ? '$' : '€';

    // Helper to convert ISO currency code to symbol
    const getCurrencySymbol = (receipt: Receipt): string => {
        const code = receipt.currency || userData?.settings.currency || 'TRY';
        const map: Record<string, string> = { TRY: '₺', USD: '$', EUR: '€', GBP: '£', CHF: 'CHF' };
        return map[code] || code;
    };

    if (loading) {
        return (
            <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                minHeight: '400px'
            }}>
                <div className="loading" style={{ width: '48px', height: '48px' }}></div>
            </div>
        );
    }

    const handleDelete = async (receiptId: string) => {
        await deleteReceipt(receiptId);
    };

    const handleExport = async () => {
        if (filteredAndSortedReceipts.length === 0) {
            alert(t('receipts.empty'));
            return;
        }
        await exportReceiptsToExcel(filteredAndSortedReceipts, {
            language: language as any,
            currency: userData?.settings.currency || 'TRY',
            t
        });
    };

    const handleRefresh = async () => {
        localStorage.removeItem('exchangeRateCache');
        await new Promise(r => setTimeout(r, 600));
        window.location.reload();
    };

    return (
        <>
            <PullToRefresh onRefresh={handleRefresh}>
                <div style={{ maxWidth: 'var(--content-max-width)', margin: '0 auto' }}>
                    {/* Header Section */}
                    <div style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        marginBottom: 'var(--space-6)',
                        flexWrap: 'wrap',
                        gap: 'var(--space-4)'
                    }}>
                        <div>
                            <h1 style={{ marginBottom: 'var(--space-2)' }}>{t('receipts.title')}</h1>
                            <p style={{ color: 'var(--text-secondary)' }}>
                                {filteredAndSortedReceipts.length} {t('dashboard.stats.receiptCountMonth')}
                            </p>
                        </div>

                        <div style={{
                            display: 'flex',
                            gap: 'var(--space-3)',
                            flexWrap: 'wrap',
                            justifyContent: 'flex-start',
                            width: '100%' // Ensure it takes full width for wrapping
                        }}>
                            <button
                                className="btn btn-primary"
                                onClick={() => navigate('/corporate')}
                                style={{ flex: '1 1 auto', minWidth: '120px', justifyContent: 'center' }}
                            >
                                <span>📁</span> <span className="desktop-only" style={{ marginLeft: '5px' }}>{t('receipts.filing', { defaultValue: 'Dosyalama' })}</span>
                            </button>
                            <button
                                className="btn btn-primary"
                                onClick={handleExport}
                                title={t('receipts.exportExcel')}
                                style={{ flex: '1 1 auto', minWidth: '100px', justifyContent: 'center' }}
                            >
                                <span>📤</span> <span className="desktop-only" style={{ marginLeft: '5px' }}>{t('receipts.exportExcel')}</span>
                            </button>
                            <button
                                className="btn btn-primary"
                                onClick={() => setShowMultiUpload(true)}
                                style={{ flex: '1 1 auto', minWidth: '120px', justifyContent: 'center' }}
                            >
                                <span>📸</span> <span className="desktop-only" style={{ marginLeft: '5px' }}>{t('actions.quickAdd')}</span>
                            </button>
                        </div>
                    </div>

                    {/* Filters Section */}
                    <div className="card" style={{ marginBottom: 'var(--space-6)' }}>
                        <div
                            style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                cursor: 'pointer',
                                userSelect: 'none'
                            }}
                            onClick={() => setShowFilters(!showFilters)}
                        >
                            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
                                <span style={{ fontSize: '1.25rem' }}>🔍</span>
                                <span style={{ fontWeight: 600 }}>{showFilters ? t('receipts.filters.toggleClose') : t('receipts.filters.toggleOpen')}</span>
                            </div>
                            <span>{showFilters ? '▲' : '▼'}</span>
                        </div>

                        {showFilters && (
                            <div style={{ marginTop: 'var(--space-6)', display: 'grid', gap: 'var(--space-4)', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}>
                                {/* Search */}
                                <div>
                                    <label className="form-label">{t('receipts.filters.keywordLabel')}</label>
                                    <input
                                        type="text"
                                        className="form-input"
                                        placeholder={t('receipts.filters.keywordPlaceholder')}
                                        value={searchTerm}
                                        onChange={(e) => setSearchTerm(e.target.value)}
                                    />
                                </div>

                                {/* Category */}
                                <div>
                                    <label className="form-label">{t('receipts.filters.categoryLabel')}</label>
                                    <select
                                        className="form-select"
                                        value={selectedCategory}
                                        onChange={(e) => setSelectedCategory(e.target.value)}
                                    >
                                        <option value="">{t('receipts.filters.categoryAll')}</option>
                                        {CATEGORY_DEFINITIONS.map(cat => (
                                            <option key={cat.canonical} value={cat.canonical}>{t(`categories.${cat.key}`)}</option>
                                        ))}
                                    </select>
                                </div>

                                {/* Date Range */}
                                <div>
                                    <label className="form-label">{t('receipts.filters.startLabel')}</label>
                                    <input
                                        type="date"
                                        className="form-input"
                                        value={startDate}
                                        onChange={(e) => setStartDate(e.target.value)}
                                    />
                                </div>
                                <div>
                                    <label className="form-label">{t('receipts.filters.endLabel')}</label>
                                    <input
                                        type="date"
                                        className="form-input"
                                        value={endDate}
                                        onChange={(e) => setEndDate(e.target.value)}
                                    />
                                </div>

                                {/* Amount Range */}
                                <div>
                                    <label className="form-label">{t('receipts.filters.amountMinLabel')}</label>
                                    <input
                                        type="number"
                                        className="form-input"
                                        placeholder="0"
                                        value={minAmount}
                                        onChange={(e) => setMinAmount(e.target.value)}
                                    />
                                </div>
                                <div>
                                    <label className="form-label">{t('receipts.filters.amountMaxLabel')}</label>
                                    <input
                                        type="number"
                                        className="form-input"
                                        placeholder="10000"
                                        value={maxAmount}
                                        onChange={(e) => setMaxAmount(e.target.value)}
                                    />
                                </div>

                                {/* Folder Filter */}
                                <div>
                                    <label className="form-label">Klasör</label>
                                    <select
                                        className="form-select"
                                        value={folderFilter}
                                        onChange={(e) => setFolderFilter(e.target.value)}
                                    >
                                        <option value="">Tüm Fişler</option>
                                        <option value="personal">Kişisel Fişlerim</option>
                                        {userData?.customers?.map(c => (
                                            <option key={c.id} value={`customer_${c.id}`}>🏢 {c.name}</option>
                                        ))}
                                        {userData?.projects?.map(p => (
                                            <option key={p.id} value={`project_${p.id}`}>📂 {p.name}</option>
                                        ))}
                                        {userData?.profile?.folderAccess?.map(f => (
                                            <option key={`inv_${f.folderId}`} value={`${f.folderType}_${f.folderId}`}>
                                                📨 {f.folderName} (Davet)
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </div>
                        )}
                    </div>

                    {/* View and Sort Controls */}
                    <div style={{
                        display: 'flex',
                        justifyContent: 'flex-end',
                        marginBottom: 'var(--space-4)',
                        gap: 'var(--space-4)'
                    }}>
                        <div style={{ display: 'flex', gap: '0.5rem' }}>
                            <button
                                className={`btn ${viewMode === 'card' ? 'btn-primary' : 'btn-secondary'}`}
                                onClick={() => setViewMode('card')}
                                title={t('actions.cardView')}
                                style={{ padding: '0.4rem 0.8rem' }}
                            >
                                📑
                            </button>
                            <button
                                className={`btn ${viewMode === 'table' ? 'btn-primary' : 'btn-secondary'}`}
                                onClick={() => setViewMode('table')}
                                title={t('actions.tableView')}
                                style={{ padding: '0.4rem 0.8rem' }}
                            >
                                📋
                            </button>
                        </div>

                        <select
                            className="form-select"
                            style={{ width: 'auto' }}
                            value={sortField}
                            onChange={(e) => setSortField(e.target.value as any)}
                        >
                            <option value="created">{t('receipts.sort.latest')}</option>
                            <option value="date">{t('receipts.sort.date') || 'Tarihe Göre'}</option>
                            <option value="amount">{t('receipts.sort.amount')}</option>
                        </select>
                        <button
                            className="btn btn-ghost"
                            onClick={() => setSortOrder(prev => prev === 'asc' ? 'desc' : 'asc')}
                            title={sortOrder === 'asc' ? t('actions.ascending') : t('actions.descending')}
                        >
                            {sortOrder === 'asc' ? '↑' : '↓'}
                        </button>
                    </div>

                    {/* Receipts List */}
                    {filteredAndSortedReceipts.length > 0 ? (
                        viewMode === 'table' ? (
                            <div className="table-container" style={{ overflowX: 'auto', background: 'var(--bg-card)', borderRadius: '12px', padding: '1rem' }}>
                                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.9rem' }}>
                                    <thead>
                                        <tr style={{ borderBottom: '1px solid var(--border)', textAlign: 'left', color: 'var(--text-secondary)' }}>
                                            <th style={{ padding: '10px' }}>{t('receipts.sort.date') || 'Tarih'}</th>
                                            <th style={{ padding: '10px' }}>{t('receipts.form.merchant')}</th>
                                            <th style={{ padding: '10px' }}>{t('receipts.form.category')}</th>
                                            <th style={{ padding: '10px', textAlign: 'right' }}>{t('receipts.form.total')}</th>
                                            <th style={{ padding: '10px', textAlign: 'center' }}>{t('result.actions.title')}</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {filteredAndSortedReceipts.map((receipt) => (
                                            <tr
                                                key={receipt.id}
                                                style={{ borderBottom: '1px solid var(--border-light)', cursor: 'pointer' }}
                                                onClick={() => setSelectedReceipt(receipt)}
                                                className="hover-row"
                                            >
                                                <td style={{ padding: '12px 10px' }}>{new Date(receipt.tarih).toLocaleDateString(language === 'tr' ? 'tr-TR' : 'en-US')}</td>
                                                <td style={{ padding: '12px 10px', fontWeight: 500 }}>
                                                    {receipt.isletme_adi}
                                                    {duplicateIds.has(receipt.id) && (
                                                        <span title={t('receipts.duplicateBadge')} style={{
                                                            marginLeft: '6px',
                                                            fontSize: '0.7rem',
                                                            background: 'var(--warning, #f59e0b)',
                                                            color: '#000',
                                                            padding: '1px 6px',
                                                            borderRadius: '4px',
                                                            fontWeight: 600
                                                        }}>⚠️ {t('receipts.duplicate')}</span>
                                                    )}
                                                </td>
                                                <td style={{ padding: '12px 10px' }}>
                                                    <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                                        <span>{CATEGORY_DEFINITIONS.find(c => c.canonical === receipt.kategori)?.icon}</span>
                                                        {t(`categories.${CATEGORY_DEFINITIONS.find(c => c.canonical === receipt.kategori)?.key || 'other'}`)}
                                                    </span>
                                                </td>
                                                <td style={{ padding: '12px 10px', textAlign: 'right', fontWeight: 600, color: 'var(--success)' }}>
                                                    {receipt.toplam_tutar.toFixed(2)} {getCurrencySymbol(receipt)}
                                                    {receipt.convertedAmount && receipt.currency && receipt.currency !== (userData?.settings.currency || 'TRY') && (
                                                        <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 400 }}>
                                                            ≈ {receipt.convertedAmount.toFixed(2)} {currencySymbol}
                                                        </div>
                                                    )}
                                                </td>
                                                <td style={{ padding: '12px 10px', textAlign: 'center' }}>
                                                    <button
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            if (confirm(t('error.deleteConfirm'))) {
                                                                handleDelete(receipt.id);
                                                            }
                                                        }}
                                                        className="btn btn-danger btn-small"
                                                        title={t('result.actions.delete')}
                                                        style={{ padding: '4px 8px' }}
                                                    >
                                                        🗑
                                                    </button>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        ) : (
                            <div className="receipt-list">
                                {filteredAndSortedReceipts.map((receipt) => (
                                    <div
                                        key={receipt.id}
                                        className="receipt-card"
                                        onClick={() => setSelectedReceipt(receipt)}
                                        style={{ cursor: 'pointer' }}
                                    >
                                        <div className="receipt-icon">
                                            {CATEGORY_DEFINITIONS.find(c => c.canonical === receipt.kategori)?.icon || '📄'}
                                        </div>
                                        <div className="receipt-info">
                                            <h3 className="receipt-merchant">
                                                {receipt.isletme_adi}
                                                {duplicateIds.has(receipt.id) && (
                                                    <span title={t('receipts.duplicateBadge')} style={{
                                                        marginLeft: '8px',
                                                        fontSize: '0.65rem',
                                                        background: 'var(--warning, #f59e0b)',
                                                        color: '#000',
                                                        padding: '2px 8px',
                                                        borderRadius: '4px',
                                                        fontWeight: 600,
                                                        verticalAlign: 'middle'
                                                    }}>⚠️ {t('receipts.duplicate')}</span>
                                                )}
                                            </h3>
                                            <div className="receipt-meta">
                                                <span>{new Date(receipt.tarih).toLocaleDateString(language === 'tr' ? 'tr-TR' : language === 'de' ? 'de-DE' : 'en-GB')}</span>
                                                <span>•</span>
                                                <span>{t(`categories.${CATEGORY_DEFINITIONS.find(c => c.canonical === receipt.kategori)?.key || 'other'}`)}</span>
                                            </div>
                                        </div>

                                        {/* Right Side - Amount and Actions */}
                                        <div style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: 'var(--space-4)'
                                        }}>
                                            <div style={{ textAlign: 'right' }}>
                                                <div style={{
                                                    fontWeight: 800,
                                                    color: 'var(--success)',
                                                    fontVariantNumeric: 'tabular-nums'
                                                }}>
                                                    {receipt.toplam_tutar.toFixed(2)} {getCurrencySymbol(receipt)}
                                                </div>
                                                {receipt.convertedAmount && receipt.currency && receipt.currency !== (userData?.settings.currency || 'TRY') && (
                                                    <div style={{
                                                        fontSize: '0.75rem',
                                                        color: 'var(--text-muted)',
                                                        marginTop: '2px'
                                                    }}>
                                                        ≈ {receipt.convertedAmount.toFixed(2)} {currencySymbol}
                                                    </div>
                                                )}
                                                {receipt.urunler && receipt.urunler.length > 0 && (
                                                    <div style={{
                                                        color: 'var(--text-muted)',
                                                        marginTop: 'var(--space-1)'
                                                    }}>
                                                        {receipt.urunler.length} {t('items.title').toLowerCase()}
                                                    </div>
                                                )}
                                            </div>
                                            <button
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    if (confirm(t('error.deleteConfirm'))) {
                                                        handleDelete(receipt.id);
                                                    }
                                                }}
                                                className="btn btn-danger btn-small"
                                                title={t('result.actions.delete')}
                                            >
                                                🗑
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )
                    ) : (
                        <div className="empty-state">
                            <div className="empty-icon">🔍</div>
                            <h3>{t('receipts.empty')}</h3>
                            <p style={{ color: 'var(--text-secondary)' }}>
                                {t('receipts.clearFilters')}
                            </p>
                            <button
                                className="btn btn-ghost"
                                onClick={() => {
                                    setSearchTerm('');
                                    setStartDate('');
                                    setEndDate('');
                                    setSelectedCategory('');
                                    setMinAmount('');
                                    setMaxAmount('');
                                }}
                                style={{ marginTop: 'var(--space-4)' }}
                            >
                                {t('receipts.clearFilters')}
                            </button>
                        </div>
                    )}
                </div>
            </PullToRefresh>

            {/* Modals outside of PullToRefresh to prevent transform bug with position: fixed */}
            {selectedReceipt && (
                <ReceiptDetailModal
                    receipt={selectedReceipt}
                    onClose={() => setSelectedReceipt(null)}
                    onDelete={handleDelete}
                    currencySymbol={currencySymbol}
                />
            )}

            {showMultiUpload && (
                <MultiUploadModal
                    onClose={() => setShowMultiUpload(false)}
                />
            )}

            {showUpgradeModal && (
                <div className="modal-overlay" onClick={() => setShowUpgradeModal(false)}>
                    <div className="modal-content" onClick={e => e.stopPropagation()} style={{ maxWidth: '400px', textAlign: 'center', padding: '30px' }}>
                        <div style={{ fontSize: '3rem', marginBottom: '15px' }}>🏢</div>
                        <h2 style={{ marginBottom: '10px' }}>Kurumsal Özellik</h2>
                        <p style={{ color: 'var(--text-secondary)', marginBottom: '20px' }}>
                            {t('receipts.corporateFilingFeature', { defaultValue: 'Dosyalama ve Proje Takibi özelliği sadece Kurumsal üyelik paketlerinde geçerlidir.' })}
                        </p>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                            <button
                                onClick={() => navigate('/membership')}
                                className="btn btn-primary"
                            >
                                {t('membership.upgradeButton', { defaultValue: 'Üyelik Paketlerini İncele' })}
                            </button>
                            <button
                                onClick={() => setShowUpgradeModal(false)}
                                className="btn btn-secondary"
                            >
                                Kapat
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
};
