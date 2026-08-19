import React, { useEffect, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { useTranslation } from '../../hooks/useTranslation';

export const VerificationModal: React.FC = () => {
    const { currentUser, sendVerificationEmail } = useAuth();
    const { t } = useTranslation();
    const [isVisible, setIsVisible] = useState(false);
    const [sending, setSending] = useState(false);

    useEffect(() => {
        // Show modal if user is logged in but not verified, and registered via Email/Password
        const isEmailUser = currentUser?.providerData?.some(p => p.providerId === 'password');

        if (currentUser && !currentUser.emailVerified && isEmailUser && !currentUser.isAnonymous) {
            setIsVisible(true);
        }
    }, [currentUser]);

    const handleResend = async () => {
        setSending(true);
        try {
            await sendVerificationEmail();
            alert(t('auth.verificationSent'));
        } catch (error: any) {
            console.error('Verification resend error:', error);
            if (error.code === 'auth/too-many-requests') {
                alert(t('auth.error.tooManyRequests'));
            } else {
                alert(t('auth.error.generic'));
            }
        } finally {
            setSending(false);
        }
    };

    const handleRefresh = () => {
        window.location.reload();
    };

    if (!isVisible) return null;

    return (
        <div style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.7)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999
        }}>
            <div style={{
                backgroundColor: 'var(--surface)',
                padding: '30px',
                borderRadius: '16px',
                maxWidth: '400px',
                width: '90%',
                textAlign: 'center',
                boxShadow: '0 4px 20px rgba(0,0,0,0.3)',
                border: '1px solid var(--border)'
            }}>
                <div style={{ fontSize: '48px', marginBottom: '16px' }}>✉️</div>

                <h2 style={{
                    margin: '0 0 10px 0',
                    color: 'var(--text-primary)',
                    fontSize: '1.5rem'
                }}>
                    {t('auth.verifyEmail.title')}
                </h2>

                <p style={{
                    color: 'var(--text-secondary)',
                    marginBottom: '24px',
                    lineHeight: '1.5'
                }}>
                    {t('auth.verifyEmail.body')}
                </p>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <button
                        onClick={handleResend}
                        disabled={sending}
                        className="btn btn-primary"
                        style={{ width: '100%' }}
                    >
                        {sending ? t('common.sending') : t('auth.resendVerification')}
                    </button>

                    <button
                        onClick={handleRefresh}
                        className="btn btn-ghost"
                        style={{ width: '100%' }}
                    >
                        {t('auth.verifyEmail.refresh')}
                    </button>

                    {/* Optional: Dismiss button if we want to allow skipping temporarily */}
                    <button
                        onClick={() => setIsVisible(false)}
                        style={{
                            background: 'none',
                            border: 'none',
                            color: 'var(--text-muted)',
                            fontSize: '0.8rem',
                            marginTop: '10px',
                            cursor: 'pointer'
                        }}
                    >
                        {t('common.close')}
                    </button>
                </div>
            </div>
        </div>
    );
};
