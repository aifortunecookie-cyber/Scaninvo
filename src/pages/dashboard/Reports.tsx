import React, { useState, useEffect } from 'react';
import { useUserData } from '../../contexts/UserDataContext';
import { analyzeExpenses } from '../../services/ai';
import { useTranslation } from '../../hooks/useTranslation';
import { Analysis } from '../../types';
import { PullToRefresh } from '../../components/layout/PullToRefresh';

export const Reports: React.FC = () => {
    const { userData, addAnalysis, checkAiQuota } = useUserData();
    const { t, language } = useTranslation();
    const [analyzing, setAnalyzing] = useState(false);
    const [selectedAnalysis, setSelectedAnalysis] = useState<Analysis | null>(null);
    const [error, setError] = useState('');

    // Helper to get target name (customer or project)
    const getTargetName = (analysis: Analysis) => {
        if (analysis.type === 'general') return t('reports.generalAnalysis');

        if (analysis.type === 'customer') {
            const customer = userData?.customers?.find(c => c.id === analysis.targetId);
            return customer ? t('reports.target.customer', { name: customer.name }) : t('reports.target.unknownCustomer');
        }

        if (analysis.type === 'project') {
            const project = userData?.projects?.find(p => p.id === analysis.targetId);
            return project ? t('reports.target.project', { name: project.name }) : t('reports.target.unknownProject');
        }

        return t('reports.target.analysis');
    };

    // Filter to include all analyses
    const pastAnalyses = userData?.analyses || [];


    // Set initial selected analysis to the most recent one
    useEffect(() => {
        if (!selectedAnalysis && pastAnalyses.length > 0) {
            setSelectedAnalysis(pastAnalyses[0]);
        }
    }, [pastAnalyses, selectedAnalysis]);

    const handleAnalyze = async () => {
        if (!userData?.receipts || userData.receipts.length === 0) {
            setError(t('reports.error.noReceipts'));
            return;
        }

        const quota = checkAiQuota('general');
        if (!quota.allowed) {
            setError(quota.message || t('reports.error.quota'));
            return;
        }

        setAnalyzing(true);
        setError('');
        try {
            // Get last 20 receipts
            const recentReceipts = [...userData.receipts]
                .sort((a, b) => new Date(b.tarih).getTime() - new Date(a.tarih).getTime())
                .slice(0, 20);

            const analysisResult = await analyzeExpenses(recentReceipts, t('ai.analysisPrompt'));
            const analysisResultData = analysisResult.analysis;

            // Save to archive
            const newAnalysisId = await addAnalysis({
                type: 'general',
                result: analysisResultData,
                receiptIds: recentReceipts.map(r => r.id)
            });

            // We construct the new analysis object to show it immediately
            // (Though the snapshot listener will eventually update userData)
            const newAnalysis: Analysis = {
                id: newAnalysisId,
                type: 'general',
                result: analysisResultData,
                receiptIds: recentReceipts.map(r => r.id),
                timestamp: new Date().toISOString()
            };

            setSelectedAnalysis(newAnalysis);

        } catch (err: any) {
            console.error(err);
            if (err.message && err.message.includes('503')) {
                setError(t('reports.error.busy'));
            } else {
                setError(t('reports.error.generic'));
            }
        } finally {
            setAnalyzing(false);
        }
    };

    const displayResult = selectedAnalysis?.result;

    const handleRefresh = async () => {
        // Force refresh state or window reload
        await new Promise(r => setTimeout(r, 600));
        window.location.reload();
    };

    return (
        <PullToRefresh onRefresh={handleRefresh}>
        <div style={{ padding: '20px', maxWidth: '1200px', margin: '0 auto', minHeight: '80vh' }}>
            <h1 style={{ marginBottom: '1.5rem' }}>{t('reports.title')}</h1>

            <div className="reports-layout" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '20px' }}>

                {/* Left Column: Actions and History */}
                <div className="reports-sidebar">
                    {/* Action Card */}
                    <div className="card" style={{ padding: '20px', backgroundColor: 'var(--surface-elevated)', borderRadius: '12px', marginBottom: '20px' }}>
                        <p style={{ color: 'var(--text-secondary)', marginBottom: '20px', fontSize: '0.9rem' }}>
                            {t('reports.intro')}
                        </p>

                        <button
                            onClick={handleAnalyze}
                            disabled={analyzing}
                            className="btn btn-primary"
                            style={{
                                width: '100%',
                                padding: '12px',
                                fontSize: '0.8rem',
                                display: 'flex',
                                justifyContent: 'center',
                                alignItems: 'center',
                                gap: '8px'
                            }}
                        >
                            {analyzing ? (
                                <div style={{ width: '100%', textAlign: 'center' }}>
                                    <div style={{ marginBottom: '8px', fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
                                        {t('ai.analyzing')}
                                    </div>
                                    <div className="progress-bar-container" style={{
                                        width: '100%',
                                        height: '6px',
                                        backgroundColor: 'var(--surface-hover)',
                                        borderRadius: '3px',
                                        overflow: 'hidden'
                                    }}>
                                        <div className="progress-bar-fill" style={{
                                            width: '100%',
                                            height: '100%',
                                            backgroundColor: 'var(--primary)',
                                            animation: 'progressIndeterminate 2s infinite linear',
                                            transformOrigin: '0% 50%'
                                        }} />
                                    </div>
                                    <style>{`
                                        @keyframes progressIndeterminate {
                                            0% { transform: translateX(-100%) scaleX(0.2); }
                                            50% { transform: translateX(0%) scaleX(0.5); }
                                            100% { transform: translateX(100%) scaleX(0.2); }
                                        }
                                    `}</style>
                                </div>
                            ) : (
                                <>
                                    <span>✨</span> {t('reports.actions.analyze')}
                                </>
                            )}
                        </button>
                        {error && <p style={{ color: 'red', marginTop: '10px', fontSize: '0.8rem' }}>{error}</p>}
                    </div>

                    {/* History List */}
                    <div className="card" style={{ padding: '0', backgroundColor: 'var(--surface-elevated)', borderRadius: '12px', overflow: 'hidden' }}>
                        <div style={{ padding: '15px 20px', borderBottom: '1px solid var(--border)' }}>
                            <h3 style={{ margin: 0, fontSize: '1rem' }}>{t('reports.history.title')}</h3>
                        </div>
                        <div style={{ maxHeight: '400px', overflowY: 'auto' }}>
                            {pastAnalyses.length === 0 ? (
                                <div style={{ padding: '20px', textAlign: 'center', color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
                                    {t('reports.history.empty')}
                                </div>
                            ) : (
                                <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                                    {pastAnalyses.map(analysis => (
                                        <li
                                            key={analysis.id}
                                            onClick={() => setSelectedAnalysis(analysis)}
                                            style={{
                                                padding: '12px 20px',
                                                borderBottom: '1px solid var(--border)',
                                                cursor: 'pointer',
                                                backgroundColor: selectedAnalysis?.id === analysis.id ? 'var(--surface-active)' : 'transparent',
                                                transition: 'background-color 0.2s'
                                            }}
                                        >
                                            <div style={{ fontWeight: 600, fontSize: '0.9rem', marginBottom: '4px' }}>
                                                {getTargetName(analysis)}
                                            </div>
                                            <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                                                {new Date(analysis.timestamp).toLocaleDateString(language === 'tr' ? 'tr-TR' : language === 'de' ? 'de-DE' : 'en-US', { day: 'numeric', month: 'long', year: 'numeric' })}
                                                {' '}•{' '}
                                                {new Date(analysis.timestamp).toLocaleTimeString(language === 'tr' ? 'tr-TR' : language === 'de' ? 'de-DE' : 'en-US', { hour: '2-digit', minute: '2-digit' })}
                                            </div>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </div>
                    </div>
                </div>

                {/* Right Column: Report Details */}
                <div className="reports-content">
                    {displayResult ? (
                        <div className="analysis-results">
                            <div className="card" style={{ padding: '20px', backgroundColor: 'var(--surface-elevated)', borderRadius: '12px', marginBottom: '20px', border: '1px solid var(--primary)' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '15px' }}>
                                    <h2 style={{ fontSize: '1.1rem', color: 'var(--primary)', margin: 0 }}>{t('reports.labels.summary')}: {selectedAnalysis && getTargetName(selectedAnalysis)}</h2>
                                    <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                                        {selectedAnalysis && new Date(selectedAnalysis.timestamp).toLocaleString(language === 'tr' ? 'tr-TR' : language === 'de' ? 'de-DE' : 'en-US')}
                                    </span>
                                </div>
                                <p style={{ lineHeight: '1.5' }}>{typeof displayResult.summary === 'object' ? JSON.stringify(displayResult.summary) : displayResult.summary}</p>
                            </div>

                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '20px', marginBottom: '20px' }}>
                                <div className="card" style={{ padding: '20px', backgroundColor: 'var(--surface-elevated)', borderRadius: '12px' }}>
                                    <h3 style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', marginBottom: '8px' }}>{t('reports.labels.topCategory')}</h3>
                                    <p style={{ fontSize: '1.2rem', fontWeight: 'bold' }}>{typeof displayResult.topCategory === 'object' ? JSON.stringify(displayResult.topCategory) : displayResult.topCategory}</p>
                                </div>
                            </div>

                            <div className="card" style={{ padding: '20px', backgroundColor: 'var(--surface-elevated)', borderRadius: '12px', marginBottom: '20px' }}>
                                <h2 style={{ fontSize: '1.1rem', marginBottom: '15px', color: '#4CAF50' }}>{t('reports.labels.savingsTips')}</h2>
                                <ul style={{ paddingLeft: '20px' }}>
                                    {Array.isArray(displayResult.savingsTips) ? displayResult.savingsTips.map((tip: string, index: number) => (
                                        <li key={index} style={{ marginBottom: '10px', lineHeight: '1.4' }}>{typeof tip === 'object' ? JSON.stringify(tip) : tip}</li>
                                    )) : <li>{typeof displayResult.savingsTips === 'object' ? JSON.stringify(displayResult.savingsTips) : displayResult.savingsTips}</li>}
                                </ul>
                            </div>

                            <div className="card" style={{ padding: '20px', backgroundColor: 'var(--surface-elevated)', borderRadius: '12px' }}>
                                <h2 style={{ fontSize: '1.1rem', marginBottom: '15px' }}>{t('reports.labels.detailedAnalysis')}</h2>
                                <p style={{ whiteSpace: 'pre-wrap', lineHeight: '1.6' }}>{typeof displayResult.analysis === 'object' ? JSON.stringify(displayResult.analysis) : displayResult.analysis}</p>
                            </div>
                        </div>
                    ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', minHeight: '300px', color: 'var(--text-muted)', border: '2px dashed var(--border)', borderRadius: '12px' }}>
                            <div style={{ fontSize: '3rem', marginBottom: '1rem', opacity: 0.5 }}>📊</div>
                            <p>{t('reports.emptyState')}</p>
                        </div>
                    )}
                </div>
            </div>
        </div>
        </PullToRefresh>
    );
};
