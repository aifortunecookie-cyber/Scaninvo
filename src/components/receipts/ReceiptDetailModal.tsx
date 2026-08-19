import { Receipt } from '../../types';
import { useTranslation } from '../../hooks/useTranslation';
import { useUserData } from '../../contexts/UserDataContext';
import { convertCurrency } from '../../services/exchangeRate';
import React, { useState, useEffect } from 'react';
import { CATEGORY_DEFINITIONS } from '../../constants/categories';
import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

interface ReceiptDetailModalProps {
    receipt: Receipt;
    onClose: () => void;
    onDelete: (id: string) => void;
    onSave?: () => void;
    currencySymbol: string;
}

interface VATBreakdown {
    rate: number;
    subtotal: number;
    vatAmount: number;
    total: number;
}

export const ReceiptDetailModal: React.FC<ReceiptDetailModalProps> = ({ receipt, onClose, onDelete, onSave, currencySymbol }) => {
    const { updateReceipt, addReceipt, userData } = useUserData();
    const { t, language } = useTranslation();
    const [isEditing, setIsEditing] = useState(!receipt.id);
    const [editedReceipt, setEditedReceipt] = useState<Receipt>(receipt);
    const [viewingImage, setViewingImage] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);

    // Convert ISO currency code to symbol for display
    const currencyCodeToSymbol = (code: string): string => {
        const map: Record<string, string> = { TRY: '₺', USD: '$', EUR: '€', GBP: '£', CHF: 'CHF' };
        return map[code] || code;
    };

    // Use receipt's currency if available, otherwise fallback to app setting
    const displayCurrency = currencyCodeToSymbol(receipt.currency || currencySymbol);

    useEffect(() => {
        setEditedReceipt(receipt);
    }, [receipt]);

    const handleSave = async () => {
        setIsSubmitting(true);
        try {
            // Recalculate totals based on items if items exist, otherwise preserve user input
            const hasItems = Array.isArray(editedReceipt.urunler) && editedReceipt.urunler.length > 0;
            const newTotal = hasItems
                ? Math.round(editedReceipt.urunler.reduce((sum, item) => sum + (Number(item.toplam_fiyat) || 0), 0) * 100) / 100
                : (Number(editedReceipt.toplam_tutar) || 0);
            const newTotalVAT = hasItems
                ? Math.round(editedReceipt.urunler.reduce((sum, item) => {
                    const price = Number(item.toplam_fiyat) || 0;
                    const rate = Number(item.kdv_orani) || 0;
                    const basePrice = price / (1 + rate / 100);
                    return sum + (price - basePrice);
                }, 0) * 100) / 100
                : (Number(editedReceipt.toplam_kdv) || 0);

            const updatedReceipt = {
                ...editedReceipt,
                toplam_tutar: newTotal,
                toplam_kdv: newTotalVAT
            };

            // Check for potential duplicate if it's a new receipt
            if (!receipt.id && userData?.receipts) {
                const isDuplicate = userData.receipts.some(r => {
                    const name1 = (r.isletme_adi || '').toString().toLowerCase().trim();
                    const name2 = (updatedReceipt.isletme_adi || '').toString().toLowerCase().trim();
                    const date1 = (r.tarih || '').substring(0, 10);
                    const date2 = (updatedReceipt.tarih || '').substring(0, 10);

                    return name1 === name2 && date1 === date2 && Math.abs((r.toplam_tutar || 0) - (updatedReceipt.toplam_tutar || 0)) < 0.01 && name1.length > 0;
                });

                if (isDuplicate) {
                    const confirmSave = window.confirm(t('modal.receipt.duplicateWarn'));
                    if (!confirmSave) {
                        setIsSubmitting(false);
                        return;
                    }
                }
            }

            // If onSave callback exists, this is a NEW receipt from camera scan.
            // We must use addReceipt, not updateReceipt.
            if (onSave) {
                // This is a new receipt being saved for the first time
                await addReceipt(updatedReceipt);
                onSave();
            } else if (receipt.id) {
                // This is an existing receipt being edited
                await updateReceipt(updatedReceipt);
                setIsEditing(false);
            } else {
                // Fallback: treat as new
                await addReceipt(updatedReceipt);
                setIsEditing(false);
            }
        } catch (error) {
            console.error('Failed to save receipt:', error);
            alert(t('modal.receipt.updateError'));
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleSavePersonal = async () => {
        setIsSubmitting(true);
        try {
            // Recalculate totals (same logic)
            const hasItems = Array.isArray(editedReceipt.urunler) && editedReceipt.urunler.length > 0;
            const newTotal = hasItems
                ? Math.round(editedReceipt.urunler.reduce((sum, item) => sum + (Number(item.toplam_fiyat) || 0), 0) * 100) / 100
                : (Number(editedReceipt.toplam_tutar) || 0);
            const newTotalVAT = hasItems
                ? Math.round(editedReceipt.urunler.reduce((sum, item) => {
                    const price = Number(item.toplam_fiyat) || 0;
                    const rate = Number(item.kdv_orani) || 0;
                    const basePrice = price / (1 + rate / 100);
                    return sum + (price - basePrice);
                }, 0) * 100) / 100
                : (Number(editedReceipt.toplam_kdv) || 0);

            const updatedReceipt = {
                ...editedReceipt,
                toplam_tutar: newTotal,
                toplam_kdv: newTotalVAT,
                customerId: undefined, // Clear corporate fields
                projectId: undefined
            };

            // Check for potential duplicate if it's a new receipt
            if (!receipt.id && userData?.receipts) {
                const isDuplicate = userData.receipts.some(r => {
                    const name1 = (r.isletme_adi || '').toString().toLowerCase().trim();
                    const name2 = (updatedReceipt.isletme_adi || '').toString().toLowerCase().trim();
                    const date1 = (r.tarih || '').substring(0, 10);
                    const date2 = (updatedReceipt.tarih || '').substring(0, 10);

                    return name1 === name2 && date1 === date2 && Math.abs((r.toplam_tutar || 0) - (updatedReceipt.toplam_tutar || 0)) < 0.01 && name1.length > 0;
                });

                if (isDuplicate) {
                    const confirmSave = window.confirm(t('modal.receipt.duplicateWarn'));
                    if (!confirmSave) {
                        setIsSubmitting(false);
                        return;
                    }
                }
            }

            await addReceipt(updatedReceipt);

            if (onSave) onSave();
            else setIsEditing(false);

        } catch (error) {
            console.error('Failed to save personal receipt:', error);
            alert(t('modal.receipt.updateError'));
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleItemChange = (index: number, field: string, value: any) => {
        const newItems = [...editedReceipt.urunler];
        newItems[index] = { ...newItems[index], [field]: value };
        setEditedReceipt({ ...editedReceipt, urunler: newItems });
    };

    const calculateVATBreakdown = (): VATBreakdown[] => {
        const breakdown: Record<number, VATBreakdown> = {};

        receipt.urunler.forEach(item => {
            const rate = item.kdv_orani || 0;
            if (!breakdown[rate]) {
                breakdown[rate] = { rate, subtotal: 0, vatAmount: 0, total: 0 };
            }

            const total = item.toplam_fiyat;
            const base = total / (1 + rate / 100);
            const vat = total - base;

            breakdown[rate].subtotal += base;
            breakdown[rate].vatAmount += vat;
            breakdown[rate].total += total;
        });

        return Object.values(breakdown).sort((a, b) => a.rate - b.rate);
    };

    const vatBreakdown = calculateVATBreakdown();

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal-content" onClick={e => e.stopPropagation()}>
                <div className="modal-header">
                    <div style={{ flex: 1 }}>
                        {isEditing ? (
                            <input
                                type="text"
                                value={editedReceipt.isletme_adi}
                                onChange={e => setEditedReceipt({ ...editedReceipt, isletme_adi: e.target.value })}
                                className="edit-input title-input"
                                placeholder={t('modal.receipt.businessName')}
                            />
                        ) : (
                            <h2>{receipt.isletme_adi}</h2>
                        )}

                        {isEditing ? (
                            <input
                                type="datetime-local"
                                value={editedReceipt.tarih ? new Date(editedReceipt.tarih).toISOString().slice(0, 16) : ''}
                                onChange={e => setEditedReceipt({ ...editedReceipt, tarih: e.target.value })}
                                className="edit-input"
                                style={{ marginTop: '0.5rem' }}
                            />
                        ) : (
                            <p style={{ color: 'var(--text-muted)', margin: 0, fontSize: '0.9rem' }}>
                                {new Date(receipt.tarih).toLocaleDateString(language === 'tr' ? 'tr-TR' : language === 'de' ? 'de-DE' : 'en-GB', {
                                    year: 'numeric',
                                    month: 'long',
                                    day: 'numeric',
                                    hour: '2-digit',
                                    minute: '2-digit'
                                })}
                            </p>
                        )}
                    </div>
                    <button
                        onClick={onClose}
                        style={{
                            background: 'transparent',
                            border: 'none',
                            color: 'var(--text-muted)',
                            fontSize: '1.5rem',
                            cursor: 'pointer',
                            marginLeft: '1rem'
                        }}
                    >
                        ×
                    </button>
                </div>

                <div className="modal-body">
                    <div style={{ marginBottom: '1.5rem' }}>
                        <div className="detail-row">
                            <span className="detail-label">{t('modal.receipt.category')}</span>
                            {isEditing ? (
                                <select
                                    value={editedReceipt.kategori}
                                    onChange={e => setEditedReceipt({ ...editedReceipt, kategori: e.target.value })}
                                    className="edit-input"
                                >
                                    {CATEGORY_DEFINITIONS.map(cat => (
                                        <option key={cat.key} value={cat.canonical}>
                                            {t(`categories.${cat.key}`)}
                                        </option>
                                    ))}
                                </select>
                            ) : (
                                <span className="detail-value">
                                    {t(`categories.${CATEGORY_DEFINITIONS.find(c => c.canonical === receipt.kategori)?.key || 'other'}`)}
                                </span>
                            )}
                        </div>
                        <div className="detail-row">
                            <span className="detail-label">{t('modal.receipt.receiptNo')}</span>
                            {isEditing ? (
                                <input
                                    type="text"
                                    value={editedReceipt.fis_numarasi || ''}
                                    onChange={e => setEditedReceipt({ ...editedReceipt, fis_numarasi: e.target.value })}
                                    className="edit-input"
                                />
                            ) : (
                                <span className="detail-value">{receipt.fis_numarasi || '-'}</span>
                            )}
                        </div>
                        <div className="detail-row">
                            <span className="detail-label">{t('modal.receipt.invoiceNo')}</span>
                            {isEditing ? (
                                <input
                                    type="text"
                                    value={editedReceipt.fatura_numarasi || ''}
                                    onChange={e => setEditedReceipt({ ...editedReceipt, fatura_numarasi: e.target.value })}
                                    className="edit-input"
                                />
                            ) : (
                                <span className="detail-value">{receipt.fatura_numarasi || '-'}</span>
                            )}
                        </div>
                        <div className="detail-row">
                            <span className="detail-label">Vergi Dairesi</span>
                            {isEditing ? (
                                <input
                                    type="text"
                                    value={editedReceipt.vergi_dairesi || ''}
                                    onChange={e => setEditedReceipt({ ...editedReceipt, vergi_dairesi: e.target.value })}
                                    className="edit-input"
                                />
                            ) : (
                                <span className="detail-value">{receipt.vergi_dairesi || '-'}</span>
                            )}
                        </div>
                        <div className="detail-row">
                            <span className="detail-label">VKN / TCKN</span>
                            {isEditing ? (
                                <input
                                    type="text"
                                    value={editedReceipt.vergi_numarasi || ''}
                                    onChange={e => setEditedReceipt({ ...editedReceipt, vergi_numarasi: e.target.value })}
                                    className="edit-input"
                                />
                            ) : (
                                <span className="detail-value">{receipt.vergi_numarasi || '-'}</span>
                            )}
                        </div>
                        <div className="detail-row">
                            <span className="detail-label">{t('modal.receipt.note')}</span>
                            {isEditing ? (
                                <textarea
                                    value={editedReceipt.note || ''}
                                    onChange={e => setEditedReceipt({ ...editedReceipt, note: e.target.value })}
                                    className="edit-input"
                                    rows={3}
                                    style={{ resize: 'vertical', fontFamily: 'inherit' }}
                                />
                            ) : (
                                <span className="detail-value" style={{ whiteSpace: 'pre-wrap' }}>{receipt.note || '-'}</span>
                            )}
                        </div>

                        {/* Corporate Filing Fields */}
                        <div className="detail-row">
                            <span className="detail-label">Müşteri</span>
                            {isEditing ? (
                                <select
                                    value={editedReceipt.customerId || ''}
                                    onChange={e => setEditedReceipt({ ...editedReceipt, customerId: e.target.value })}
                                    className="edit-input"
                                >
                                    <option value="">Seçiniz</option>
                                    {/* Owned Customers */}
                                    {userData?.customers?.map(c => (
                                        <option key={c.id} value={c.id}>{c.name}</option>
                                    ))}
                                    {/* Invited Customers (exclude duplicates) */}
                                    {userData?.profile?.folderAccess?.filter(f =>
                                        f.folderType === 'customer' &&
                                        !userData?.customers?.some(c => c.id === f.folderId)
                                    ).map(f => (
                                        <option key={`inv_${f.folderId}`} value={f.folderId}>{f.folderName} (Davet)</option>
                                    ))}
                                </select>
                            ) : (
                                <span className="detail-value">
                                    {(userData?.customers?.find(c => c.id === receipt.customerId)?.name) ||
                                        (userData?.profile?.folderAccess?.find(f => f.folderId === receipt.customerId && f.folderType === 'customer')?.folderName) ||
                                        '-'}
                                </span>
                            )}
                        </div>
                        <div className="detail-row">
                            <span className="detail-label">Proje</span>
                            {isEditing ? (
                                <select
                                    value={editedReceipt.projectId || ''}
                                    onChange={e => setEditedReceipt({ ...editedReceipt, projectId: e.target.value })}
                                    className="edit-input"
                                >
                                    <option value="">Seçiniz</option>
                                    {/* Owned Projects */}
                                    {userData?.projects?.filter(p => !editedReceipt.customerId || p.customerId === editedReceipt.customerId).map(p => (
                                        <option key={p.id} value={p.id}>{p.name}</option>
                                    ))}
                                    {/* Invited Projects (exclude duplicates) */}
                                    {userData?.profile?.folderAccess?.filter(f =>
                                        f.folderType === 'project' &&
                                        !userData?.projects?.some(p => p.id === f.folderId)
                                    ).map(f => (
                                        <option key={`inv_${f.folderId}`} value={f.folderId}>{f.folderName} (Davet)</option>
                                    ))}
                                </select>
                            ) : (
                                <span className="detail-value">
                                    {(userData?.projects?.find(p => p.id === receipt.projectId)?.name) ||
                                        (userData?.profile?.folderAccess?.find(f => f.folderId === receipt.projectId && f.folderType === 'project')?.folderName) ||
                                        '-'}
                                </span>
                            )}
                        </div>
                    </div>

                    <h3 style={{ fontSize: '1.1rem', marginBottom: '0.5rem' }}>{t('modal.receipt.products')}</h3>
                    <div style={{ overflowX: 'auto' }}>
                        <table className="items-table">
                            <thead>
                                <tr>
                                    <th>{t('modal.receipt.product')}</th>
                                    <th style={{ width: '60px' }}>{t('modal.receipt.quantity')}</th>
                                    <th style={{ width: '60px' }}>{t('modal.receipt.vat')}</th>
                                    <th style={{ textAlign: 'right', width: '80px' }}>{t('modal.receipt.amount')}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {(isEditing ? editedReceipt.urunler : receipt.urunler).map((item, index) => (
                                    <React.Fragment key={index}>
                                        <tr>
                                            <td>
                                                {isEditing ? (
                                                    <input
                                                        type="text"
                                                        value={item.urun_adi}
                                                        onChange={e => handleItemChange(index, 'urun_adi', e.target.value)}
                                                        className="edit-input"
                                                    />
                                                ) : item.urun_adi}
                                            </td>
                                            <td>
                                                {isEditing ? (
                                                    <input
                                                        type="number"
                                                        value={item.miktar}
                                                        onChange={e => handleItemChange(index, 'miktar', parseFloat(e.target.value))}
                                                        className="edit-input"
                                                        style={{ width: '100%' }}
                                                    />
                                                ) : item.miktar}
                                            </td>
                                            <td>
                                                {isEditing ? (
                                                    <input
                                                        type="number"
                                                        value={item.kdv_orani}
                                                        onChange={e => handleItemChange(index, 'kdv_orani', parseFloat(e.target.value))}
                                                        className="edit-input"
                                                        style={{ width: '100%' }}
                                                    />
                                                ) : `%${item.kdv_orani}`}
                                            </td>
                                            <td style={{ textAlign: 'right' }}>
                                                {isEditing ? (
                                                    <input
                                                        type="number"
                                                        value={item.toplam_fiyat}
                                                        onChange={e => handleItemChange(index, 'toplam_fiyat', parseFloat(e.target.value))}
                                                        className="edit-input"
                                                        style={{ width: '100%', textAlign: 'right' }}
                                                    />
                                                ) : `${item.toplam_fiyat.toFixed(2)} ${displayCurrency}`}
                                            </td>
                                        </tr>
                                        {item.discount_amount ? (
                                            <tr style={{ color: 'var(--danger)', fontSize: '0.85em', background: 'transparent' }}>
                                                <td style={{ paddingLeft: '1.5rem', borderBottom: '1px dashed var(--border)' }}>↳ İndirim</td>
                                                <td style={{ borderBottom: '1px dashed var(--border)' }}></td>
                                                <td style={{ borderBottom: '1px dashed var(--border)' }}></td>
                                                <td style={{ textAlign: 'right', borderBottom: '1px dashed var(--border)' }}>
                                                    -{item.discount_amount.toFixed(2)} {displayCurrency}
                                                </td>
                                            </tr>
                                        ) : null}
                                    </React.Fragment>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    {!isEditing && (
                        <div style={{ marginTop: '1.5rem' }}>
                            <h3 style={{ fontSize: '1.1rem', marginBottom: '0.5rem' }}>{t('modal.receipt.vatDetails')}</h3>
                            <table className="items-table" style={{ fontSize: '0.85rem' }}>
                                <thead>
                                    <tr>
                                        <th>{t('modal.receipt.rate')}</th>
                                        <th style={{ textAlign: 'right' }}>{t('modal.receipt.base')}</th>
                                        <th style={{ textAlign: 'right' }}>{t('modal.receipt.vatAmount')}</th>
                                        <th style={{ textAlign: 'right' }}>{t('modal.receipt.total')}</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {vatBreakdown.map((vat, index) => (
                                        <tr key={index}>
                                            <td>%{vat.rate}</td>
                                            <td style={{ textAlign: 'right' }}>{vat.subtotal.toFixed(2)} {displayCurrency}</td>
                                            <td style={{ textAlign: 'right' }}>{vat.vatAmount.toFixed(2)} {displayCurrency}</td>
                                            <td style={{ textAlign: 'right' }}>{vat.total.toFixed(2)} {displayCurrency}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}

                    <div className="total-section" style={{ marginTop: '1.5rem' }}>
                        <div className="total-row grand-total">
                            <span>{t('modal.receipt.grandTotal')}</span>
                            <span>
                                {isEditing
                                    ? editedReceipt.urunler.reduce((sum, item) => sum + item.toplam_fiyat, 0).toFixed(2)
                                    : receipt.toplam_tutar.toFixed(2)
                                } {displayCurrency}
                            </span>
                        </div>
                        {!isEditing && receipt.currency && userData?.settings.currency && receipt.currency !== userData.settings.currency && (
                            <DynamicConversionDisplay receipt={receipt} userCurrency={userData.settings.currency} />
                        )}
                    </div>
                </div>

                <div className="modal-footer" style={{ flexWrap: 'wrap' }}>
                    {isEditing ? (
                        <>
                            <button
                                onClick={() => setIsEditing(false)}
                                className="btn btn-secondary btn-small"
                            >
                                {t('modal.receipt.cancel')}
                            </button>
                            {!receipt.id && (
                                <button
                                    onClick={handleSavePersonal}
                                    disabled={isSubmitting}
                                    className="btn btn-secondary btn-small"
                                    style={{ marginRight: '0.5rem', opacity: isSubmitting ? 0.7 : 1 }}
                                >
                                    {isSubmitting ? '...' : 'Kişisel Olarak Kaydet'}
                                </button>
                            )}
                            <button
                                onClick={handleSave}
                                disabled={isSubmitting}
                                className="btn btn-primary btn-small"
                                style={{ opacity: isSubmitting ? 0.7 : 1, cursor: isSubmitting ? 'not-allowed' : 'pointer' }}
                            >
                                {isSubmitting ? '...' : (editedReceipt.customerId || editedReceipt.projectId ? 'Projeye Kaydet' : t('modal.receipt.save'))}
                            </button>
                        </>
                    ) : (
                        <>
                            <button
                                onClick={() => {
                                    if (confirm(t('modal.receipt.deleteConfirm'))) {
                                        onDelete(receipt.id);
                                        onClose();
                                    }
                                }}
                                className="btn btn-danger btn-small"
                                style={{ marginRight: 'auto' }}
                            >
                                {t('modal.receipt.delete')}
                            </button>
                            <button
                                onClick={() => setIsEditing(true)}
                                className="btn btn-secondary btn-small"
                            >
                                ✏️ {t('modal.receipt.edit')}
                            </button>
                            {receipt.image_url && (
                                <button
                                    type="button"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        setViewingImage(true);
                                    }}
                                    className="btn btn-secondary btn-small"
                                >
                                    📷 {t('result.actions.viewImage')}
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={onClose}
                                className="btn btn-primary btn-small"
                            >
                                {t('modal.receipt.close')}
                            </button>
                        </>
                    )}
                </div>
            </div>

            {/* Full Screen Image Viewer Overlay */}
            {viewingImage && receipt.image_url && (
                <div
                    className="image-viewer-overlay"
                    onClick={(e) => {
                        e.stopPropagation();
                        setViewingImage(false);
                    }}
                    style={{
                        position: 'fixed',
                        top: 0,
                        left: 0,
                        right: 0,
                        bottom: 0,
                        backgroundColor: 'rgba(0,0,0,0.9)',
                        zIndex: 2000,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'zoom-out'
                    }}
                >
                    {/* Top Bar for Buttons */}
                    <div style={{
                        position: 'absolute',
                        top: '0',
                        left: '0',
                        right: '0',
                        padding: 'max(20px, env(safe-area-inset-top)) 20px 20px',
                        display: 'flex',
                        justifyContent: 'flex-end',
                        gap: '15px',
                        zIndex: 10000,
                        background: 'linear-gradient(to bottom, rgba(0,0,0,0.5) 0%, rgba(0,0,0,0) 100%)'
                    }}>
                        <button
                            onClick={async (e) => {
                                e.stopPropagation();
                                const fileName = `scaninvo-fis-${receipt.fis_numarasi || receipt.id}.jpg`;
                                try {
                                    if (Capacitor.isNativePlatform()) {
                                        // Save and share logic
                                        const response = await fetch(receipt.image_url!);
                                        const blob = await response.blob();
                                        const reader = new FileReader();
                                        const base64 = await new Promise<string>((resolve) => {
                                            reader.onloadend = () => resolve((reader.result as string).split(',')[1]);
                                            reader.readAsDataURL(blob);
                                        });
                                        const saveResult = await Filesystem.writeFile({
                                            path: fileName,
                                            data: base64,
                                            directory: Directory.Cache,
                                        });
                                        // Share directly without closing preview
                                        await Share.share({
                                            title: fileName,
                                            url: saveResult.uri,
                                            dialogTitle: 'Fişi İndir',
                                        });
                                    } else {
                                        // Web programmatic download logic
                                        const response = await fetch(receipt.image_url!);
                                        const blob = await response.blob();
                                        const url = window.URL.createObjectURL(blob);
                                        const a = document.createElement('a');
                                        a.href = url;
                                        a.download = fileName;
                                        document.body.appendChild(a);
                                        a.click();
                                        document.body.removeChild(a);
                                        setTimeout(() => window.URL.revokeObjectURL(url), 1000);
                                    }
                                } catch {
                                    window.open(receipt.image_url!, '_blank');
                                }
                            }}
                            style={{
                                background: 'rgba(255,255,255,0.2)',
                                border: '1px solid rgba(255,255,255,0.3)',
                                color: 'white',
                                fontSize: '1.2rem',
                                width: '44px',
                                height: '44px',
                                borderRadius: '50%',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                backdropFilter: 'blur(8px)'
                            }}
                            title="İndir"
                        >
                            ⬇️
                        </button>
                        <button
                            onClick={(e) => {
                                e.stopPropagation();
                                setViewingImage(false);
                            }}
                            style={{
                                background: 'rgba(255,255,255,0.2)',
                                border: '1px solid rgba(255,255,255,0.3)',
                                color: 'white',
                                fontSize: '2rem',
                                width: '44px',
                                height: '44px',
                                borderRadius: '50%',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                backdropFilter: 'blur(8px)'
                            }}
                        >
                            ×
                        </button>
                    </div>

                    {/* Image Container */}
                    <div style={{
                        flex: 1,
                        width: '100%',
                        height: '100%',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: '80px 20px 40px', // Extra top padding to clear buttons
                        boxSizing: 'border-box'
                    }}>
                        <img
                            src={receipt.image_url}
                            alt="Receipt"
                            style={{
                                maxWidth: '100%',
                                maxHeight: '100%',
                                objectFit: 'contain',
                                cursor: 'default'
                            }}
                            onClick={(e) => e.stopPropagation()}
                        />
                    </div>
                </div>
            )
            }

            <style>{`
                .edit-input {
                    padding: 4px 8px;
                    border: 1px solid var(--border);
                    border-radius: 4px;
                    background: var(--bg-input);
                    color: var(--text);
                    width: 100%;
                    font-size: 0.9rem;
                }
                .title-input {
                    font-size: 1.5rem;
                    font-weight: bold;
                    margin-bottom: 0.5rem;
                }
            `}</style>
        </div >
    );
};

const DynamicConversionDisplay: React.FC<{ receipt: Receipt; userCurrency: string }> = ({ receipt, userCurrency }) => {
    const [converted, setConverted] = useState<{ amount: number; rate: number } | null>(null);
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        const fetchConversion = async () => {
            if (!receipt.currency || receipt.currency === userCurrency) return;

            // Check if stored conversion is valid for current userCurrency
            if (receipt.targetCurrency === userCurrency && receipt.convertedAmount && receipt.exchangeRate) {
                setConverted({ amount: receipt.convertedAmount, rate: receipt.exchangeRate });
                return;
            }

            setLoading(true);
            try {
                let date = new Date().toISOString().split('T')[0];
                if (receipt.tarih) {
                    const d = new Date(receipt.tarih);
                    if (!isNaN(d.getTime())) date = d.toISOString().split('T')[0];
                }

                const result = await convertCurrency(receipt.toplam_tutar, receipt.currency, userCurrency, date);
                if (result) {
                    setConverted({ amount: result.convertedAmount, rate: result.exchangeRate });
                }
            } catch (error) {
                console.error("Dynamic conversion failed", error);
            } finally {
                setLoading(false);
            }
        };

        fetchConversion();
    }, [receipt, userCurrency]);

    if (!converted && !loading) return null;

    const userSymbol = (0).toLocaleString('en', { style: 'currency', currency: userCurrency, minimumFractionDigits: 0, maximumFractionDigits: 0 }).replace(/\d/g, '').trim();

    return (
        <div style={{
            display: 'flex',
            justifyContent: 'flex-end',
            alignItems: 'center',
            gap: '8px',
            marginTop: '4px',
            fontSize: '0.8rem',
            color: 'var(--text-muted)'
        }}>
            {loading ? (
                <span>Converting...</span>
            ) : (
                <>
                    <span>≈ {converted?.amount.toFixed(2)} {userSymbol}</span>
                    <span>•</span>
                    <span>1 {receipt.currency} = {converted?.rate.toFixed(4)} {userSymbol}</span>
                </>
            )}
        </div>
    );
};
