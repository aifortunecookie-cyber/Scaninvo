import React, { useState, useEffect } from 'react';
import { collectionGroup, getDocs, query, orderBy, limit, deleteDoc, doc } from 'firebase/firestore';
import { db } from '../../../services/firebase';
import { isV2Enabled } from '../../../services/v2/client';
import { V2AdminService } from '../../../services/v2/admin';

interface AdminReceipt {
    id: string;
    isletme_adi: string;
    tarih: string;
    toplam_tutar: number;
    kategori: string;
    refPath?: string; // To know which user it belongs to
}

export const ReceiptManagement: React.FC = () => {
    const [receipts, setReceipts] = useState<AdminReceipt[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [indexLink, setIndexLink] = useState<string | null>(null);

    const [sortConfig, setSortConfig] = useState<{ key: keyof AdminReceipt; direction: 'asc' | 'desc' } | null>(null);

    useEffect(() => {
        fetchReceipts();
    }, []);

    const requestSort = (key: keyof AdminReceipt) => {
        let direction: 'asc' | 'desc' = 'asc';
        if (sortConfig && sortConfig.key === key && sortConfig.direction === 'asc') {
            direction = 'desc';
        }
        setSortConfig({ key, direction });
    };

    const sortedReceipts = React.useMemo(() => {
        let sortableItems = [...receipts];
        if (sortConfig !== null) {
            sortableItems.sort((a, b) => {
                const aValue = a[sortConfig.key] ?? '';
                const bValue = b[sortConfig.key] ?? '';

                if (aValue < bValue) {
                    return sortConfig.direction === 'asc' ? -1 : 1;
                }
                if (aValue > bValue) {
                    return sortConfig.direction === 'asc' ? 1 : -1;
                }
                return 0;
            });
        }
        return sortableItems;
    }, [receipts, sortConfig]);

    const fetchReceipts = async () => {
        setLoading(true);
        setError(null);
        setIndexLink(null);
        try {
            if(isV2Enabled){const rows=await V2AdminService.receipts();setReceipts(rows.map(r=>({id:r.id,isletme_adi:r.merchant_name,tarih:r.receipt_date,toplam_tutar:Number(r.total_amount),kategori:r.category,refPath:r.id})));return;}
            // Note: This requires a composite index on 'receipts' collection group for 'tarih' DESC
            const q = query(collectionGroup(db, 'receipts'), orderBy('tarih', 'desc'), limit(50));
            const snapshot = await getDocs(q);

            const data: AdminReceipt[] = [];
            snapshot.forEach(doc => {
                const d = doc.data();
                data.push({
                    id: doc.id,
                    isletme_adi: d.isletme_adi,
                    tarih: d.tarih,
                    toplam_tutar: d.toplam_tutar,
                    kategori: d.kategori,
                    refPath: doc.ref.path
                });
            });
            setReceipts(data);
        } catch (error: any) {
            console.error('Error fetching receipts:', error);
            if (error.message.includes('index')) {
                const link = error.message.match(/https:\/\/console\.firebase\.google\.com[^\s]*/)?.[0];
                setError('Firestore index eksik. Lütfen aşağıdaki linke tıklayarak index oluşturun.');
                setIndexLink(link || null);
            } else {
                setError('Fişler yüklenirken bir hata oluştu.');
            }
            // Fallback if index missing
            try {
                const q = query(collectionGroup(db, 'receipts'), limit(50));
                const snapshot = await getDocs(q);
                const data: AdminReceipt[] = [];
                snapshot.forEach(doc => {
                    const d = doc.data();
                    data.push({
                        id: doc.id,
                        isletme_adi: d.isletme_adi,
                        tarih: d.tarih,
                        toplam_tutar: d.toplam_tutar,
                        kategori: d.kategori,
                        refPath: doc.ref.path
                    });
                });
                setReceipts(data);
            } catch (e) {
                console.error('Fallback failed:', e);
            }
        } finally {
            setLoading(false);
        }
    };

    const handleDelete = async (receipt: AdminReceipt) => {
        if (!confirm('Bu fişi silmek istediğinize emin misiniz?')) return;
        if (!receipt.refPath) return;

        try {
            if(isV2Enabled){await V2AdminService.deleteReceipt(receipt.id);setReceipts(prev=>prev.filter(r=>r.id!==receipt.id));return;}
            await deleteDoc(doc(db, receipt.refPath));
            setReceipts(prev => prev.filter(r => r.id !== receipt.id));
        } catch (error) {
            console.error('Delete error:', error);
            alert('Silme başarısız');
        }
    };

    const getSortIndicator = (key: keyof AdminReceipt) => {
        if (!sortConfig || sortConfig.key !== key) return '↕️';
        return sortConfig.direction === 'asc' ? '↑' : '↓';
    };

    return (
        <div>
            <div className="flex-between">
                <h2 className="section-title">Fiş Yönetimi (Son 50)</h2>
                <button className="admin-btn admin-btn-primary" onClick={fetchReceipts}>Yenile</button>
            </div>

            {error && (
                <div style={{
                    padding: '1rem',
                    background: '#fff3cd',
                    color: '#856404',
                    borderRadius: '0.5rem',
                    marginBottom: '1rem',
                    border: '1px solid #ffeeba'
                }}>
                    <strong>Uyarı:</strong> {error}
                    {indexLink && (
                        <div style={{ marginTop: '0.5rem' }}>
                            <a
                                href={indexLink}
                                target="_blank"
                                rel="noopener noreferrer"
                                style={{ color: '#856404', textDecoration: 'underline', fontWeight: 600 }}
                            >
                                👉 Buraya tıklayarak gerekli Index'i oluşturun
                            </a>
                        </div>
                    )}
                </div>
            )}

            <div className="data-table-container">
                <table className="data-table">
                    <thead>
                        <tr>
                            <th onClick={() => requestSort('isletme_adi')} style={{ cursor: 'pointer' }}>
                                İşletme {getSortIndicator('isletme_adi')}
                            </th>
                            <th onClick={() => requestSort('tarih')} style={{ cursor: 'pointer' }}>
                                Tarih {getSortIndicator('tarih')}
                            </th>
                            <th onClick={() => requestSort('kategori')} style={{ cursor: 'pointer' }}>
                                Kategori {getSortIndicator('kategori')}
                            </th>
                            <th onClick={() => requestSort('toplam_tutar')} style={{ cursor: 'pointer' }}>
                                Tutar {getSortIndicator('toplam_tutar')}
                            </th>
                            <th>İşlemler</th>
                        </tr>
                    </thead>
                    <tbody>
                        {loading ? (
                            <tr><td colSpan={5} style={{ textAlign: 'center' }}>Yükleniyor...</td></tr>
                        ) : sortedReceipts.map(receipt => (
                            <tr key={receipt.id}>
                                <td>{receipt.isletme_adi}</td>
                                <td>{new Date(receipt.tarih).toLocaleDateString('tr-TR')}</td>
                                <td>{receipt.kategori}</td>
                                <td style={{ fontWeight: 600 }}>{receipt.toplam_tutar?.toFixed(2)} ₺</td>
                                <td>
                                    <button
                                        className="admin-btn admin-btn-danger"
                                        style={{ padding: '0.25rem 0.5rem' }}
                                        onClick={() => handleDelete(receipt)}
                                    >
                                        Sil
                                    </button>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
};
