import React from 'react';
import { useTranslation } from '../../hooks/useTranslation';
import DOMPurify from 'dompurify';

export const DataDeletion: React.FC = () => {
    const { t } = useTranslation();
    return (
        <div style={{ padding: '2rem', maxWidth: '800px', margin: '0 auto', color: 'var(--text-primary)' }}>
            <header style={{ marginBottom: '2rem', textAlign: 'center' }}>
                <div style={{
                    display: 'inline-block',
                    padding: '0.25rem 0.75rem',
                    borderRadius: '999px',
                    background: 'var(--surface-elevated)',
                    color: 'var(--text-secondary)',
                    marginBottom: '1rem',
                    border: '1px solid var(--border)'
                }}>
                    SCANINVO
                </div>
                <h1 style={{ marginBottom: '0.5rem', color: 'var(--danger)' }}>{t('dataDeletion.title')}</h1>
                <p style={{ color: 'var(--text-secondary)' }}>{t('dataDeletion.subtitle')}</p>
            </header>

            <div className="card" style={{ padding: '2rem', background: 'var(--surface)', borderRadius: '16px', border: '1px solid var(--border)' }}>
                <p style={{ marginBottom: '2rem', color: 'var(--text-secondary)' }}>
                    {t('dataDeletion.intro')}
                </p>

                <section style={{ marginBottom: '2rem' }}>
                    <h2 style={{ marginBottom: '1rem' }}>{t('dataDeletion.process.title')}</h2>
                    <p style={{ marginBottom: '1rem', color: 'var(--text-secondary)' }}>{t('dataDeletion.process.intro')}</p>
                    <ul style={{ paddingLeft: '1.5rem', color: 'var(--text-secondary)', lineHeight: '1.6' }}>
                        <li><strong>{t('dataDeletion.process.subject')}</strong> {t('dataDeletion.process.subjectValue')}</li>
                        <li><strong>{t('dataDeletion.process.account')}</strong> {t('dataDeletion.process.accountValue')}</li>
                        <li><strong>{t('dataDeletion.process.confirmation')}</strong> {t('dataDeletion.process.confirmationValue')}</li>
                        <li><strong>{t('dataDeletion.process.optional')}</strong> {t('dataDeletion.process.optionalValue')}</li>
                    </ul>
                </section>

                <section style={{ marginBottom: '2rem' }}>
                    <h2 style={{ marginBottom: '1rem' }}>{t('dataDeletion.nextSteps.title')}</h2>
                    <ul style={{ paddingLeft: '1.5rem', color: 'var(--text-secondary)', lineHeight: '1.6' }}>
                        <li>{t('dataDeletion.nextSteps.step1')}</li>
                        <li>{t('dataDeletion.nextSteps.step2')}</li>
                        <li dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(t('dataDeletion.nextSteps.step3', { days: '<strong>30</strong>' })) }} />
                    </ul>
                </section>

                <section>
                    <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
                        <a href="mailto:support@scaninvo.com" style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.5rem',
                            padding: '0.5rem 1rem',
                            background: 'var(--surface-elevated)',
                            borderRadius: '999px',
                            color: 'var(--text-primary)',
                            textDecoration: 'none',
                            border: '1px solid var(--border)'
                        }}>
                            📧 support@scaninvo.com
                        </a>
                        <a href="mailto:destek@scaninvo.com" style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.5rem',
                            padding: '0.5rem 1rem',
                            background: 'var(--surface-elevated)',
                            borderRadius: '999px',
                            color: 'var(--text-primary)',
                            textDecoration: 'none',
                            border: '1px solid var(--border)'
                        }}>
                            📧 destek@scaninvo.com
                        </a>
                    </div>
                </section>
            </div>

            <footer style={{ marginTop: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>
                <p>{t('dataDeletion.footer')}</p>
                <p>© Scaninvo 2025</p>
            </footer>
        </div>
    );
};
