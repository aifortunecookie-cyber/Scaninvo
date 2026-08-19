import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { useTranslation } from '../../hooks/useTranslation';

export const ForgotPassword: React.FC = () => {
    const { resetPassword } = useAuth();
    const { t } = useTranslation();
    const navigate = useNavigate();
    const [email, setEmail] = useState('');
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');
    const [isLoading, setIsLoading] = useState(false);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        try {
            setMessage('');
            setError('');
            setIsLoading(true);
            await resetPassword(email);
            setMessage('Şifre sıfırlama talimatları email adresinize gönderildi.');
        } catch (err: any) {
            console.error(err);
            if (err.code === 'auth/user-not-found') {
                setError('Bu email adresi ile kayıtlı kullanıcı bulunamadı.');
            } else if (err.code === 'auth/invalid-email') {
                setError('Geçersiz email adresi.');
            } else {
                setError('Şifre sıfırlama işlemi başarısız oldu.');
            }
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="auth-container">
            <div className="auth-card">
                <div className="auth-header">
                    <span className="auth-logo">🔐</span>
                    <h2 className="auth-title">Şifre Sıfırlama</h2>
                    <p className="auth-subtitle">Email adresinizi girerek şifrenizi sıfırlayabilirsiniz</p>
                </div>

                {error && (
                    <div className="notification notification--error" style={{ marginBottom: '1.5rem' }}>
                        <p className="notification-message">{error}</p>
                    </div>
                )}

                {message && (
                    <div className="notification notification--success" style={{ marginBottom: '1.5rem' }}>
                        <p className="notification-message">{message}</p>
                    </div>
                )}

                <form onSubmit={handleSubmit} className="auth-form">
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

                    <button
                        type="submit"
                        className="btn-auth-submit"
                        disabled={isLoading}
                    >
                        {isLoading ? 'Gönderiliyor...' : 'Şifre Sıfırla'}
                    </button>
                </form>

                <div className="auth-footer">
                    <Link to="/login" className="auth-link">Giriş Yap</Link>
                </div>
            </div>
        </div>
    );
};
