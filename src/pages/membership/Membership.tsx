import React, { useEffect, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { useUserData } from '../../contexts/UserDataContext';
import { useTranslation } from '../../hooks/useTranslation';
import { PurchasesService } from '../../services/purchases';
import { Capacitor } from '@capacitor/core';
import { Browser } from '@capacitor/browser';
import { PurchasesPackage } from '@revenuecat/purchases-capacitor';

interface PlanFeature {
    text: string;
    included: boolean;
}

interface Plan {
    id: string;
    translationKey: string;
    priceKey: string;
    interval: string;
    popular?: boolean;
    features: string[]; // Keys for features
    iosIdentifier?: string;
    androidIdentifier?: string;
}

const definedPlans: Plan[] = [
    {
        id: 'free',
        translationKey: 'membership.plan.free',
        priceKey: 'membership.plan.free.price',
        interval: '',
        features: ['feature1', 'feature2', 'feature3']
    },
    {
        id: 'personal-monthly',
        translationKey: 'membership.plan.personal-monthly',
        priceKey: 'membership.plan.personal-monthly.price',
        interval: 'Ay',
        popular: true,
        features: ['feature1', 'feature2', 'feature3', 'feature4'],
        iosIdentifier: 'Person Monthly',
        androidIdentifier: 'Person Monthly'
    },
    {
        id: 'personal-yearly',
        translationKey: 'membership.plan.personal-yearly',
        priceKey: 'membership.plan.personal-yearly.price',
        interval: 'Yıl',
        features: ['feature1', 'feature2', 'feature3', 'feature4'],
        iosIdentifier: 'Person Yearly',
        androidIdentifier: 'Person Yearly'
    },
    {
        id: 'corporate-monthly',
        translationKey: 'membership.plan.corporate-monthly',
        priceKey: 'membership.plan.corporate-monthly.price',
        interval: 'Ay',
        features: ['feature1', 'feature2', 'feature3'],
        iosIdentifier: '$rc_monthly',
        androidIdentifier: '$rc_monthly'
    },
    {
        id: 'corporate-yearly',
        translationKey: 'membership.plan.corporate-yearly',
        priceKey: 'membership.plan.corporate-yearly.price',
        interval: 'Yıl',
        features: ['feature1', 'feature2', 'feature3'],
        iosIdentifier: 'Corporate Yearly',
        androidIdentifier: 'Corporate Yearly'
    }
];

export const Membership: React.FC = () => {
    const { currentUser } = useAuth();
    const { userData, updateMembership } = useUserData();
    const { t } = useTranslation();
    const [offerings, setOfferings] = useState<any>(null);
    const [loading, setLoading] = useState(false);

    // Determine current plan with legacy mapping
    let currentPlanId = userData?.membership?.tier || 'free';
    if (currentPlanId === 'corporate') currentPlanId = 'corporate-monthly';
    if (currentPlanId === 'premium-monthly') currentPlanId = 'personal-monthly';
    if (currentPlanId === 'premium-yearly') currentPlanId = 'personal-yearly';

    const isNative = Capacitor.isNativePlatform();

    useEffect(() => {
        const loadOfferings = async () => {
            if (isNative) {
                // Initialize with user ID if available
                await PurchasesService.getInstance().initialize(currentUser?.uid);
                const data = await PurchasesService.getInstance().getOfferings();
                // console.log('Offerings data received:', data);
                setOfferings(data);
            }
        };
        loadOfferings();
    }, [isNative, currentUser?.uid]);

    const handleSelectPlan = async (plan: Plan) => {
        if (plan.id === 'free') {
            alert(t('membership.messages.freeActivated'));
            return;
        }

        if (isNative) {
            // Native Purchase Flow
            // First try current offering
            let currentOffering = offerings?.current;

            // If current is missing, try to find any offering that contains our package
            if (!currentOffering && offerings?.all) {
                const identifier = Capacitor.getPlatform() === 'ios' ? plan.iosIdentifier : plan.androidIdentifier;
                Object.values(offerings.all).forEach((offering: any) => {
                    const hasPkg = offering.availablePackages.find((p: any) => p.identifier === identifier);
                    if (hasPkg) currentOffering = offering;
                });
            }

            if (!currentOffering) {
                alert(`Store connection failed. (Offerings: ${Object.keys(offerings?.all || {}).join(', ') || 'none'})`);
                return;
            }

            const identifier = Capacitor.getPlatform() === 'ios' ? plan.iosIdentifier : plan.androidIdentifier;

            // Search for package by identifier OR by product.identifier (Product ID)
            const findPkg = (offering: any) =>
                offering?.availablePackages.find((p: any) =>
                    p.identifier === identifier || p.product.identifier === identifier
                );

            let pkg = findPkg(currentOffering);

            if (pkg) {
                setLoading(true);
                const purchaseResult = await PurchasesService.getInstance().purchasePackage(pkg);
                setLoading(false);
                if (purchaseResult.success) {
                    const isCorp = plan.id.includes('corporate');
                    await updateMembership({
                        tier: plan.id as any,
                        status: 'active',
                        platform: (Capacitor.getPlatform() || 'web') as any,
                        lastUpdated: new Date().toISOString(),
                        features: {
                            maxReceiptsPerMonth: isCorp ? 10000 : 1000,
                            dataRetentionDays: 365,
                            allowExport: true,
                            allowMultiUpload: true
                        }
                    });
                    alert(t('membership.messages.paymentSuccess'));
                }
            } else {
                alert('Product not found in store.');
            }
        } else {
            // Web Flow - Redirect instructions or links
            alert(t('membership.description'));
        }
    };

    const handleRestorePurchases = async () => {
        setLoading(true);
        const restoreResult = await PurchasesService.getInstance().restorePurchases();
        setLoading(false);
        if (restoreResult.success) {
            const tier = restoreResult.tier === 'corporate' ? 'corporate-monthly' : 'personal-monthly';
            const isCorp = tier.includes('corporate');
            await updateMembership({
                tier: tier as any,
                status: 'active',
                platform: (Capacitor.getPlatform() || 'web') as any,
                lastUpdated: new Date().toISOString(),
                features: {
                    maxReceiptsPerMonth: isCorp ? 10000 : 1000,
                    dataRetentionDays: 365,
                    allowExport: true,
                    allowMultiUpload: true
                }
            });
            alert(t('membership.messages.paymentSuccess'));
        } else {
            alert('No purchases to restore or restore failed.');
        }
    };

    return (
        <div style={{ maxWidth: 'var(--content-max-width)', margin: '0 auto', paddingBottom: 'var(--space-12)' }}>
            {/* Header */}
            <div style={{
                textAlign: 'center',
                marginBottom: 'var(--space-12)',
                paddingTop: 'var(--space-8)'
            }}>
                <h1 style={{
                    marginBottom: 'var(--space-3)',
                    fontWeight: 800
                }}>
                    {t('membership.title')}
                </h1>
                <p style={{
                    color: 'var(--text-secondary)',
                    maxWidth: '600px',
                    margin: '0 auto'
                }}>
                    {t('membership.description')}
                </p>
            </div>

            {/* Plans Grid */}
            <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
                gap: 'var(--space-6)',
                marginBottom: 'var(--space-12)'
            }}>
                {definedPlans.map((plan) => {
                    const isCurrentPlan = currentPlanId === plan.id;
                    const isPopular = plan.popular;

                    let displayPrice = t(plan.priceKey);

                    if (isNative) {
                        if (!offerings) {
                            displayPrice = '...';
                        } else {
                            const identifier = Capacitor.getPlatform() === 'ios' ? plan.iosIdentifier : plan.androidIdentifier;
                            if (identifier) {
                                // Smarter lookup: check package ID or product ID
                                const findPkg = (offering: any) =>
                                    offering?.availablePackages.find((p: any) =>
                                        p.identifier === identifier || p.product.identifier === identifier
                                    );

                                let pkg = findPkg(offerings.current);

                                // Fallback: search in all offerings
                                if (!pkg) {
                                    Object.values(offerings.all).forEach((offering: any) => {
                                        const found = findPkg(offering);
                                        if (found) pkg = found;
                                    });
                                }

                                if (pkg) {
                                    displayPrice = pkg.product.priceString;
                                }
                            }
                        }
                    }

                    return (
                        <div
                            key={plan.id}
                            className="card"
                            style={{
                                position: 'relative',
                                border: isPopular
                                    ? '2px solid var(--primary)'
                                    : '1px solid var(--border)',
                                background: isCurrentPlan ? 'var(--surface-elevated)' : 'var(--surface)',
                                borderRadius: 'var(--radius-lg)',
                                display: 'flex',
                                flexDirection: 'column',
                                padding: 'var(--space-8)',
                                overflow: 'hidden'
                            }}
                        >
                            {/* Popular Badge */}
                            {isPopular && (
                                <div style={{
                                    position: 'absolute',
                                    top: 0,
                                    right: 0,
                                    background: 'var(--primary)',
                                    color: 'white',
                                    padding: '0.25rem 0.75rem',
                                    borderBottomLeftRadius: 'var(--radius-md)',
                                    fontSize: '0.75rem',
                                    fontWeight: 700
                                }}>
                                    {t('membership.plan.popularBadge')}
                                </div>
                            )}

                            {/* Current Plan Badge */}
                            {isCurrentPlan && (
                                <div style={{
                                    marginBottom: 'var(--space-4)',
                                    display: 'inline-flex',
                                    alignSelf: 'flex-start',
                                    background: 'var(--success)',
                                    color: 'white',
                                    padding: '0.25rem 0.75rem',
                                    borderRadius: 'var(--radius-full)',
                                    fontSize: '0.75rem',
                                    fontWeight: 600
                                }}>
                                    {t('membership.status.active')}
                                </div>
                            )}

                            {/* Plan Header */}
                            <div style={{
                                marginBottom: 'var(--space-6)'
                            }}>
                                <h3 style={{
                                    marginBottom: 'var(--space-2)',
                                    fontSize: '1.25rem',
                                    fontWeight: 800
                                }}>
                                    {t(`${plan.translationKey}.title`)}
                                </h3>
                                <div style={{
                                    fontSize: '1.5rem',
                                    fontWeight: 900,
                                    color: isPopular ? 'var(--primary)' : 'var(--text-primary)',
                                    letterSpacing: '-0.02em',
                                    display: 'flex',
                                    alignItems: 'baseline',
                                    gap: '4px'
                                }}>
                                    <span>{displayPrice}</span>
                                    {plan.interval && displayPrice !== '...' && (
                                        <span style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                                            / {plan.interval === 'Ay' ? t('dashboard.thisMonth').toLowerCase() : t('months.january').includes('Ocak') ? 'Yıl' : 'Year'}
                                        </span>
                                    )}
                                </div>
                            </div>

                            {/* Features */}
                            <div style={{
                                marginBottom: 'var(--space-8)',
                                flex: 1
                            }}>
                                {plan.features.map((featureKey, idx) => (
                                    <div key={idx} style={{
                                        marginBottom: 'var(--space-3)',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 'var(--space-3)',
                                        fontSize: '0.9rem',
                                        color: 'var(--text-primary)',
                                        opacity: 0.9
                                    }}>
                                        <span style={{
                                            color: 'var(--primary)',
                                            fontWeight: 'bold',
                                            marginRight: '8px'
                                        }}>✓</span>
                                        <span>{t(`${plan.translationKey}.${featureKey}`)}</span>
                                    </div>
                                ))}
                            </div>

                            {/* CTA Buttons */}
                            <div style={{ marginTop: 'auto' }}>
                                {plan.id === 'free' ? (
                                    <button
                                        onClick={() => handleSelectPlan(plan)}
                                        disabled={isCurrentPlan || loading}
                                        className="btn"
                                        style={{
                                            width: '100%',
                                            background: isCurrentPlan ? 'transparent' : 'var(--surface-hover)',
                                            border: isCurrentPlan ? '1px solid var(--border)' : 'none',
                                            color: 'var(--text-primary)'
                                        }}
                                    >
                                        {isCurrentPlan ? t('membership.status.active') : t('membership.plan.free.cta')}
                                    </button>
                                ) : (
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', alignItems: 'center' }}>
                                        {isNative ? (
                                            <button
                                                onClick={() => handleSelectPlan(plan)}
                                                disabled={isCurrentPlan || loading}
                                                style={{
                                                    background: 'none',
                                                    border: 'none',
                                                    padding: 0,
                                                    cursor: (isCurrentPlan || loading) ? 'not-allowed' : 'pointer',
                                                    opacity: loading ? 0.6 : 1,
                                                    width: '100%',
                                                    display: 'flex',
                                                    justifyContent: 'center'
                                                }}
                                            >
                                                {loading ? (
                                                    <span className="btn btn-primary" style={{ width: '100%' }}>Processing...</span>
                                                ) : isCurrentPlan ? (
                                                    <span className="btn" style={{
                                                        width: '100%',
                                                        border: '1px solid var(--success)',
                                                        color: 'var(--success)',
                                                        background: 'rgba(var(--success-rgb), 0.1)',
                                                        fontWeight: 600
                                                    }}>
                                                        {t('membership.status.active')}
                                                    </span>
                                                ) : Capacitor.getPlatform() === 'ios' ? (
                                                    <span className="btn" style={{
                                                        width: '100%',
                                                        borderRadius: 'var(--radius-md)',
                                                        padding: 'var(--space-3)',
                                                        fontWeight: 700,
                                                        backgroundColor: 'var(--primary)',
                                                        color: '#ffffff',
                                                        display: 'flex',
                                                        alignItems: 'center',
                                                        justifyContent: 'center',
                                                        gap: '8px'
                                                    }}>
                                                        {t('membership.plan.personal-monthly.iosCta') || 'Abone Ol'}
                                                    </span>
                                                ) : (
                                                    <span className="btn btn-primary" style={{ width: '100%', borderRadius: 'var(--radius-md)', padding: 'var(--space-3)', fontWeight: 700 }}>
                                                        {t(`${plan.translationKey}.androidCta`) || 'Abone Ol'}
                                                    </span>
                                                )}
                                            </button>
                                        ) : (
                                            /* Web View: Show Store Badges directly in the card */
                                            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', width: '100%' }}>
                                                {/* Google Play Button */}
                                                <a
                                                    href="https://play.google.com/store/apps/details?id=com.scaninvo"
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    style={{
                                                        display: 'flex',
                                                        alignItems: 'center',
                                                        justifyContent: 'center',
                                                        gap: '8px',
                                                        background: '#000',
                                                        color: '#fff',
                                                        padding: '8px 12px',
                                                        borderRadius: '8px',
                                                        textDecoration: 'none',
                                                        transition: 'transform 0.2s',
                                                        border: '1px solid rgba(255,255,255,0.2)',
                                                        width: '100%'
                                                    }}
                                                    onMouseOver={(e) => e.currentTarget.style.transform = 'translateY(-2px)'}
                                                    onMouseOut={(e) => e.currentTarget.style.transform = 'translateY(0)'}
                                                >
                                                    <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
                                                        <path d="M3,20.5V3.5C3,2.91 3.34,2.39 3.84,2.15L13.69,12L3.84,21.85C3.34,21.6 3,21.09 3,20.5M16.81,15.12L6.05,21.34L14.54,12.85L16.81,15.12M20.3,12.5L17.38,15.69L15.13,13.44L17.38,11.19L20.3,14.13C20.91,13.6 20.91,12.39 20.3,11.87L20.3,12.5M16.81,8.88L14.54,11.15L6.05,2.66L16.81,8.88Z" />
                                                    </svg>
                                                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', lineHeight: 1 }}>
                                                        <span style={{ fontSize: '9px', opacity: 0.8 }}>GET IT ON</span>
                                                        <span style={{ fontSize: '13px', fontWeight: 600 }}>Google Play</span>
                                                    </div>
                                                </a>

                                                {/* App Store Button */}
                                                <a
                                                    href="https://apps.apple.com/us/app/scaninvo-ai-gider-takibi/id6758314708"
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    style={{
                                                        display: 'flex',
                                                        alignItems: 'center',
                                                        justifyContent: 'center',
                                                        gap: '8px',
                                                        background: 'var(--surface-active)', // Changed to look active or keep same style
                                                        color: '#fff', // Changed text color to white
                                                        padding: '8px 12px',
                                                        borderRadius: '8px',
                                                        border: '1px solid var(--border)',
                                                        textDecoration: 'none',
                                                        cursor: 'pointer',
                                                        width: '100%'
                                                    }}
                                                >
                                                    <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
                                                        <path d="M18.71,19.5C17.88,20.74 17,21.95 15.66,21.97C14.32,22 13.89,21.18 12.37,21.18C10.84,21.18 10.37,21.95 9.1,22C7.79,22.05 6.8,20.68 5.96,19.47C4.25,17 2.94,12.45 4.7,9.39C5.57,7.87 7.13,6.91 8.82,6.88C10.1,6.86 11.32,7.75 12.11,7.75C12.89,7.75 14.37,6.68 15.92,6.84C16.57,6.87 18.39,7.1 19.56,8.82C19.47,8.88 17.39,10.1 17.41,12.63C17.44,15.65 20.06,16.66 20.09,16.69C20.06,16.74 19.67,18.11 18.71,19.5M13,3.5C13.73,2.67 14.94,2.04 15.94,2C16.07,3.17 15.6,4.35 14.9,5.19C14.21,6.04 13.07,6.7 11.95,6.61C11.8,5.37 12.36,4.26 13,3.5Z" />
                                                    </svg>
                                                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', lineHeight: 1 }}>
                                                        <span style={{ fontSize: '9px', opacity: 0.8 }}>Download on the</span>
                                                        <span style={{ fontSize: '13px', fontWeight: 600 }}>App Store</span>
                                                    </div>
                                                </a>
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* Restore Purchases (Native Only) */}
            {
                isNative && (
                    <div style={{ textAlign: 'center', marginBottom: 'var(--space-8)' }}>
                        <button
                            onClick={handleRestorePurchases}
                            style={{
                                background: 'none',
                                border: 'none',
                                color: 'var(--text-secondary)',
                                textDecoration: 'underline',
                                cursor: 'pointer'
                            }}
                        >
                            {t('membership.restore')}
                        </button>
                    </div>
                )
            }

            {/* Legal Links & Subscription Terms - Apple Guideline 3.1.2 Compliant */}
            <div style={{
                textAlign: 'center',
                padding: 'var(--space-6)',
                borderTop: '1px solid var(--border)',
                marginTop: 'var(--space-8)'
            }}>
                {/* Auto-renewal disclosure */}
                <p style={{
                    fontSize: '0.75rem',
                    color: 'var(--text-secondary)',
                    marginBottom: 'var(--space-4)',
                    lineHeight: '1.6'
                }}>
                    {t('membership.disclaimer.management')}
                </p>

                {/* Terms and Privacy acceptance text */}
                <p style={{
                    fontSize: '0.85rem',
                    color: 'var(--text-secondary)',
                    marginBottom: 'var(--space-4)',
                    lineHeight: '1.6'
                }}>
                    {t('membership.termsAndPrivacy')}
                </p>

                {/* Functional links to Terms, Privacy, and EULA */}
                <div style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    justifyContent: 'center',
                    gap: 'var(--space-4) var(--space-8)',
                    fontSize: '0.85rem'
                }}>
                    <a
                        href="#"
                        onClick={(e) => { e.preventDefault(); Browser.open({ url: "https://scaninvo.com/scaninvo-terms.html" }); }}
                        style={{ color: 'var(--primary)', textDecoration: 'none', fontWeight: 600 }}
                    >
                        Terms of Use
                    </a>
                    <a
                        href="#"
                        onClick={(e) => { e.preventDefault(); Browser.open({ url: "https://scaninvo.com/scaninvo-privacy-policy.html" }); }}
                        style={{ color: 'var(--primary)', textDecoration: 'none', fontWeight: 600 }}
                    >
                        Privacy Policy
                    </a>
                    {Capacitor.getPlatform() !== 'android' && (
                        <a
                            href="#"
                            onClick={(e) => { e.preventDefault(); Browser.open({ url: "https://www.apple.com/legal/internet-services/itunes/dev/stdeula/" }); }}
                            style={{ color: 'var(--primary)', textDecoration: 'none', fontWeight: 600 }}
                        >
                            Terms of Use (EULA)
                        </a>
                    )}
                    {Capacitor.getPlatform() !== 'ios' && (
                        <a
                            href="#"
                            onClick={(e) => { e.preventDefault(); Browser.open({ url: "https://play.google.com/about/play-terms/index.html" }); }}
                            style={{ color: 'var(--primary)', textDecoration: 'none', fontWeight: 600 }}
                        >
                            Google Play Terms of Service
                        </a>
                    )}
                </div>
            </div>

            {/* Store Links Removed as per user request */}
        </div >
    );
};
