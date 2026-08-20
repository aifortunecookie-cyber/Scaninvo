import React, { useState, useEffect } from 'react';
import { doc, updateDoc } from 'firebase/firestore';
import { db } from '../../../services/firebase';

// Types (should be imported from a shared type file ideally)
interface AdminUserRecord {
    id: string;
    profile: any;
    membership: any;
    lastUpdated?: string;
}

interface UserManagementProps {
    users: AdminUserRecord[];
    onRefresh: () => void;
}

type SortField = 'email' | 'tier' | 'status' | 'lastLogin';
type SortOrder = 'asc' | 'desc';

import { collection, getDocs } from 'firebase/firestore';
import { useAuth } from '../../../contexts/AuthContext';
import { isV2Enabled } from '../../../services/v2/client';
import { V2AdminService } from '../../../services/v2/admin';

export const UserManagement: React.FC = () => {
    const { resetPassword } = useAuth();
    const [users, setUsers] = useState<AdminUserRecord[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [editingUser, setEditingUser] = useState<AdminUserRecord | null>(null);
    const [sortField, setSortField] = useState<SortField>('lastLogin');
    const [sortOrder, setSortOrder] = useState<SortOrder>('desc');

    useEffect(() => {
        fetchUsers();
    }, []);

    const fetchUsers = async () => {
        setLoading(true);
        try {
            if(isV2Enabled){const rows=await V2AdminService.users();setUsers(rows.map(u=>({id:u.id,profile:{email:u.email,displayName:u.display_name,lastLoginAt:u.created_at,providerIds:[]},membership:{tier:u.tier,status:u.status},lastUpdated:u.created_at})));return;}
            const querySnapshot = await getDocs(collection(db, 'users'));
            const userList: AdminUserRecord[] = [];
            querySnapshot.forEach((doc) => {
                const data = doc.data();
                userList.push({
                    id: doc.id,
                    profile: data.profile || {},
                    membership: data.membership || { tier: 'free', status: 'unknown' },
                    lastUpdated: new Date().toISOString()
                } as AdminUserRecord);
            });
            setUsers(userList);
        } catch (error) {
            console.error("Error fetching users:", error);
        } finally {
            setLoading(false);
        }
    };

    const handleSort = (field: SortField) => {
        if (sortField === field) {
            setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
        } else {
            setSortField(field);
            setSortOrder('asc');
        }
    };

    const getSortIcon = (field: SortField) => {
        if (sortField !== field) return '↕️';
        return sortOrder === 'asc' ? '↑' : '↓';
    };

    const filteredUsers = users.filter(user => {
        const search = searchTerm.toLowerCase();
        return (
            user.profile.email?.toLowerCase().includes(search) ||
            user.profile.displayName?.toLowerCase().includes(search) ||
            user.id.toLowerCase().includes(search)
        );
    }).sort((a, b) => {
        let valA: any, valB: any;

        switch (sortField) {
            case 'email':
                valA = a.profile.email || '';
                valB = b.profile.email || '';
                break;
            case 'tier':
                valA = a.membership.tier || '';
                valB = b.membership.tier || '';
                break;
            case 'status':
                valA = a.membership.status || '';
                valB = b.membership.status || '';
                break;
            case 'lastLogin':
                valA = a.profile.lastLoginAt ? new Date(a.profile.lastLoginAt).getTime() : 0;
                valB = b.profile.lastLoginAt ? new Date(b.profile.lastLoginAt).getTime() : 0;
                break;
            default:
                return 0;
        }

        if (valA < valB) return sortOrder === 'asc' ? -1 : 1;
        if (valA > valB) return sortOrder === 'asc' ? 1 : -1;
        return 0;
    });

    const handleSaveUser = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!editingUser) return;

        try {
            if(isV2Enabled){await V2AdminService.updateMembership(editingUser.id,editingUser.membership);setEditingUser(null);await fetchUsers();alert('Kullanıcı güncellendi');return;}
            await updateDoc(doc(db, 'users', editingUser.id), {
                membership: editingUser.membership
            });
            setEditingUser(null);
            fetchUsers();
            alert('Kullanıcı güncellendi');
        } catch (error) {
            console.error('Update error:', error);
            alert('Güncelleme hatası');
        }
    };

    return (
        <div>
            <div className="flex-between">
                <h2 className="section-title">Kullanıcı Yönetimi {loading && '(Yükleniyor...)'}</h2>
                <input
                    type="text"
                    placeholder="Ara..."
                    className="admin-input"
                    style={{ width: '300px', marginBottom: 0 }}
                    value={searchTerm}
                    onChange={e => setSearchTerm(e.target.value)}
                />
            </div>

            <div className="data-table-container">
                <table className="data-table">
                    <thead>
                        <tr>
                            <th>Kullanıcı</th>
                            <th onClick={() => handleSort('email')} style={{ cursor: 'pointer' }}>
                                Email {getSortIcon('email')}
                            </th>
                            <th onClick={() => handleSort('tier')} style={{ cursor: 'pointer' }}>
                                Üyelik {getSortIcon('tier')}
                            </th>
                            <th onClick={() => handleSort('status')} style={{ cursor: 'pointer' }}>
                                Durum {getSortIcon('status')}
                            </th>
                            <th onClick={() => handleSort('lastLogin')} style={{ cursor: 'pointer' }}>
                                Son Giriş {getSortIcon('lastLogin')}
                            </th>
                            <th>İşlemler</th>
                        </tr>
                    </thead>
                    <tbody>
                        {filteredUsers.map(user => (
                            <tr key={user.id}>
                                <td>
                                    <div style={{ fontWeight: 500 }}>{user.profile.displayName || '-'}</div>
                                    <div style={{
                                        color: user.id.includes('@') ? 'var(--primary)' : 'var(--admin-text-secondary)',
                                        fontSize: '0.8rem'
                                    }}>
                                        {user.id}
                                        {user.id.includes('@') ? ' (Email)' : ' (Legacy UID)'}
                                    </div>
                                </td>
                                <td>{user.profile.email}</td>
                                <td>
                                    <span className={`badge badge-info`}>
                                        {user.membership.tier}
                                    </span>
                                </td>
                                <td>
                                    <span className={`badge ${user.membership.status === 'active' ? 'badge-success' : 'badge-warning'}`}>
                                        {user.membership.status}
                                    </span>
                                </td>
                                <td>{user.profile.lastLoginAt ? new Date(user.profile.lastLoginAt).toLocaleDateString('tr-TR') : '-'}</td>
                                <td>
                                    <button
                                        className="admin-btn admin-btn-primary"
                                        style={{ padding: '0.25rem 0.5rem' }}
                                        onClick={() => setEditingUser(user)}
                                    >
                                        Düzenle
                                    </button>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            {editingUser && (
                <div className="modal-overlay">
                    <div className="modal-content">
                        <h3>Kullanıcı Düzenle: {editingUser.profile.email}</h3>
                        <form onSubmit={handleSaveUser} style={{ marginTop: '1rem' }}>
                            <div style={{ marginBottom: '1rem' }}>
                                <label style={{ display: 'block', marginBottom: '0.5rem' }}>Paket</label>
                                <select
                                    className="admin-input"
                                    value={editingUser.membership.tier}
                                    onChange={e => setEditingUser({
                                        ...editingUser,
                                        membership: { ...editingUser.membership, tier: e.target.value }
                                    })}
                                >
                                    <option value="free">Free</option>
                                    <option value="personal-monthly">Personal Monthly</option>
                                    <option value="personal-yearly">Personal Yearly</option>
                                    <option value="corporate-monthly">Corporate Monthly</option>
                                    <option value="corporate-yearly">Corporate Yearly</option>
                                    <option value="premium-monthly">Premium Monthly (Legacy)</option>
                                    <option value="premium-yearly">Premium Yearly (Legacy)</option>
                                    <option value="corporate">Corporate (Legacy)</option>
                                </select>
                            </div>
                            <div style={{ marginBottom: '1rem' }}>
                                <label style={{ display: 'block', marginBottom: '0.5rem' }}>Durum</label>
                                <select
                                    className="admin-input"
                                    value={editingUser.membership.status}
                                    onChange={e => setEditingUser({
                                        ...editingUser,
                                        membership: { ...editingUser.membership, status: e.target.value }
                                    })}
                                >
                                    <option value="active">Active</option>
                                    <option value="trial">Trial</option>
                                    <option value="pending">Pending</option>
                                    <option value="canceled">Canceled</option>
                                </select>
                            </div>

                            <div style={{ marginBottom: '1rem', padding: '10px', border: '1px solid var(--border)', borderRadius: '4px' }}>
                                <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 600 }}>Güvenlik İşlemleri</label>
                                <button
                                    type="button"
                                    className="admin-btn badge-warning"
                                    style={{ width: '100%' }}
                                    onClick={async () => {
                                        // Check if user has password provider
                                        const hasPasswordProvider = editingUser.profile.providerIds?.includes('password') || editingUser.profile.provider === 'password';

                                        if (!hasPasswordProvider) {
                                            alert('Bu kullanıcı Apple veya Google ile giriş yapmaktadır. Şifre sıfırlama e-postası gönderilemez.');
                                            return;
                                        }

                                        if (confirm(`${editingUser.profile.email} adresine şifre sıfırlama bağlantısı gönderilsin mi?`)) {
                                            try {
                                                await resetPassword(editingUser.profile.email);
                                                alert('Sıfırlama e-postası gönderildi.');
                                            } catch (e: any) {
                                                alert('Hata: ' + e.message);
                                            }
                                        }
                                    }}
                                >
                                    🔒 Şifre Sıfırlama E-postası Gönder
                                </button>
                                <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '5px' }}>
                                    Not: Kullanıcıya şifresini kendisinin belirlemesi için bir e-posta gönderilir. Sadece e-posta/şifre ile kayıtlı kullanıcılar için geçerlidir.
                                </p>
                            </div>

                            <div style={{ display: 'flex', gap: '1rem', justifyContent: 'flex-end' }}>
                                <button type="button" className="admin-btn" onClick={() => setEditingUser(null)}>İptal</button>
                                <button type="submit" className="admin-btn admin-btn-primary">Kaydet</button>
                            </div>
                        </form>
                    </div>
                </div >
            )}
        </div >
    );
};
