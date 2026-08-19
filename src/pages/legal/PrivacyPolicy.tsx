import React from 'react';
import { useTranslation } from '../../hooks/useTranslation';
import DOMPurify from 'dompurify';

export const PrivacyPolicy: React.FC = () => {
    const { t } = useTranslation();

    return (
        <div style={{ padding: '2rem', maxWidth: '800px', margin: '0 auto', color: 'var(--text-primary)' }}>
            <header style={{ marginBottom: '2rem', textAlign: 'center' }}>
                <div style={{
                    display: 'inline-block',
                    padding: '0.25rem 0.75rem',
                    borderRadius: '999px',
                    background: 'var(--surface-elevated)',
                    fontSize: '0.75rem',
                    color: 'var(--text-secondary)',
                    marginBottom: '1rem',
                    border: '1px solid var(--border)'
                }}>
                    SCANINVO
                </div>
                <h1 style={{ marginBottom: '0.5rem', color: 'var(--primary)' }}>{t('privacy.title')}</h1>
                <p style={{ color: 'var(--text-secondary)' }} dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(t('privacy.lastUpdated', { date: '<strong>21 Ekim 2025</strong>' })) }} />
            </header>

            <div className="card" style={{ padding: '2rem', background: 'var(--surface)', borderRadius: '16px', border: '1px solid var(--border)' }}>
                <p style={{ marginBottom: '2rem', color: 'var(--text-secondary)' }} dangerouslySetInnerHTML={{
                    __html: DOMPurify.sanitize(t('privacy.intro').replace('Scaninvo', '<strong style="color: var(--primary)">Scaninvo</strong>'))
                }} />

                <section style={{ marginBottom: '2rem' }}>
                    <h2 style={{ marginBottom: '1rem' }}>{t('privacy.section1.title')}</h2>
                    <ul style={{ paddingLeft: '1.5rem', color: 'var(--text-secondary)', lineHeight: '1.6' }}>
                        <li><strong>{t('privacy.section1.personal')}</strong> {t('privacy.section1.personalDesc')}</li>
                        <li><strong>{t('privacy.section1.device')}</strong> {t('privacy.section1.deviceDesc')}</li>
                        <li><strong>{t('privacy.section1.usage')}</strong> {t('privacy.section1.usageDesc')}</li>
                    </ul>
                </section>

                <section style={{ marginBottom: '2rem' }}>
                    <h2 style={{ marginBottom: '1rem' }}>{t('privacy.section2.title')}</h2>
                    <ul style={{ paddingLeft: '1.5rem', color: 'var(--text-secondary)', lineHeight: '1.6' }}>
                        <li>{t('privacy.section2.item1')}</li>
                        <li dangerouslySetInnerHTML={{
                            __html: DOMPurify.sanitize(t('privacy.section2.item2')
                                .replace('Google Auth', '<code style="background: var(--surface-elevated); padding: 0.2rem 0.4rem; borderRadius: 4px; fontSize: 0.9em">Google Auth</code>')
                                .replace('Apple Auth', '<code style="background: var(--surface-elevated); padding: 0.2rem 0.4rem; borderRadius: 4px; fontSize: 0.9em">Apple Auth</code>'))
                        }} />
                        <li>{t('privacy.section2.item3')}</li>
                        <li dangerouslySetInnerHTML={{
                            __html: DOMPurify.sanitize(t('privacy.section2.item4').replace('Google Analytics', '<code style="background: var(--surface-elevated); padding: 0.2rem 0.4rem; borderRadius: 4px; fontSize: 0.9em">Google Analytics</code>'))
                        }} />
                        <li dangerouslySetInnerHTML={{
                            __html: DOMPurify.sanitize(t('privacy.section2.item5')
                                .replace('Google AdMob', '<code style="background: var(--surface-elevated); padding: 0.2rem 0.4rem; borderRadius: 4px; fontSize: 0.9em">Google AdMob</code>')
                                .replace('Google AdSense', '<code style="background: var(--surface-elevated); padding: 0.2rem 0.4rem; borderRadius: 4px; fontSize: 0.9em">Google AdSense</code>'))
                        }} />
                        <li dangerouslySetInnerHTML={{
                            __html: DOMPurify.sanitize(t('privacy.section2.item6')
                                .replace('Firebase Firestore', '<code style="background: var(--surface-elevated); padding: 0.2rem 0.4rem; borderRadius: 4px; fontSize: 0.9em">Firebase Firestore</code>')
                                .replace('Natro Hosting', '<code style="background: var(--surface-elevated); padding: 0.2rem 0.4rem; borderRadius: 4px; fontSize: 0.9em">Natro Hosting</code>'))
                        }} />
                    </ul>
                </section>

                <section style={{ marginBottom: '2rem' }}>
                    <h2 style={{ marginBottom: '1rem' }}>{t('privacy.section3.title')}</h2>
                    <p style={{ marginBottom: '1rem', color: 'var(--text-secondary)' }}>{t('privacy.section3.intro')}</p>
                    <ul style={{ paddingLeft: '1.5rem', color: 'var(--text-secondary)', lineHeight: '1.6' }}>
                        <li><a href="https://firebase.google.com/support/privacy" target="_blank" rel="noopener noreferrer">Firebase (Google)</a></li>
                        <li><a href="https://policies.google.com/privacy" target="_blank" rel="noopener" style={{ color: 'var(--primary)' }}>Google Analytics</a></li>
                        <li><a href="https://support.google.com/admob/answer/6128543" target="_blank" rel="noopener" style={{ color: 'var(--primary)' }}>Google AdMob</a></li>
                        <li><a href="https://policies.google.com/privacy" target="_blank" rel="noopener" style={{ color: 'var(--primary)' }}>Google AdSense</a></li>
                        <li><a href="https://www.apple.com/legal/privacy/tr/" target="_blank" rel="noopener" style={{ color: 'var(--primary)' }}>Apple Giriş</a></li>
                    </ul>
                </section>

                <section style={{ marginBottom: '2rem' }}>
                    <h2 style={{ marginBottom: '1rem' }}>{t('privacy.section4.title')}</h2>
                    <p style={{ color: 'var(--text-secondary)' }}>{t('privacy.section4.content')}</p>
                </section>

                <section style={{ marginBottom: '2rem' }}>
                    <h2 style={{ marginBottom: '1rem' }}>{t('privacy.section5.title')}</h2>
                    <p style={{ color: 'var(--text-secondary)' }}>{t('privacy.section5.content')}</p>
                </section>

                <section style={{ marginBottom: '2rem' }}>
                    <h2 style={{ marginBottom: '1rem' }}>{t('privacy.section6.title')}</h2>
                    <ul style={{ paddingLeft: '1.5rem', color: 'var(--text-secondary)', lineHeight: '1.6' }}>
                        <li>{t('privacy.section6.item1')}</li>
                        <li>{t('privacy.section6.item2')}</li>
                        <li>{t('privacy.section6.item3')}</li>
                    </ul>
                    <p style={{ marginTop: '1rem', color: 'var(--text-secondary)' }} dangerouslySetInnerHTML={{
                        __html: DOMPurify.sanitize(t('privacy.section6.contact').replace('support@scaninvo.com', '<a href="mailto:support@scaninvo.com" style="color: var(--primary)">support@scaninvo.com</a>'))
                    }} />
                </section>

                <section style={{ marginBottom: '2rem' }}>
                    <h2 style={{ marginBottom: '1rem' }}>{t('privacy.section7.title')}</h2>
                    <p style={{ color: 'var(--text-secondary)' }}>{t('privacy.section7.content')}</p>
                </section>

                <section style={{ marginBottom: '2rem' }}>
                    <h2 style={{ marginBottom: '1rem' }}>{t('privacy.section8.title')}</h2>
                    <p style={{ color: 'var(--text-secondary)' }}>{t('privacy.section8.content')}</p>
                </section>

                <section>
                    <h2 style={{ marginBottom: '1rem' }}>{t('privacy.section9.title')}</h2>
                    <p style={{ color: 'var(--text-secondary)' }} dangerouslySetInnerHTML={{
                        __html: DOMPurify.sanitize(t('privacy.section9.content')
                            .replace('support@scaninvo.com', '<a href="mailto:support@scaninvo.com" style="color: var(--primary)">support@scaninvo.com</a>')
                            .replace(/Veri Silme Talebi sayfam[ıi]z[ıi]|Data Deletion Request page|Seite zur Datenlöschungsanfrage/gi, '<a href="/data-deletion" style="color: var(--primary)">$&</a>'))
                    }} />
                </section>
            </div>

            <footer style={{ marginTop: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>
                <p>{t('privacy.footer')}</p>
                <p>© Scaninvo 2025</p>
            </footer>
        </div>
    );
};
