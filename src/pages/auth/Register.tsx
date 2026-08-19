import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { useTranslation } from '../../hooks/useTranslation';
import DOMPurify from 'dompurify';

export const Register: React.FC = () => {
    const { registerWithEmail, loginWithGoogle, loginAsGuest, currentUser } = useAuth();
    const { t } = useTranslation();
    const navigate = useNavigate();
    const [name, setName] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [isAgreed, setIsAgreed] = useState(false);
    const [error, setError] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [isGuestLoading, setIsGuestLoading] = useState(false);

    // Redirect if already logged in
    React.useEffect(() => {
        if (currentUser) {
            navigate('/', { replace: true });
        }
    }, [currentUser, navigate]);

    const handleRegister = async (e: React.FormEvent) => {
        e.preventDefault();

        if (!name || !email || !password || !confirmPassword) {
            setError('Lütfen tüm alanları doldurunuz.');
            return;
        }

        if (password !== confirmPassword) {
            setError('Şifreler eşleşmiyor.');
            return;
        }

        if (password.length < 6) {
            setError('Şifre en az 6 karakter olmalıdır.');
            return;
        }

        if (!isAgreed) {
            setError(t('auth.validation.termsRequired'));
            return;
        }

        try {
            setError('');
            setIsLoading(true);
            await registerWithEmail(email, password, name);
            alert('Kayıt başarılı! Lütfen email adresinize gönderilen doğrulama bağlantısına tıklayın.');
            navigate('/', { replace: true });
        } catch (err: any) {
            console.error(err);
            if (err.code === 'auth/email-already-in-use') {
                setError('Bu email adresi zaten kullanımda.');
            } else if (err.code === 'auth/invalid-email') {
                setError('Geçersiz email adresi.');
            } else if (err.code === 'auth/weak-password') {
                setError('Şifre çok zayıf.');
            } else {
                setError('Kayıt olurken bir hata oluştu.');
            }
        } finally {
            setIsLoading(false);
        }
    };

    const handleGoogleLogin = async () => {
        try {
            setError('');
            setIsLoading(true);
            await loginWithGoogle();
            navigate('/', { replace: true });
        } catch (err) {
            setError('Google ile giriş yapılırken bir hata oluştu.');
            console.error(err);
        } finally {
            setIsLoading(false);
        }
    };

    const handleGuestLogin = async () => {
        try {
            setError('');
            setIsGuestLoading(true);
            if (loginAsGuest) {
                await loginAsGuest();
            }
            navigate('/', { replace: true });
        } catch (err: any) {
            setError('Misafir girişi başarısız.');
            console.error("Guest login error: ", err);
        } finally {
            setIsGuestLoading(false);
        }
    };

    return (
        <div className="auth-container">
            <div className="auth-card">
                <div className="auth-header">
                    <span className="auth-logo">🧾</span>
                    <h2 className="auth-title">Hesap Oluştur</h2>
                    <p className="auth-subtitle">Dijital Fiş Asistanı'na katılın</p>
                </div>

                {error && (
                    <div className="notification notification--error" style={{ marginBottom: '1.5rem' }}>
                        <p className="notification-message">{error}</p>
                    </div>
                )}

                <form onSubmit={handleRegister} className="auth-form">
                    <div className="form-group">
                        <label className="form-label">Ad Soyad</label>
                        <input
                            type="text"
                            className="form-input"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder="Adınız Soyadınız"
                            required
                        />
                    </div>

                    <div className="form-group">
                        <label className="form-label">Email Adresi</label>
                        <input
                            type="email"
                            className="form-input"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="ornek@email.com"
                            required
                        />
                    </div>

                    <div className="form-group">
                        <label className="form-label">Şifre</label>
                        <input
                            type="password"
                            className="form-input"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="En az 6 karakter"
                            required
                        />
                    </div>

                    <div className="form-group">
                        <label className="form-label">Şifre Tekrar</label>
                        <input
                            type="password"
                            className="form-input"
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                            placeholder="Şifrenizi tekrar girin"
                            required
                        />
                    </div>

                    <div className="form-group" style={{ marginTop: '1rem', display: 'flex', gap: '10px', alignItems: 'flex-start' }}>
                        <input
                            type="checkbox"
                            checked={isAgreed}
                            onChange={(e) => setIsAgreed(e.target.checked)}
                            style={{ marginTop: '4px' }}
                            id="terms-checkbox"
                        />
                        <label htmlFor="terms-checkbox" style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', cursor: 'pointer' }}>
                            <span dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(t('auth.checkbox.terms')) }} />
                            <div style={{ marginTop: '0.5rem', opacity: 0.8 }} dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(t('auth.termsHint')) }} />
                        </label>
                    </div>

                    <button
                        type="submit"
                        className="btn-auth-submit"
                        disabled={isLoading}
                        style={{ marginTop: '1.5rem' }}
                    >
                        {isLoading ? 'Kayıt Yapılıyor...' : 'Kayıt Ol'}
                    </button>
                </form>

                <div className="auth-divider">
                    <span>veya</span>
                </div>

                <button
                    onClick={handleGoogleLogin}
                    className="social-login-btn"
                    disabled={isLoading}
                >
                    <svg width="20" height="20" viewBox="0 0 24 24">
                        <path
                            d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                            fill="#4285F4"
                        />
                        <path
                            d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                            fill="#34A853"
                        />
                        <path
                            d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                            fill="#FBBC05"
                        />
                        <path
                            d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                            fill="#EA4335"
                        />
                    </svg>
                    Google ile Kayıt Ol
                </button>

                <button
                    onClick={handleGuestLogin}
                    className="btn-auth-submit"
                    disabled={isLoading || isGuestLoading}
                    style={{
                        marginTop: '0.75rem',
                        backgroundColor: 'var(--surface-light, rgba(255, 255, 255, 0.05))',
                        color: 'var(--text-primary)',
                        border: '1px solid var(--border)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '8px'
                    }}
                >
                    👤 {isGuestLoading ? t('auth.loggingIn') : t('auth.guestButton', { defaultValue: 'Misafir Olarak Devam Et' })}
                </button>

                <div className="auth-footer">
                    Zaten hesabınız var mı?
                    <Link to="/login" className="auth-link">Giriş Yap</Link>
                </div>
            </div>
        </div>
    );
};
