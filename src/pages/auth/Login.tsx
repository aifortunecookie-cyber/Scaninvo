import React, { useState } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { useTranslation } from '../../hooks/useTranslation';
import { LanguageSelector } from '../../components/common/LanguageSelector';
import { Capacitor } from '@capacitor/core';



export const Login: React.FC = () => {
    const { loginWithGoogle, loginWithApple, loginWithEmail, loginAsGuest, currentUser, logout } = useAuth();
    const { t } = useTranslation();
    const navigate = useNavigate();
    const location = useLocation();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [isGuestLoading, setIsGuestLoading] = useState(false);

    const from = location.state?.from?.pathname || '/';

    // Redirect if already logged in
    React.useEffect(() => {
        if (currentUser) {
            navigate(from, { replace: true });
        }
    }, [currentUser, navigate, from]);

    const handleEmailLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!email || !password) {
            setError(t('auth.validation.emailRequired')); // Using a generic required message or specific if available
            return;
        }

        try {
            setError('');
            setIsLoading(true);
            await loginWithEmail(email, password);

            // Check for email verification if needed
            if (currentUser && !currentUser.emailVerified) {
                // Handle unverified email state if necessary
            }
            navigate(from, { replace: true });
        } catch (err: any) {
            console.error(err);
            if (err.code === 'auth/invalid-credential' || err.code === 'auth/user-not-found' || err.code === 'auth/wrong-password') {
                setError(t('authError.wrongPassword'));
            } else if (err.code === 'auth/too-many-requests') {
                setError(t('authError.tooManyRequests'));
            } else {
                setError(t('authError.generic'));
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
            navigate(from, { replace: true });
        } catch (err) {
            setError(t('authError.generic'));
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
            navigate(from, { replace: true });
        } catch (err: any) {
            setError(t('authError.generic'));
            console.error("Guest login error: ", err);
        } finally {
            setIsGuestLoading(false);
        }
    };

    return (
        <div className="auth-container">
            <div style={{ position: 'absolute', top: 'calc(env(safe-area-inset-top) + 0.6rem)', right: '1rem', zIndex: 10 }}>
                <LanguageSelector variant="dropdown" />
            </div>
            <div className="auth-card">
                <div className="auth-header">
                    <span className="auth-logo">🧾</span>
                    <h2 className="auth-title">{t('auth.loginTitle')}</h2>
                    <p className="auth-subtitle">{t('app.subtitle')}</p>
                </div>

                {error && (
                    <div className="notification notification--error" style={{ marginBottom: '1.5rem' }}>
                        <p className="notification-message">{error}</p>
                    </div>
                )}

                <form onSubmit={handleEmailLogin} className="auth-form">
                    <div className="form-group">
                        <label className="form-label">{t('auth.emailLabel')}</label>
                        <input
                            type="email"
                            className="form-input"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder={t('auth.emailPlaceholder')}
                            required
                        />
                    </div>

                    <div className="form-group">
                        <label className="form-label">{t('auth.passwordLabel')}</label>
                        <input
                            type="password"
                            className="form-input"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder={t('auth.passwordPlaceholder')}
                            required
                        />
                    </div>

                    <div style={{ textAlign: 'right', marginBottom: '1rem' }}>
                        <Link to="/forgot-password" style={{ color: 'var(--primary)', fontSize: '0.9rem', textDecoration: 'none' }}>
                            Şifremi Unuttum
                        </Link>
                    </div>

                    <button
                        type="submit"
                        className="btn-auth-submit"
                        disabled={isLoading}
                    >
                        {isLoading ? t('auth.loggingIn') : t('auth.loginButton')}
                    </button>
                </form>

                <div className="auth-divider">
                    <span>{t('auth.divider')}</span>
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
                    {t('auth.googleButton')}
                </button>

                {/* Apple Sign In - Only show on iOS */}
                {Capacitor.getPlatform() === 'ios' && (
                    <button
                        onClick={async () => {
                            try {
                                setIsLoading(true);
                                await loginWithApple();
                                navigate(from, { replace: true });
                            } catch (e: any) {
                                console.error(e);
                                // DEBUG: Show raw error on screen for TestFlight debugging
                                const errorMessage = e?.message || JSON.stringify(e);
                                const errorCode = e?.code || 'unknown';
                                setError(`Hata: ${errorCode} - ${errorMessage}`);
                            } finally {
                                setIsLoading(false);
                            }
                        }}
                        className="social-login-btn apple-btn"
                        disabled={isLoading}
                        style={{ marginTop: '0.75rem', backgroundColor: '#000', color: '#fff' }}
                    >
                        <svg width="20" height="20" viewBox="0 0 384 512" style={{ fill: 'white' }}>
                            <path d="M318.7 268.7c-.2-36.7 16.4-64.4 50-84.8-18.8-26.9-47.2-41.7-84.7-44.6-35.5-2.8-74.3 20.7-88.5 20.7-15 0-49.4-19.7-76.4-19.7C63.3 141.2 4 184.8 4 273.5q0 39.3 14.4 81.2c12.8 36.7 46.9 94.3 83.6 94.3 22 0 46-24.1 66.5-24.1 20.3 0 48.7 22.8 63 24.1 33.7 3.1 64.9-39.6 81.3-64.3 9.4-14.1 27.6-67.4 3.9-96.1zM218.4 97.4c16.3-25.3 19.3-51.4 17.5-67.2-22.6 2.4-53 14.9-67.3 40.8-13.7 24.6-13 51.5-12 55.7 24.2 3.9 44.9-10.2 61.8-29.3z" />
                        </svg>
                        {t('auth.appleButton', { defaultValue: 'Apple ile Giriş Yap' })}
                    </button>
                )}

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
                    {t('auth.noAccount')}
                    <Link to="/register" className="auth-link">{t('auth.registerLink')}</Link>
                </div>
            </div>
        </div>
    );
};
