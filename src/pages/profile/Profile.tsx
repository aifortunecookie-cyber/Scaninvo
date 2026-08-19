import React, { useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { useUserData } from '../../contexts/UserDataContext';
import { useTranslation } from '../../hooks/useTranslation';
import { MembershipTier } from '../../types';

import { linkWithCredential, EmailAuthProvider, updatePassword, reauthenticateWithCredential } from 'firebase/auth';
import { auth } from '../../services/firebase';
import { Browser } from '@capacitor/browser';
import { Capacitor } from '@capacitor/core';

export const Profile: React.FC = () => {
    const { currentUser, logout, sendVerificationEmail, deleteAccount } = useAuth();
    const { userData, updateBudget, updateProfile } = useUserData();
    const { t, language } = useTranslation();
    const [monthlyBudget, setMonthlyBudget] = useState(userData?.monthlyBudget || 0);

    // Delete Account State
    const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
    const [deletePassword, setDeletePassword] = useState('');
    const [isDeleting, setIsDeleting] = useState(false);

    // Display Name State
    const [isEditingName, setIsEditingName] = useState(false);
    const [displayName, setDisplayName] = useState(userData?.profile?.displayName || '');
    const [isSavingName, setIsSavingName] = useState(false);

    // Password State
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [currentPassword, setCurrentPassword] = useState('');
    const [isPasswordLoading, setIsPasswordLoading] = useState(false);

    const hasPasswordProvider = currentUser?.providerData.some(p => p.providerId === 'password');

    const handleExternalLink = async (url: string) => {
        await Browser.open({ url });
    };

    const handleDeleteAccount = async () => {
        setIsDeleting(true);
        try {
            await deleteAccount(deletePassword);
            // Redirect is handled by AuthContext or App.tsx (usually unmounting)
            // But we can force navigation or reload if needed
            window.location.href = '/login';
        } catch (error: any) {
            console.error("Account deletion failed:", error);
            if (error.code === 'auth/wrong-password') {
                alert(t('profile.delete.wrongPassword') || 'Hatalı şifre.');
            } else if (error.message.includes('Password required')) {
                alert('Lütfen şifrenizi girin.');
            } else {
                alert(t('profile.delete.error'));
            }
            setIsDeleting(false);
        }
    };

    const handleLogout = async () => {
        try {
            await logout();
        } catch (error) {
            console.error('Logout failed', error);
        }
    };

    const handleBudgetUpdate = async () => {
        if (monthlyBudget !== userData?.monthlyBudget) {
            console.log('Updating budget to:', monthlyBudget);
            await updateBudget(monthlyBudget);
        }
    };

    const getPlanName = (tier: MembershipTier | undefined) => {
        switch (tier) {
            case 'personal-monthly':
            case 'premium-monthly': // Legacy
                return t('membership.plan.personal-monthly.title');
            case 'personal-yearly':
            case 'premium-yearly': // Legacy
                return t('membership.plan.personal-yearly.title');
            case 'corporate-monthly':
            case 'corporate': // Legacy
                return t('membership.plan.corporate-monthly.title');
            case 'corporate-yearly': return t('membership.plan.corporate-yearly.title');
            default: return t('membership.plan.free.title');
        }
    };

    const getPlanLimit = (tier: MembershipTier | undefined) => {
        switch (tier) {
            case 'personal-monthly':
            case 'personal-yearly':
            case 'premium-monthly': // Legacy
            case 'premium-yearly': // Legacy
                return 1000;
            case 'corporate-monthly':
            case 'corporate-yearly':
            case 'corporate': // Legacy
                return 10000;
            default:
                return 30; // Assuming ~30 days for 1/day limit
        }
    };

    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();

    const dailyUsage = userData?.receipts?.filter(r => r.createdAt >= startOfDay).length || 0;
    const monthlyUsage = userData?.receipts?.filter(r => r.createdAt >= startOfMonth).length || 0;
    const totalReceipts = userData?.receipts?.length || 0;

    const limit = getPlanLimit(userData?.membership?.tier);
    const dailyLimit = userData?.membership?.tier === 'free' ? 1 : Infinity;

    const joinDate = userData?.profile?.createdAt
        ? new Date(userData.profile.createdAt).toLocaleDateString(language === 'tr' ? 'tr-TR' : language === 'de' ? 'de-DE' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
        : '-';

    return (
        <div style={{ maxWidth: 'var(--content-max-width)', margin: '0 auto' }}>
            {/* Header */}
            {/* Header Redesign */}
            <div className="profile-header-card">
                <div className="profile-user-info">
                    <div className="profile-avatar">
                        {userData?.profile?.displayName?.substring(0, 2).toUpperCase() || currentUser?.email?.substring(0, 2).toUpperCase() || '??'}
                    </div>
                    <div className="profile-text">
                        {/* Display Name with Edit */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '5px' }}>
                            {isEditingName ? (
                                <input
                                    type="text"
                                    value={displayName}
                                    onChange={e => setDisplayName(e.target.value)}
                                    placeholder={t('profile.name.placeholder')}
                                    className="edit-input"
                                    style={{ padding: '5px 10px', fontSize: '1.1rem', fontWeight: 'bold' }}
                                    autoFocus
                                />
                            ) : (
                                <h2 style={{ margin: 0 }}>
                                    {userData?.profile?.displayName || t('profile.name.notSet')}
                                </h2>
                            )}

                            {isEditingName ? (
                                <div style={{ display: 'flex', gap: '5px' }}>
                                    <button
                                        onClick={async () => {
                                            if (!displayName.trim()) {
                                                alert(t('profile.name.emptyError'));
                                                return;
                                            }
                                            setIsSavingName(true);
                                            try {
                                                await updateProfile({ displayName: displayName.trim() });
                                                setIsEditingName(false);
                                            } catch (error) {
                                                console.error('Error updating name:', error);
                                                alert(t('profile.name.updateError'));
                                            } finally {
                                                setIsSavingName(false);
                                            }
                                        }}
                                        disabled={isSavingName}
                                        className="btn btn-primary btn-small"
                                        style={{ padding: '4px 10px' }}
                                    >
                                        {isSavingName ? '...' : '✓'}
                                    </button>
                                    <button
                                        onClick={() => {
                                            setDisplayName(userData?.profile?.displayName || '');
                                            setIsEditingName(false);
                                        }}
                                        className="btn btn-ghost btn-small"
                                        style={{ padding: '4px 10px' }}
                                    >
                                        ✕
                                    </button>
                                </div>
                            ) : (
                                <button
                                    onClick={() => setIsEditingName(true)}
                                    className="btn btn-ghost btn-small"
                                    style={{ padding: '4px 8px', fontSize: '0.85rem' }}
                                    title={t('profile.name.editTooltip')}
                                >
                                    ✏️
                                </button>
                            )}
                        </div>

                        <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '0.9rem' }}>{currentUser?.email}</p>

                        {/* Email Verification Status */}
                        {currentUser?.providerData.some(p => p.providerId === 'apple.com') ? (
                            <div style={{ marginTop: '5px' }}>
                                <span style={{
                                    color: 'var(--success)',
                                    fontSize: '0.85rem',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '5px',
                                    backgroundColor: 'rgba(76, 175, 80, 0.1)',
                                    padding: '2px 8px',
                                    borderRadius: '4px'
                                }}>
                                    ✅ Apple ile Doğrulandı
                                </span>
                            </div>
                        ) : currentUser?.providerData.some(p => p.providerId === 'google.com') ? (
                            <div style={{ marginTop: '5px' }}>
                                <span style={{
                                    color: 'var(--success)',
                                    fontSize: '0.85rem',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '5px',
                                    backgroundColor: 'rgba(76, 175, 80, 0.1)',
                                    padding: '2px 8px',
                                    borderRadius: '4px'
                                }}>
                                    ✅ Google ile Doğrulandı
                                </span>
                            </div>
                        ) : !currentUser?.emailVerified && (
                            <div style={{ marginTop: '5px' }}>
                                <span style={{
                                    color: 'var(--warning)',
                                    fontSize: '0.85rem',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '5px',
                                    backgroundColor: 'rgba(255, 193, 7, 0.1)',
                                    padding: '2px 8px',
                                    borderRadius: '4px'
                                }}>
                                    ⚠️ {t('auth.emailNotVerified', 'E-posta doğrulanmadı')}
                                </span>
                                <button
                                    onClick={async () => {
                                        try {
                                            await sendVerificationEmail();
                                            alert(t('auth.verificationSent', 'Doğrulama bağlantısı gönderildi. Lütfen gelen kutunuzu (ve spam klasörünü) kontrol edin.'));
                                        } catch (error: any) {
                                            console.error('Resend verification error:', error);
                                            if (error.code === 'auth/too-many-requests') {
                                                alert(t('auth.error.tooManyRequests', 'Çok fazla istek gönderildi. Lütfen biraz bekleyin.'));
                                            } else {
                                                alert(t('auth.error.generic', 'Hata oluştu.'));
                                            }
                                        }
                                    }}
                                    style={{
                                        background: 'none',
                                        border: 'none',
                                        textDecoration: 'underline',
                                        color: 'var(--primary)',
                                        fontSize: '0.85rem',
                                        marginLeft: '10px',
                                        cursor: 'pointer'
                                    }}
                                >
                                    {t('auth.resendVerification', 'Tekrar Gönder')}
                                </button>
                            </div>
                        )}

                        {userData?.membership?.platform && (
                            <div className="profile-platform" style={{ marginTop: '5px' }}>
                                <span>📱</span> {userData.membership.platform.toUpperCase()}
                            </div>
                        )}
                    </div>
                </div>

                <div className="profile-actions">
                    <div className={`profile-badge ${userData?.membership?.tier === 'free' ? 'free' : 'premium'}`}>
                        {userData?.membership?.tier !== 'free' && <span>💎</span>}
                        {getPlanName(userData?.membership?.tier)}
                    </div>

                    {userData?.membership?.tier === 'free' && (
                        <a
                            href="/membership"
                            className="btn btn-primary btn-small profile-upgrade-btn"
                        >
                            {t('profile.plan.upgrade')} ✨
                        </a>
                    )}
                </div>
            </div>

            <div style={{ display: 'grid', gap: 'var(--space-6)' }}>


                {/* Account Security */}
                <div className="card">
                    <h3 style={{ marginBottom: 'var(--space-4)' }}>{t('profile.security.title')}</h3>

                    {!hasPasswordProvider ? (
                        /* Link Password (Social Auth User) */
                        <div style={{ display: 'grid', gap: 'var(--space-3)' }}>
                            <div className="alert alert-info">
                                Hesabınız sosyal medya ile bağlı. Şifre ile giriş yapabilmek için buradan şifre belirleyebilirsiniz.
                            </div>
                            <input
                                type="password"
                                placeholder={t('profile.security.newPassword')}
                                value={newPassword}
                                onChange={e => setNewPassword(e.target.value)}
                                className="edit-input"
                                style={{ padding: '0.5rem' }}
                            />
                            <input
                                type="password"
                                placeholder={t('profile.security.newPasswordRepeat')}
                                value={confirmPassword}
                                onChange={e => setConfirmPassword(e.target.value)}
                                className="edit-input"
                                style={{ padding: '0.5rem' }}
                            />
                            <button
                                onClick={async () => {
                                    if (newPassword !== confirmPassword) return alert(t('profile.security.passwordMismatch'));
                                    if (newPassword.length < 6) return alert(t('profile.security.passwordTooShort'));

                                    setIsPasswordLoading(true);
                                    try {
                                        const credential = EmailAuthProvider.credential(currentUser!.email!, newPassword);
                                        await linkWithCredential(currentUser!, credential);
                                        alert('Şifre başarıyla oluşturuldu! Artık email ve şifre ile de giriş yapabilirsiniz.');
                                        setNewPassword('');
                                        setConfirmPassword('');
                                    } catch (error: any) {
                                        console.error(error);
                                        alert('Hata: ' + error.message);
                                    } finally {
                                        setIsPasswordLoading(false);
                                    }
                                }}
                                disabled={isPasswordLoading || !newPassword}
                                className="btn btn-primary btn-small"
                            >
                                {isPasswordLoading ? '...' : 'Şifre Belirle'}
                            </button>
                        </div>
                    ) : (
                        /* Change Password (Existing Email User) */
                        <div style={{ display: 'grid', gap: 'var(--space-3)' }}>
                            <input
                                type="password"
                                placeholder="Mevcut Şifre" // Localization key needed ideally
                                value={currentPassword}
                                onChange={e => setCurrentPassword(e.target.value)}
                                className="edit-input"
                                style={{ padding: '0.5rem' }}
                            />
                            <div style={{ borderTop: '1px solid var(--border)', margin: '5px 0' }}></div>
                            <input
                                type="password"
                                placeholder={t('profile.security.newPassword')}
                                value={newPassword}
                                onChange={e => setNewPassword(e.target.value)}
                                className="edit-input"
                                style={{ padding: '0.5rem' }}
                            />
                            <input
                                type="password"
                                placeholder={t('profile.security.newPasswordRepeat')}
                                value={confirmPassword}
                                onChange={e => setConfirmPassword(e.target.value)}
                                className="edit-input"
                                style={{ padding: '0.5rem' }}
                            />
                            <button
                                onClick={async () => {
                                    if (newPassword !== confirmPassword) return alert(t('profile.security.passwordMismatch'));
                                    if (newPassword.length < 6) return alert(t('profile.security.passwordTooShort'));
                                    if (!currentPassword) return alert('Lütfen mevcut şifrenizi giriniz.');

                                    setIsPasswordLoading(true);
                                    try {
                                        // Re-authenticate first
                                        const credential = EmailAuthProvider.credential(currentUser!.email!, currentPassword);
                                        await reauthenticateWithCredential(currentUser!, credential);
                                        // Update
                                        await updatePassword(currentUser!, newPassword);
                                        alert('Şifreniz başarıyla güncellendi.');
                                        setCurrentPassword('');
                                        setNewPassword('');
                                        setConfirmPassword('');
                                    } catch (error: any) {
                                        console.error(error);
                                        alert('Hata: Mevcut şifre yanlış olabilir veya ' + error.message);
                                    } finally {
                                        setIsPasswordLoading(false);
                                    }
                                }}
                                disabled={isPasswordLoading || !newPassword}
                                className="btn btn-primary btn-small"
                            >
                                {isPasswordLoading ? '...' : t('profile.security.save')}
                            </button>
                        </div>
                    )}
                </div>

                {/* Budget Management */}
                <div className="card">
                    <h3 style={{ marginBottom: 'var(--space-4)' }}>{t('profile.budget.title')}</h3>
                    <div style={{
                        background: 'var(--surface)',
                        padding: 'var(--space-4)',
                        borderRadius: 'var(--radius-md)',
                        marginBottom: 'var(--space-4)'
                    }}>
                        <label style={{ marginBottom: 'var(--space-3)', display: 'block' }}>
                            {t('profile.budget.monthlyLabel')}
                        </label>
                        <input
                            type="number"
                            value={monthlyBudget === 0 ? '' : monthlyBudget}
                            onChange={(e) => setMonthlyBudget(Number(e.target.value))}
                            placeholder={t('profile.budget.placeholder')}
                            style={{ marginBottom: 'var(--space-3)' }}
                        />
                        <button
                            onClick={handleBudgetUpdate}
                            className="btn btn-primary"
                            style={{ width: '100%' }}
                        >
                            💾 {t('profile.budget.save')}
                        </button>
                    </div>

                    <div style={{
                        background: 'var(--surface)',
                        padding: 'var(--space-4)',
                        borderRadius: 'var(--radius-md)'
                    }}>
                        <h4 style={{ marginBottom: 'var(--space-3)' }}>{t('profile.budget.status')}</h4>
                        <div style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            marginBottom: 'var(--space-2)',
                            fontWeight: 700
                        }}>
                            <span>₺0,00</span>
                            <span>/</span>
                            <span>₺{monthlyBudget.toFixed(2)}</span>
                        </div>
                        <div style={{
                            color: 'var(--text-muted)',
                            textAlign: 'center'
                        }}>
                            {t('profile.budget.notSet')}
                        </div>
                    </div>
                </div>

                {/* Monthly Budget Targets */}
                <div className="card">
                    <h3 style={{ marginBottom: 'var(--space-4)' }}>{t('profile.accountDetails.title')}</h3>
                    <div style={{ display: 'grid', gap: 'var(--space-3)' }}>
                        <div style={{
                            background: 'var(--surface)',
                            padding: 'var(--space-3)',
                            borderRadius: 'var(--radius-md)'
                        }}>
                            <div style={{ color: 'var(--text-secondary)', marginBottom: 'var(--space-1)' }}>
                                {t('profile.accountDetails.registered')}
                            </div>
                            <div style={{ fontWeight: 600 }}>
                                {joinDate}
                            </div>
                        </div>
                        <div style={{
                            background: 'var(--surface)',
                            padding: 'var(--space-3)',
                            borderRadius: 'var(--radius-md)'
                        }}>
                            <div style={{ color: 'var(--text-secondary)', marginBottom: 'var(--space-1)' }}>
                                {t('profile.accountDetails.country')}
                            </div>
                            <div style={{ fontWeight: 600 }}>
                                Türkiye
                            </div>
                        </div>
                        <div style={{
                            background: 'var(--surface)',
                            padding: 'var(--space-3)',
                            borderRadius: 'var(--radius-md)'
                        }}>
                            <div style={{ color: 'var(--text-secondary)', marginBottom: 'var(--space-1)' }}>
                                {t('profile.accountDetails.currency')}
                            </div>
                            <div style={{ fontWeight: 600 }}>
                                {userData?.settings.currency || 'TRY'}
                            </div>
                        </div>
                    </div>
                </div>

                {/* Membership Info */}
                <div className="card" style={{
                    border: userData?.membership?.tier !== 'free' ? '2px solid var(--primary)' : '1px solid var(--border)'
                }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 'var(--space-4)' }}>
                        <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', marginBottom: 'var(--space-2)' }}>
                                <h3 style={{ margin: 0 }}>{t('profile.usageStats.title')}</h3>
                                {userData?.membership?.tier !== 'free' && (
                                    <span style={{
                                        padding: '0.25rem 0.5rem',
                                        background: 'var(--gradient-primary)',
                                        borderRadius: 'var(--radius-sm)',
                                        color: 'white',
                                        fontWeight: 700
                                    }}>{t('profile.usageStats.pro')}</span>
                                )}
                            </div>
                        </div>
                    </div>

                    <div style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                        gap: 'var(--space-4)',
                        marginBottom: 'var(--space-4)'
                    }}>
                        {/* Daily Usage */}
                        <div style={{
                            background: 'var(--surface)',
                            padding: 'var(--space-4)',
                            borderRadius: 'var(--radius-md)',
                            textAlign: 'center'
                        }}>
                            <div style={{ fontWeight: 800, marginBottom: 'var(--space-2)' }}>
                                {dailyUsage} / {dailyLimit === Infinity ? '∞' : dailyLimit}
                            </div>
                            <div style={{ color: 'var(--text-secondary)' }}>
                                {t('profile.usageStats.dailyUsage')}
                            </div>
                            <div style={{ color: dailyLimit === Infinity ? 'var(--success)' : 'var(--text-muted)', marginTop: '0.25rem' }}>
                                {dailyLimit === Infinity ? t('profile.usageStats.unlimited') : (dailyLimit - dailyUsage <= 0 ? (language === 'tr' ? 'Limit doldu' : 'Limit reached') : (language === 'tr' ? `Kalan: ${dailyLimit - dailyUsage}` : `Remaining: ${dailyLimit - dailyUsage}`))}
                            </div>
                        </div>

                        {/* Monthly Usage */}
                        <div style={{
                            background: 'var(--surface)',
                            padding: 'var(--space-4)',
                            borderRadius: 'var(--radius-md)',
                            textAlign: 'center'
                        }}>
                            <div style={{ fontWeight: 800, marginBottom: 'var(--space-2)' }}>
                                {monthlyUsage} / {limit}
                            </div>
                            <div style={{ color: 'var(--text-secondary)' }}>
                                {t('profile.usageStats.monthlyUsage')}
                            </div>
                            <div style={{ color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                                {t('profile.usageStats.remaining').replace('{count}', '')} {Math.max(0, limit - monthlyUsage)}
                            </div>
                        </div>

                        {/* Total Stored */}
                        <div style={{
                            background: 'var(--surface)',
                            padding: 'var(--space-4)',
                            borderRadius: 'var(--radius-md)',
                            textAlign: 'center'
                        }}>
                            <div style={{ fontWeight: 800, marginBottom: 'var(--space-2)' }}>
                                {userData?.receipts?.length || 0}
                            </div>
                            <div style={{ color: 'var(--text-secondary)' }}>
                                {t('profile.usageStats.totalStored')}
                            </div>
                            <div style={{ color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                                {t('profile.usageStats.safe')}
                            </div>
                        </div>

                        {/* Last Receipt */}
                        <div style={{
                            background: 'var(--surface)',
                            padding: 'var(--space-4)',
                            borderRadius: 'var(--radius-md)',
                            textAlign: 'center'
                        }}>
                            <div style={{ fontWeight: 700, marginBottom: 'var(--space-2)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                {userData?.receipts && userData.receipts.length > 0
                                    ? new Date(userData.receipts[userData.receipts.length - 1].createdAt || Date.now()).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })
                                    : '-'}
                            </div>
                            <div style={{ color: 'var(--text-secondary)' }}>
                                {t('profile.usageStats.lastReceipt')}
                            </div>
                        </div>
                    </div>
                </div>

                {/* AI Analysis Usage */}
                <div className="card" style={{ border: '1px solid var(--primary)', background: 'rgba(var(--primary-rgb), 0.05)' }}>
                    <h3 style={{ marginBottom: 'var(--space-4)', display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <span>✨</span> AI Analiz Kotası
                    </h3>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 'var(--space-4)' }}>
                        <div style={{ background: 'var(--surface)', padding: 'var(--space-4)', borderRadius: 'var(--radius-md)', textAlign: 'center' }}>
                            <div style={{ fontWeight: 800, fontSize: '1.2rem', color: 'var(--primary)' }}>
                                {userData?.membership?.tier?.includes('premium') ? (1 - (userData?.aiUsage?.personalAnalysesUsed || 0)) : 0} / {userData?.membership?.tier?.includes('premium') ? 1 : 0}
                            </div>
                            <div style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>Kalan Genel Analiz Hakkı</div>
                        </div>
                        <div style={{ background: 'var(--surface)', padding: 'var(--space-4)', borderRadius: 'var(--radius-md)', textAlign: 'center' }}>
                            <div style={{ fontWeight: 800, fontSize: '1.2rem', color: '#4CAF50' }}>
                                {userData?.membership?.tier?.includes('corporate')
                                    ? `${Object.keys(userData.aiUsage?.corporateAnalysesUsed || {}).length} / 50`
                                    : '0 / 0'}
                            </div>
                            <div style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>Kullanılan Kurumsal Klasör</div>
                        </div>
                    </div>
                    {userData?.membership?.tier?.includes('corporate') && (
                        <div style={{ marginTop: 'var(--space-4)', textAlign: 'center', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                            Her klasör için aylık 1 derinlemesine analiz hakkınız bulunmaktadır.
                        </div>
                    )}
                    {(userData?.aiUsage?.corporateAnalysesUsed && Object.keys(userData.aiUsage.corporateAnalysesUsed).length > 0) && (
                        <div style={{ marginTop: 'var(--space-4)', paddingTop: 'var(--space-4)', borderTop: '1px dashed var(--border)' }}>
                            <h4 style={{ fontSize: '0.9rem', marginBottom: 'var(--space-2)' }}>Analiz Edilen Klasörler</h4>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
                                {Object.entries(userData.aiUsage.corporateAnalysesUsed).map(([id, count]) => {
                                    const name = userData?.customers?.find(c => c.id === id)?.name || userData?.projects?.find(p => p.id === id)?.name || 'Bilinmeyen';
                                    return (
                                        <span key={id} style={{ padding: '2px 8px', backgroundColor: 'var(--surface)', borderRadius: '12px', fontSize: '0.8rem' }}>
                                            {name}: {count}/1
                                        </span>
                                    );
                                })}
                            </div>
                        </div>
                    )}
                </div>

                {/* Legal Links */}
                <div style={{ display: 'flex', justifyContent: 'center', gap: '2rem', marginTop: '1rem', flexWrap: 'wrap', fontSize: '0.85rem' }}>
                    <a onClick={(e) => { e.preventDefault(); handleExternalLink("https://scaninvo.com/scaninvo-privacy-policy.html"); }} href="#" style={{ color: 'var(--text-secondary)', textDecoration: 'underline' }}>
                        {t('auth.checkbox.terms').replace(/<[^>]*>/g, '').split(' ve ')[1]?.replace(/'nı.*$/, '') || 'Privacy Policy'}
                    </a>
                    <a onClick={(e) => { e.preventDefault(); handleExternalLink("https://scaninvo.com/scaninvo-terms.html"); }} href="#" style={{ color: 'var(--text-secondary)', textDecoration: 'underline' }}>
                        {t('auth.checkbox.terms').replace(/<[^>]*>/g, '').split(' ve ')[0] || 'Terms of Use'}
                    </a>
                    <a onClick={(e) => { e.preventDefault(); handleExternalLink("https://scaninvo.com/scaninvo-data-deletion.html"); }} href="#" style={{ color: 'var(--text-secondary)', textDecoration: 'underline' }}>
                        {t('profile.legal.dataDelete') || 'Data Deletion'}
                    </a>
                    {Capacitor.getPlatform() !== 'android' && (
                        <a onClick={(e) => { e.preventDefault(); handleExternalLink("https://www.apple.com/legal/internet-services/itunes/dev/stdeula/"); }} href="#" style={{ color: 'var(--text-muted)', textDecoration: 'underline' }}>
                            Apple Standard EULA
                        </a>
                    )}
                    {Capacitor.getPlatform() !== 'ios' && (
                        <a onClick={(e) => { e.preventDefault(); handleExternalLink("https://play.google.com/about/play-terms/index.html"); }} href="#" style={{ color: 'var(--text-muted)', textDecoration: 'underline' }}>
                            Google Play Terms of Service
                        </a>
                    )}
                </div>



                {/* Logout */}
                <button
                    onClick={handleLogout}
                    className="btn btn-danger"
                    style={{ width: '100%', padding: 'var(--space-4)', marginBottom: 'var(--space-6)' }}
                >
                    🏃 {t('profile.logout')}
                </button>

                {/* Support & Developer Info */}
                <div className="card" style={{ textAlign: 'center', backgroundColor: 'var(--surface-elevated)' }}>
                    <h3 style={{ marginBottom: 'var(--space-4)' }}>{t('profile.contactSupport')}</h3>
                    <p style={{ color: 'var(--text-secondary)', marginBottom: 'var(--space-4)' }}>
                        Sorularınız veya geri bildirimleriniz için bize ulaşın.
                    </p>
                    <div style={{ display: 'grid', gap: 'var(--space-2)' }}>
                        <a
                            href="mailto:destek@scaninvo.com"
                            className="btn btn-ghost"
                            style={{ width: '100%', border: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
                        >
                            ✉️ destek@scaninvo.com
                        </a>
                        <a
                            href="mailto:support@scaninvo.com"
                            className="btn btn-ghost"
                            style={{ width: '100%', border: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
                        >
                            ✉️ support@scaninvo.com
                        </a>
                        <button
                            onClick={() => handleExternalLink("https://scaninvo.com/scaninvo-support.html")}
                            className="btn btn-ghost"
                            style={{ width: '100%', border: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
                        >
                            🌐 Web Support & Help Center
                        </button>
                    </div>

                    <div style={{ borderTop: '1px solid var(--border)', paddingTop: 'var(--space-4)', marginTop: 'var(--space-2)' }}>
                        <h4 style={{ fontSize: '0.9rem', color: 'var(--text-primary)', marginBottom: 'var(--space-2)' }}>
                            {t('profile.developerInfo')}
                        </h4>
                        <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', margin: 0 }}>
                            Scaninvo - Digital Accounting Assistant<br />
                            v1.0.0 (B2302)
                        </p>
                    </div>
                </div>

                {/* Account Deletion */}
                <div style={{ textAlign: 'center', marginTop: 'var(--space-8)', paddingBottom: 'var(--space-8)' }}>
                    {!showDeleteConfirm ? (
                        <>
                            <button
                                onClick={() => setShowDeleteConfirm(true)}
                                style={{
                                    background: 'none',
                                    border: 'none',
                                    color: 'var(--error)',
                                    textDecoration: 'underline',
                                    fontSize: '0.85rem',
                                    cursor: 'pointer'
                                }}
                            >
                                {t('profile.deleteAccount.cta') || 'Hesabımı Sil'}
                            </button>
                            <div style={{ marginTop: '0.5rem', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                                {t('profile.deleteAccount.description') || 'Hesabınızı ve saklanan tüm fişleri kalıcı olarak silin.'}
                            </div>
                        </>
                    ) : (
                        <div style={{
                            background: 'rgba(255, 0, 0, 0.05)',
                            border: '1px solid var(--error)',
                            borderRadius: 'var(--radius-md)',
                            padding: 'var(--space-6)',
                            maxWidth: '500px',
                            margin: '0 auto',
                            textAlign: 'left'
                        }}>
                            <h4 style={{ color: 'var(--error)', marginTop: 0, marginBottom: '10px' }}>
                                {t('profile.deleteAccount.confirmTitle') || 'Hesabı Sil?'}
                            </h4>
                            <p style={{ fontSize: '0.9rem', marginBottom: '15px' }}>
                                {t('profile.deleteAccount.confirm') || 'Hesabınızı ve tüm verilerinizi kalıcı olarak silmek istediğinizden emin misiniz? Bu işlem geri alınamaz.'}
                            </p>

                            {currentUser?.providerData.some(p => p.providerId === 'password') && (
                                <div style={{ marginBottom: '15px' }}>
                                    <label style={{ display: 'block', fontSize: '0.85rem', marginBottom: '5px', fontWeight: 600 }}>
                                        {t('auth.password') || 'Onay için Şifrenizi Girin'}:
                                    </label>
                                    <input
                                        type="password"
                                        value={deletePassword}
                                        onChange={(e) => setDeletePassword(e.target.value)}
                                        placeholder={t('auth.password.placeholder') || '******'}
                                        style={{
                                            width: '100%',
                                            padding: '8px',
                                            borderRadius: 'var(--radius-sm)',
                                            border: '1px solid var(--border)'
                                        }}
                                    />
                                </div>
                            )}

                            <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
                                <button
                                    onClick={() => {
                                        setShowDeleteConfirm(false);
                                        setDeletePassword('');
                                    }}
                                    className="btn btn-ghost btn-small"
                                    disabled={isDeleting}
                                >
                                    {t('common.cancel') || 'İptal'}
                                </button>
                                <button
                                    onClick={handleDeleteAccount}
                                    className="btn btn-danger btn-small"
                                    disabled={isDeleting || (currentUser?.providerData.some(p => p.providerId === 'password') && !deletePassword)}
                                >
                                    {isDeleting ? 'Siliniyor...' : (t('profile.deleteAccount.confirmAction') || 'Evet, Sil')}
                                </button>
                            </div>
                        </div>
                    )}
                </div>

            </div>
        </div>
    );
};
