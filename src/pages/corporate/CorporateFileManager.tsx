import React, { useState, useMemo } from 'react';
import { useUserData } from '../../contexts/UserDataContext';
import { db } from '../../services/firebase';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { useNavigate } from 'react-router-dom';
import { Customer, Project, Receipt } from '../../types';
import { useTranslation } from '../../hooks/useTranslation';
import { ReceiptDetailModal } from '../../components/receipts/ReceiptDetailModal';
import { MultiUploadModal } from '../../components/receipts/MultiUploadModal';
import { analyzeExpenses } from '../../services/ai';
import { CATEGORY_DEFINITIONS } from '../../constants/categories';
import { exportReceiptsToExcel } from '../../utils/export';
import { PullToRefresh } from '../../components/layout/PullToRefresh';
// Recharts import removed

import { FolderMemberService } from '../../services/folderMember';
import { useAuth } from '../../contexts/AuthContext';
import { isV2Enabled } from '../../services/v2/client';
import { V2DataService } from '../../services/v2/data';

export const CorporateFileManager: React.FC = () => {
    const {
        userData,
        loading,
        addCustomer,
        deleteCustomer,
        addProject,
        deleteProject,
        deleteReceipt,
        addAnalysis,
        checkAiQuota,
        updateCustomer,
        updateProject,
        refreshUserData
    } = useUserData();
    const { t, language } = useTranslation();
    const { currentUser } = useAuth();
    const navigate = useNavigate();

    // View State: 'list' (folders) or 'details' (inside a folder)
    const [view, setView] = useState<'list' | 'details'>('list');
    const [activeTab, setActiveTab] = useState<'customers' | 'projects'>('customers');
    const [selectedFolder, setSelectedFolder] = useState<{ id: string, name: string, type: 'customer' | 'project' } | null>(null);

    // Form State
    const [showAddForm, setShowAddForm] = useState(false);
    const [newCustomer, setNewCustomer] = useState({ name: '', taxNumber: '', email: '', phone: '', address: '' });
    const [newProject, setNewProject] = useState({ name: '', customerId: '', description: '', status: 'active' as const });
    const [isSubmitting, setIsSubmitting] = useState(false);

    // Receipt View State
    const [selectedReceipt, setSelectedReceipt] = useState<Receipt | null>(null);

    // Analysis State
    const [analyzing, setAnalyzing] = useState(false);
    const [showAnalysisSuccessModal, setShowAnalysisSuccessModal] = useState(false);
    // const [analysisResult, setAnalysisResult] = useState<any>(null); // Removed inline result state

    const [showMultiUpload, setShowMultiUpload] = useState(false);

    // Member Invite State
    // Member Invite State
    const [showMemberInvite, setShowMemberInvite] = useState(false);
    const [showMemberManagement, setShowMemberManagement] = useState(false);
    const [inviteEmail, setInviteEmail] = useState('');
    const [isInviting, setIsInviting] = useState(false);

    // Filter State
    const [selectedMemberFilter, setSelectedMemberFilter] = useState<string>('all');
    const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string>('all');
    const [showReport, setShowReport] = useState(false);
    const [reportMonth, setReportMonth] = useState<number | 'all'>(new Date().getMonth());
    const [reportYear, setReportYear] = useState<number>(new Date().getFullYear());
    const [externalReceipts, setExternalReceipts] = useState<Receipt[]>([]);

    // Fetch external receipts if viewing an invited folder
    React.useEffect(() => {
        if (!selectedFolder || !userData?.profile?.folderAccess) {
            setExternalReceipts([]);
            return;
        }

        // Check if this folder is an invited one
        const access = userData.profile.folderAccess.find(f => f.folderId === selectedFolder.id);
        if (!access || !access.invitedByEmail) {
            setExternalReceipts([]);
            return;
        }

        if(isV2Enabled){let active=true;void V2DataService.listSharedReceipts(selectedFolder.type,selectedFolder.id).then(r=>{if(active)setExternalReceipts(r)}).catch(console.error);return()=>{active=false};}

        // It is an invited folder, listen to owner's receipts
        const ownerEmail = access.invitedByEmail;
        const q = query(
            collection(db, 'users', ownerEmail, 'receipts'),
            where(selectedFolder.type === 'customer' ? 'customerId' : 'projectId', '==', selectedFolder.id)
        );

        const unsubscribe = onSnapshot(q, (snapshot) => {
            const receipts = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Receipt));
            setExternalReceipts(receipts);
        }, (error) => {
            console.error("Error fetching external receipts:", error);
        });

        return () => unsubscribe();
    }, [selectedFolder, userData?.profile?.folderAccess]);

    const filteredReceipts = useMemo(() => {
        // Base source: if invited folder, use externalReceipts, otherwise use userData.receipts
        const isViewingInvitedFolder = externalReceipts.length > 0;
        const sourceReceipts = isViewingInvitedFolder ? externalReceipts : (userData?.receipts || []);

        if (!selectedFolder) return [];

        return sourceReceipts.filter(r => {
            // Folder filter (already filtered if external, but safe to keep)
            const folderMatch = selectedFolder.type === 'customer'
                ? r.customerId === selectedFolder.id
                : r.projectId === selectedFolder.id;
            if (!folderMatch) return false;

            // ACCESS CONTROL: If viewing an invited folder, only show user's OWN receipts unless they are 'viewer' or 'admin'
            if (isViewingInvitedFolder && currentUser) {
                const folderAccess = userData?.profile?.folderAccess?.find(f => f.folderId === selectedFolder?.id);
                const role = folderAccess?.role || 'uploader';
                if (role === 'uploader' && r.uploadedBy !== currentUser.uid) {
                    return false;
                }
            }

            // Member filter
            // Allow if owner, OR if invited user has viewer/admin role
            if (selectedMemberFilter !== 'all' && r.uploadedBy !== selectedMemberFilter) {
                return false;
            }

            // Category filter
            if (selectedCategoryFilter !== 'all' && r.kategori !== selectedCategoryFilter) {
                return false;
            }

            return true;
        });
    }, [selectedFolder, userData?.receipts, externalReceipts, selectedMemberFilter, selectedCategoryFilter, currentUser, userData?.profile?.folderAccess]);

    // Get unique uploaders for filter dropdown
    const uniqueUploaders = useMemo(() => {
        const sourceReceipts = (externalReceipts.length > 0) ? externalReceipts : (userData?.receipts || []);
        if (!selectedFolder || !sourceReceipts) return [];
        const folderReceipts = sourceReceipts.filter(r =>
            selectedFolder.type === 'customer'
                ? r.customerId === selectedFolder.id
                : r.projectId === selectedFolder.id
        );
        const uploaders = new Map<string, string>();
        folderReceipts.forEach(r => {
            if (r.uploadedBy) {
                uploaders.set(r.uploadedBy, r.uploadedByName || r.uploadedBy);
            }
        });
        return Array.from(uploaders.entries());
    }, [selectedFolder, userData?.receipts, externalReceipts]);

    const reportData = useMemo(() => {
        const sourceReceipts = (externalReceipts.length > 0) ? externalReceipts : (userData?.receipts || []);
        if (!selectedFolder || !sourceReceipts) return { categoryData: [], memberData: [], totalSpend: 0 };

        const folderReceipts = sourceReceipts.filter(r => {
            const folderMatch = selectedFolder.type === 'customer'
                ? r.customerId === selectedFolder.id
                : r.projectId === selectedFolder.id;
            if (!folderMatch) return false;

            const receiptDate = new Date(r.tarih);
            const yearMatch = receiptDate.getFullYear() === reportYear;
            const monthMatch = reportMonth === 'all' || receiptDate.getMonth() === reportMonth;

            return yearMatch && monthMatch;
        });

        const totalSpend = folderReceipts.reduce((sum, r) => sum + r.toplam_tutar, 0);

        // Category distribution
        const categoryMap = new Map<string, number>();
        folderReceipts.forEach(r => {
            const current = categoryMap.get(r.kategori) || 0;
            categoryMap.set(r.kategori, current + r.toplam_tutar);
        });
        const categoryData = Array.from(categoryMap.entries()).map(([name, value]) => ({
            name: CATEGORY_DEFINITIONS.find(c => c.canonical === name)?.key || name,
            value
        })).sort((a, b) => b.value - a.value);

        // Create a map of UIDs to names from the folder members
        const uploaderNameMap = new Map<string, string>();

        // Add current user
        if (currentUser?.uid) {
            uploaderNameMap.set(currentUser.uid, currentUser.displayName || userData?.profile?.displayName || t('common.me', { defaultValue: 'Ben' }));
        }

        // Add members from the folder
        const folderMembers = selectedFolder.type === 'customer'
            ? userData?.customers?.find(c => c.id === selectedFolder.id)?.members
            : userData?.projects?.find(p => p.id === selectedFolder.id)?.members;

        folderMembers?.forEach(m => {
            if (m.uid && m.displayName) {
                uploaderNameMap.set(m.uid, m.displayName);
            }
        });

        // Member distribution
        const distributionMap = new Map<string, number>();
        folderReceipts.forEach(r => {
            let name = r.uploadedByName;

            if (!name && r.uploadedBy) {
                name = uploaderNameMap.get(r.uploadedBy);
            }

            if (!name) {
                name = t('common.unknown', { defaultValue: 'Bilinmeyen' });
            }

            const current = distributionMap.get(name) || 0;
            distributionMap.set(name, current + r.toplam_tutar);
        });
        const memberData = Array.from(distributionMap.entries()).map(([name, value]) => ({ name, value }))
            .sort((a, b) => b.value - a.value);

        return { categoryData, memberData, totalSpend };
    }, [selectedFolder, userData?.receipts, reportMonth, reportYear]);

    const handleFolderClick = (id: string, name: string, type: 'customer' | 'project') => {
        setSelectedFolder({ id, name, type });
        setView('details');
        setShowAnalysisSuccessModal(false);

    };

    const handleBackToList = () => {
        setSelectedFolder(null);
        setView('list');
        setShowAnalysisSuccessModal(false);
    };

    const handleAddCustomer = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!newCustomer.name) return;
        setIsSubmitting(true);
        try {
            await addCustomer(newCustomer);
            setNewCustomer({ name: '', taxNumber: '', email: '', phone: '', address: '' });
            setShowAddForm(false);
        } catch (error) {
            console.error(error);
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleAddProject = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!newProject.name) return;
        setIsSubmitting(true);
        try {
            await addProject(newProject);
            setNewProject({ name: '', customerId: '', description: '', status: 'active' });
            setShowAddForm(false);
        } catch (error) {
            console.error(error);
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleDeleteItem = async (e: React.MouseEvent, id: string, type: 'customer' | 'project') => {
        e.stopPropagation();
        if (window.confirm(t('corporate.actions.deleteConfirm'))) {
            if (type === 'customer') await deleteCustomer(id);
            else await deleteProject(id);
        }
    };

    const handleAnalyzeFolder = async () => {
        if (filteredReceipts.length === 0) {
            alert(t('corporate.analysis.error.noReceipts'));
            return;
        }

        const quota = checkAiQuota(selectedFolder?.type || 'general', selectedFolder?.id);
        if (!quota.allowed) {
            alert(quota.message);
            return;
        }

        setAnalyzing(true);
        try {
            const result = await analyzeExpenses(filteredReceipts, `Lütfen bu ${selectedFolder?.type === 'project' ? 'proje' : 'müşteri'} (${selectedFolder?.name}) için harcamaları analiz et.`, language, {type:selectedFolder?.type||'customer',targetId:selectedFolder?.id});
            // analysisResultData is used if needed, but we rely on fetching later
            const analysisResultData = result.analysis;

            // Save to archive
            await addAnalysis({
                type: selectedFolder?.type === 'project' ? 'project' : 'customer',
                targetId: selectedFolder?.id,
                result: analysisResultData,
                receiptIds: filteredReceipts.map(r => r.id)
            });

            // setAnalysisResultData(analysisResultData); // Removed as state is not defined
            setShowAnalysisSuccessModal(true);

        } catch (error: any) {
            console.error('AI Analysis Error:', error);
            if (error.message && error.message.includes('503')) {
                alert(t('corporate.analysis.error.busy'));
            } else {
                alert(t('corporate.analysis.error.generic', { error: error.message || 'Unknown' }));
            }
        } finally {
            setAnalyzing(false);
        }
    };

    const handleRemoveMember = async (memberUid: string | undefined, memberEmail: string) => {
        if (!selectedFolder || !window.confirm(t('corporate.members.removeConfirm'))) return;

        const folderId = selectedFolder.id;
        const isCustomer = selectedFolder.type === 'customer';

        try {
            if (isV2Enabled) {
                await FolderMemberService.removeMember(memberEmail, folderId, selectedFolder.type);
                await refreshUserData();
                return;
            }
            if (isCustomer) {
                const customer = userData?.customers?.find(c => c.id === folderId);
                if (customer && customer.members) {
                    const updatedMembers = customer.members.filter(m => m.uid !== memberUid);
                    await updateCustomer({ ...customer, members: updatedMembers });
                }
            } else {
                const project = userData?.projects?.find(p => p.id === folderId);
                if (project && project.members) {
                    const updatedMembers = project.members.filter(m => m.uid !== memberUid);
                    await updateProject({ ...project, members: updatedMembers });
                }
            }
        } catch (error) {
            console.error('Error removing member:', error);
            alert(t('error.generic'));
        }
    };

    const handleRoleChange = async (memberEmail: string, newRole: 'uploader' | 'viewer' | 'admin') => {
        if (!selectedFolder || !currentUser?.email) return;
        try {
            await FolderMemberService.updateMemberRole(memberEmail, selectedFolder.id, selectedFolder.type, currentUser.email, newRole);
            if (isV2Enabled) await refreshUserData();
        } catch (error) {
            console.error('Error updating member role:', error);
            alert(t('error.generic'));
        }
    };

    const currencySymbol = userData?.settings.currency === 'TRY' ? '₺' : userData?.settings.currency === 'USD' ? '$' : '€';

    const handleExportExcel = async () => {
        if (filteredReceipts.length === 0) {
            alert('Dışa aktarılacak fiş yok');
            return;
        }
        await exportReceiptsToExcel(filteredReceipts, {
            language: language as any,
            currency: userData?.settings.currency || 'TRY',
            t
        });
    };

    const currentAnalysis = useMemo(() => {
        if (!selectedFolder || !userData?.analyses) return null;
        // Logic kept for history, but not for inline display
        return userData.analyses.find(a => a.targetId === selectedFolder.id);
    }, [selectedFolder, userData?.analyses]);

    // const displayResult = analysisResult || currentAnalysis?.result; // Removed inline display logic


    if (loading) return <div className="p-4">Loading...</div>;

    const handleRefresh = async () => {
        // Force refresh state or window reload
        await new Promise(r => setTimeout(r, 600));
        window.location.reload();
    };

    return (
        <PullToRefresh onRefresh={handleRefresh}>
        <div className="file-manager-container" style={{ padding: '20px', maxWidth: '1200px', margin: '0 auto' }}>
            {/* Header */}
            <div style={{ display: 'flex', alignItems: 'center', marginBottom: '20px' }}>
                {/* Back button - always visible */}
                <button
                    onClick={() => {
                        if (view === 'details') {
                            handleBackToList();
                        } else {
                            navigate(-1); // Go back to previous page
                        }
                    }}
                    style={{
                        marginRight: '15px',
                        background: 'none',
                        border: 'none',
                        cursor: 'pointer',
                        fontSize: '1.2rem',
                        opacity: 0.7,
                        color: 'var(--text-primary)',
                        padding: '8px'
                    }}
                    title={view === 'details' ? t('corporate.actions.backToList') : t('corporate.actions.back')}
                >
                    ←
                </button>
                <div>
                    <h1 style={{ margin: 0 }}>{t('corporate.title')}</h1>
                    <p style={{ margin: '5px 0 0', color: 'var(--text-secondary)' }}>
                        {view === 'list'
                            ? t('corporate.subtitle')
                            : t('corporate.subtitleFolder', { name: selectedFolder?.name })
                        }
                    </p>
                </div>
            </div>

            {view === 'list' && (
                <>
                    {/* Tabs */}
                    <div className="tabs" style={{ display: 'flex', borderBottom: '1px solid var(--border)', marginBottom: '20px' }}>
                        <button
                            onClick={() => setActiveTab('customers')}
                            style={{
                                padding: '10px 20px',
                                background: 'none',
                                border: 'none',
                                borderBottom: activeTab === 'customers' ? '3px solid var(--primary)' : 'none',
                                color: activeTab === 'customers' ? 'var(--primary)' : 'var(--text-secondary)',
                                fontWeight: 'bold',
                                cursor: 'pointer',
                                fontSize: '0.8rem'
                            }}
                        >
                            {t('corporate.tabs.customers')}
                        </button>
                        <button
                            onClick={() => setActiveTab('projects')}
                            style={{
                                padding: '10px 20px',
                                background: 'none',
                                border: 'none',
                                borderBottom: activeTab === 'projects' ? '3px solid var(--primary)' : 'none',
                                color: activeTab === 'projects' ? 'var(--primary)' : 'var(--text-secondary)',
                                fontWeight: 'bold',
                                cursor: 'pointer',
                                fontSize: '0.8rem'
                            }}
                        >
                            {t('corporate.tabs.projects')}
                        </button>
                    </div>

                    {/* Action Bar */}
                    <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '20px' }}>
                        <button
                            className="btn btn-primary"
                            onClick={() => setShowAddForm(!showAddForm)}
                        >
                            {showAddForm ? t('corporate.actions.cancel') : activeTab === 'customers' ? t('corporate.actions.addCustomer') : t('corporate.actions.addProject')}
                        </button>
                    </div>

                    {/* Add Forms */}
                    {showAddForm && (
                        <div className="card" style={{ padding: '20px', marginBottom: '20px', backgroundColor: 'var(--surface-elevated)', borderRadius: '12px' }}>
                            {activeTab === 'customers' ? (
                                <form onSubmit={handleAddCustomer} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '15px' }}>
                                    <input className="form-input" placeholder={t('corporate.placeholders.customerName')} value={newCustomer.name} onChange={e => setNewCustomer({ ...newCustomer, name: e.target.value })} required style={{ padding: '10px', borderRadius: '4px', border: '1px solid var(--border)', background: 'var(--surface)' }} />
                                    <input className="form-input" placeholder={t('corporate.placeholders.taxNumber')} value={newCustomer.taxNumber} onChange={e => setNewCustomer({ ...newCustomer, taxNumber: e.target.value })} style={{ padding: '10px', borderRadius: '4px', border: '1px solid var(--border)', background: 'var(--surface)' }} />
                                    <input className="form-input" placeholder={t('corporate.placeholders.email')} value={newCustomer.email} onChange={e => setNewCustomer({ ...newCustomer, email: e.target.value })} style={{ padding: '10px', borderRadius: '4px', border: '1px solid var(--border)', background: 'var(--surface)' }} />
                                    <input className="form-input" placeholder={t('corporate.placeholders.phone')} value={newCustomer.phone} onChange={e => setNewCustomer({ ...newCustomer, phone: e.target.value })} style={{ padding: '10px', borderRadius: '4px', border: '1px solid var(--border)', background: 'var(--surface)' }} />
                                    <input className="form-input" placeholder={t('corporate.placeholders.address')} value={newCustomer.address} onChange={e => setNewCustomer({ ...newCustomer, address: e.target.value })} style={{ gridColumn: '1 / -1', padding: '10px', borderRadius: '4px', border: '1px solid var(--border)', background: 'var(--surface)' }} />
                                    <button type="submit" disabled={isSubmitting} className="btn btn-primary" style={{ gridColumn: '1 / -1' }}>{isSubmitting ? t('corporate.actions.saving') : t('corporate.actions.save')}</button>
                                </form>
                            ) : (
                                <form onSubmit={handleAddProject} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '15px' }}>
                                    <input className="form-input" placeholder={t('corporate.placeholders.projectName')} value={newProject.name} onChange={e => setNewProject({ ...newProject, name: e.target.value })} required style={{ padding: '10px', borderRadius: '4px', border: '1px solid var(--border)', background: 'var(--surface)' }} />
                                    <select className="form-input" value={newProject.customerId} onChange={e => setNewProject({ ...newProject, customerId: e.target.value })} style={{ padding: '10px', borderRadius: '4px', border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)' }}>
                                        <option value="">{t('corporate.placeholders.selectCustomer')}</option>
                                        {userData?.customers?.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                                    </select>
                                    <input className="form-input" placeholder={t('corporate.placeholders.description')} value={newProject.description} onChange={e => setNewProject({ ...newProject, description: e.target.value })} style={{ gridColumn: '1 / -1', padding: '10px', borderRadius: '4px', border: '1px solid var(--border)', background: 'var(--surface)' }} />
                                    <button type="submit" disabled={isSubmitting} className="btn btn-primary" style={{ gridColumn: '1 / -1' }}>{isSubmitting ? t('corporate.actions.saving') : t('corporate.actions.save')}</button>
                                </form>
                            )}
                        </div>
                    )}

                    {/* Folders Grid */}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '20px' }}>
                        {activeTab === 'customers' ? (
                            userData?.customers?.length === 0 ? <p style={{ gridColumn: '1/-1', textAlign: 'center', color: 'var(--text-secondary)' }}>{t('corporate.empty.customers')}</p> :
                                userData?.customers?.map(c => (
                                    <div key={c.id} className="folder-card" onClick={() => handleFolderClick(c.id, c.name, 'customer')} style={{
                                        padding: '20px', backgroundColor: 'var(--surface-elevated)', borderRadius: '12px', border: '1px solid var(--border)', cursor: 'pointer',
                                        display: 'flex', flexDirection: 'column', alignItems: 'center', position: 'relative'
                                    }}>
                                        <div style={{ fontSize: '3rem', marginBottom: '10px' }}>📁</div>
                                        <div style={{ fontWeight: 'bold', textAlign: 'center' }}>{c.name}</div>
                                        <div style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>{t('corporate.details.fileCount', { count: userData.receipts?.filter(r => r.customerId === c.id).length || 0 })}</div>
                                        {/* Show member count badge */}
                                        {(c.members?.length || 0) > 0 && (
                                            <div style={{ position: 'absolute', top: '10px', left: '10px', background: 'var(--primary)', color: 'white', borderRadius: '50%', width: '24px', height: '24px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.75rem' }}>
                                                {c.members?.length}
                                            </div>
                                        )}
                                        <button onClick={(e) => handleDeleteItem(e, c.id, 'customer')} style={{ position: 'absolute', top: '10px', right: '10px', color: 'red', background: 'none', border: 'none', cursor: 'pointer' }}>🗑</button>
                                    </div>
                                ))
                        ) : (
                            userData?.projects?.length === 0 ? <p style={{ gridColumn: '1/-1', textAlign: 'center', color: 'var(--text-secondary)' }}>{t('corporate.empty.projects')}</p> :
                                userData?.projects?.map(p => (
                                    <div key={p.id} className="folder-card" onClick={() => handleFolderClick(p.id, p.name, 'project')} style={{
                                        padding: '20px', backgroundColor: 'var(--surface-elevated)', borderRadius: '12px', border: '1px solid var(--border)', cursor: 'pointer',
                                        display: 'flex', flexDirection: 'column', alignItems: 'center', position: 'relative'
                                    }}>
                                        <div style={{ fontSize: '3rem', marginBottom: '10px' }}>📂</div>
                                        <div style={{ fontWeight: 'bold', textAlign: 'center' }}>{p.name}</div>
                                        <div style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>{t('corporate.details.fileCount', { count: userData.receipts?.filter(r => r.projectId === p.id).length || 0 })}</div>
                                        {/* Show member count badge */}
                                        {(p.members?.length || 0) > 0 && (
                                            <div style={{ position: 'absolute', top: '10px', left: '10px', background: 'var(--primary)', color: 'white', borderRadius: '50%', width: '24px', height: '24px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.75rem' }}>
                                                {p.members?.length}
                                            </div>
                                        )}
                                        <button onClick={(e) => handleDeleteItem(e, p.id, 'project')} style={{ position: 'absolute', top: '10px', right: '10px', color: 'red', background: 'none', border: 'none', cursor: 'pointer' }}>🗑</button>
                                    </div>
                                ))
                        )}
                    </div>

                    {/* Invited Folders Section - Show for users who have been invited to folders */}
                    {(userData?.profile?.folderAccess?.length || 0) > 0 && (
                        <>
                            <h3 style={{ marginTop: '30px', marginBottom: '15px', color: 'var(--text-secondary)' }}>
                                📨 Davetli Olduğum Klasörler
                            </h3>
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '20px' }}>
                                {userData?.profile?.folderAccess?.map(folder => (
                                    <div
                                        key={`invited_${folder.folderId}`}
                                        className="folder-card"
                                        onClick={() => handleFolderClick(folder.folderId, folder.folderName, folder.folderType)}
                                        style={{
                                            padding: '20px',
                                            backgroundColor: 'var(--surface-elevated)',
                                            borderRadius: '12px',
                                            border: '2px dashed var(--primary)',
                                            cursor: 'pointer',
                                            display: 'flex',
                                            flexDirection: 'column',
                                            alignItems: 'center'
                                        }}
                                    >
                                        <div style={{ fontSize: '3rem', marginBottom: '10px' }}>
                                            {folder.folderType === 'customer' ? '🏢' : '📂'}
                                        </div>
                                        <div style={{ fontWeight: 'bold', textAlign: 'center' }}>{folder.folderName}</div>
                                        <div style={{ fontSize: '0.8rem', color: 'var(--primary)', marginTop: '5px' }}>
                                            Davet Eden: {folder.invitedByEmail}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </>
                    )}
                </>
            )}

            {view === 'details' && selectedFolder && (
                <div className="folder-details">
                    <div style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        backgroundColor: 'var(--surface-elevated)',
                        padding: '15px',
                        borderRadius: '8px',
                        marginBottom: '20px',
                        flexWrap: 'wrap',
                        gap: '15px'
                    }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                            <button onClick={handleBackToList} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '0.6rem', color: 'var(--text-primary)', padding: '5px' }}>⬆ {t('corporate.details.back')}</button>
                            <div style={{ borderLeft: '1px solid var(--border)', height: '20px' }}></div>
                            <span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>{t('corporate.details.fileCount', { count: filteredReceipts.length })}</span>
                            <span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>{t('corporate.details.total', { amount: filteredReceipts.reduce((sum, r) => sum + r.toplam_tutar, 0).toFixed(2) + ' ' + currencySymbol })}</span>
                        </div>
                        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                            <button
                                onClick={() => setShowMemberManagement(true)}
                                className="btn btn-secondary"
                                style={{ padding: '8px 16px', fontSize: '0.9rem' }}
                            >
                                {t('corporate.details.manageMembers')}
                            </button>
                            <button
                                onClick={handleExportExcel}
                                className="btn btn-secondary"
                                style={{ padding: '8px 16px', fontSize: '0.9rem' }}
                            >
                                {t('corporate.details.export')}
                            </button>
                            <button
                                onClick={() => setShowMultiUpload(true)}
                                className="btn btn-primary"
                                style={{ padding: '8px 16px', fontSize: '0.9rem' }}
                            >
                                {t('corporate.details.addReceipt')}
                            </button>
                            <button onClick={handleAnalyzeFolder} disabled={analyzing} className="btn btn-secondary" style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 16px', fontSize: '0.9rem' }}>
                                {analyzing ? <span className="spinner-small"></span> : '✨'}
                                {t('corporate.details.analyze')}
                            </button>
                            <button
                                onClick={() => setShowReport(!showReport)}
                                className={`btn ${showReport ? 'btn-primary' : 'btn-secondary'}`}
                                style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 16px', fontSize: '0.9rem' }}
                            >
                                {t('corporate.details.report')}
                            </button>
                        </div>
                    </div>

                    {showReport && (
                        <div className="card" style={{ padding: '20px', marginBottom: '20px', backgroundColor: 'var(--surface-elevated)' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '15px' }}>
                                <h3 style={{ margin: 0, fontSize: '1rem' }}>{t('corporate.report.title', { name: selectedFolder.name })}</h3>
                                <div style={{ display: 'flex', gap: '10px' }}>
                                    <select
                                        value={reportMonth}
                                        onChange={e => setReportMonth(e.target.value === 'all' ? 'all' : Number(e.target.value))}
                                        className="form-select"
                                        style={{ fontSize: '0.85rem', padding: '0.4rem' }}
                                    >
                                        <option value="all">{t('corporate.report.allMonths')}</option>
                                        {Array.from({ length: 12 }, (_, i) => (
                                            <option key={i} value={i}>
                                                {t(`months.${['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'][i]}`)}
                                            </option>
                                        ))}
                                    </select>
                                    <select
                                        value={reportYear}
                                        onChange={e => setReportYear(Number(e.target.value))}
                                        className="form-select"
                                        style={{ fontSize: '0.85rem', padding: '0.4rem' }}
                                    >
                                        {Array.from({ length: 5 }, (_, i) => new Date().getFullYear() - i).map(y => (
                                            <option key={y} value={y}>{y}</option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '15px', marginBottom: '20px' }}>
                                <div className="card" style={{ padding: '15px', background: 'var(--surface)', textAlign: 'center' }}>
                                    <div style={{ color: 'var(--text-secondary)', fontSize: '0.8rem', marginBottom: '5px' }}>{t('corporate.report.totalSpend')}</div>
                                    <div style={{ fontSize: '1rem', fontWeight: 'bold', color: 'var(--primary)' }}>
                                        {reportData.totalSpend.toFixed(2)} {currencySymbol}
                                    </div>
                                </div>
                                <div className="card" style={{ padding: '15px', background: 'var(--surface)', textAlign: 'center' }}>
                                    <div style={{ color: 'var(--text-secondary)', fontSize: '0.8rem', marginBottom: '5px' }}>{t('corporate.report.receiptCount')}</div>
                                    <div style={{ fontSize: '1rem', fontWeight: 'bold' }}>
                                        {filteredReceipts.length}
                                    </div>
                                </div>
                            </div>

                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '20px' }}>
                                {/* Category List */}
                                <div>
                                    <h4 style={{ fontSize: '0.9rem', marginBottom: '10px', borderBottom: '1px solid var(--border)', paddingBottom: '5px' }}>{t('corporate.report.categoryDistribution')}</h4>
                                    <div style={{ maxHeight: '300px', overflowY: 'auto' }}>
                                        {reportData.categoryData.length === 0 ? (
                                            <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Veri yok</p>
                                        ) : (
                                            reportData.categoryData.map((item, i) => (
                                                <div key={i} style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px', padding: '4px 0', borderBottom: '1px solid var(--border-light)', fontSize: '0.8rem' }}>
                                                    <span>{t(`categories.${item.name}`, { defaultValue: item.name })}</span>
                                                    <span style={{ fontWeight: 'bold' }}>{item.value.toFixed(2)} {currencySymbol}</span>
                                                </div>
                                            ))
                                        )}
                                    </div>
                                </div>

                                {/* Member List */}
                                <div>
                                    <h4 style={{ fontSize: '0.9rem', marginBottom: '10px', borderBottom: '1px solid var(--border)', paddingBottom: '5px' }}>{t('corporate.report.memberDistribution')}</h4>
                                    <div style={{ maxHeight: '300px', overflowY: 'auto' }}>
                                        {reportData.memberData.length === 0 ? (
                                            <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Veri yok</p>
                                        ) : (
                                            reportData.memberData.map((item, i) => (
                                                <div key={i} style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px', padding: '4px 0', borderBottom: '1px solid var(--border-light)', fontSize: '0.8rem' }}>
                                                    <span>{item.name}</span>
                                                    <span style={{ fontWeight: 'bold' }}>{item.value.toFixed(2)} {currencySymbol}</span>
                                                </div>
                                            ))
                                        )}
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}


                    {/* Inline Analysis Result Removed */}


                    {/* Filter Row */}
                    <div style={{
                        display: 'flex',
                        gap: '12px',
                        marginBottom: '20px',
                        flexWrap: 'wrap',
                        alignItems: 'center'
                    }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <span style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>{t('corporate.filter.member')}</span>
                            <select
                                className="form-select"
                                value={selectedMemberFilter}
                                onChange={e => setSelectedMemberFilter(e.target.value)}
                                style={{ minWidth: '150px' }}
                            >
                                <option value="all">Tümü</option>
                                {uniqueUploaders.map(([uid, name]) => (
                                    <option key={uid} value={uid}>{name}</option>
                                ))}
                            </select>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <span style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>{t('corporate.filter.category')}</span>
                            <select
                                className="form-select"
                                value={selectedCategoryFilter}
                                onChange={e => setSelectedCategoryFilter(e.target.value)}
                                style={{ minWidth: '150px' }}
                            >
                                <option value="all">Tümü</option>
                                {CATEGORY_DEFINITIONS.map(cat => (
                                    <option key={cat.canonical} value={cat.canonical}>
                                        {cat.icon} {t(`categories.${cat.key}`)}
                                    </option>
                                ))}
                            </select>
                        </div>
                        {(selectedMemberFilter !== 'all' || selectedCategoryFilter !== 'all') && (
                            <button
                                className="btn btn-ghost"
                                onClick={() => {
                                    setSelectedMemberFilter('all');
                                    setSelectedCategoryFilter('all');
                                }}
                                style={{ fontSize: '0.85rem' }}
                            >
                                {t('corporate.filter.clear')}
                            </button>
                        )}
                    </div>

                    <div className="receipt-list">
                        {filteredReceipts.length === 0 ? (
                            <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-secondary)' }}>{t('corporate.empty.receipts')}</div>
                        ) : (
                            filteredReceipts.map(receipt => (
                                <div key={receipt.id} className="receipt-card" onClick={() => setSelectedReceipt(receipt)} style={{ cursor: 'pointer', display: 'flex', justifyContent: 'space-between', padding: '15px', borderBottom: '1px solid var(--border)', backgroundColor: 'var(--surface)' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
                                        <div style={{ fontSize: '1.5rem' }}>📄</div>
                                        <div>
                                            <div style={{ fontWeight: 'bold' }}>{receipt.isletme_adi}</div>
                                            <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>{new Date(receipt.tarih).toLocaleDateString()} • {t(`categories.${CATEGORY_DEFINITIONS.find(c => c.canonical === receipt.kategori)?.key || 'other'}`)}</div>
                                        </div>
                                    </div>
                                    <div style={{ fontWeight: 'bold' }}>
                                        {receipt.toplam_tutar.toFixed(2)} {currencySymbol}
                                    </div>
                                </div>
                            ))
                        )}
                    </div>
                </div>
            )}

            {selectedReceipt && (
                <ReceiptDetailModal
                    receipt={selectedReceipt}
                    onClose={() => setSelectedReceipt(null)}
                    onDelete={async (id) => { await deleteReceipt(id); setSelectedReceipt(null); }}
                    currencySymbol={currencySymbol}
                />
            )}

            {showMultiUpload && selectedFolder && (
                <MultiUploadModal
                    onClose={() => setShowMultiUpload(false)}
                    defaultCustomerId={selectedFolder.type === 'customer' ? selectedFolder.id : undefined}
                    defaultProjectId={selectedFolder.type === 'project' ? selectedFolder.id : undefined}
                />
            )}

            {/* Member Invite Modal */}
            {showMemberInvite && selectedFolder && (
                <div className="modal-overlay" onClick={() => setShowMemberInvite(false)}>
                    <div className="modal-content" onClick={e => e.stopPropagation()} style={{ maxWidth: '400px' }}>
                        <h3 style={{ marginBottom: 'var(--space-4)' }}>
                            {t('corporate.memberInvite.title', { name: selectedFolder.name })}
                        </h3>
                        <form onSubmit={async (e) => {
                            e.preventDefault();
                            if (!inviteEmail || !currentUser) return;
                            setIsInviting(true);
                            try {
                                await FolderMemberService.inviteMember(
                                    inviteEmail,
                                    selectedFolder.id,
                                    selectedFolder.type,
                                    selectedFolder.name,
                                    currentUser.uid,
                                    currentUser.email || '',
                                    currentUser.displayName || currentUser.email || 'Bir Kullanıcı',
                                    language
                                );
                                alert(t('corporate.memberInvite.success', { email: inviteEmail }));
                                setInviteEmail('');
                                setShowMemberInvite(false);
                            } catch (error) {
                                console.error('Invite error:', error);
                                alert(t('corporate.memberInvite.error'));
                            } finally {
                                setIsInviting(false);
                            }
                        }}>
                            <label className="form-label">{t('corporate.memberInvite.emailLabel')}</label>
                            <input
                                type="email"
                                className="form-input"
                                required
                                value={inviteEmail}
                                onChange={e => setInviteEmail(e.target.value)}
                                placeholder={t('corporate.memberInvite.emailPlaceholder')}
                                style={{ marginBottom: 'var(--space-4)' }}
                            />
                            <div style={{ display: 'flex', gap: 'var(--space-3)', justifyContent: 'flex-end' }}>
                                <button type="button" onClick={() => setShowMemberInvite(false)} className="btn btn-secondary">
                                    {t('corporate.memberInvite.cancel')}
                                </button>
                                <button type="submit" disabled={isInviting} className="btn btn-primary">
                                    {isInviting ? t('corporate.memberInvite.sending') : t('corporate.memberInvite.send')}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Analysis Success Modal */}
            {showAnalysisSuccessModal && (
                <div className="modal-overlay" onClick={() => setShowAnalysisSuccessModal(false)}>
                    <div className="modal-content" onClick={e => e.stopPropagation()} style={{ maxWidth: '400px', textAlign: 'center', padding: '30px' }}>
                        <div style={{ fontSize: '3rem', marginBottom: '15px' }}>✨</div>
                        <h3 style={{ marginBottom: '15px' }}>{t('corporate.analysis.successTitle') || 'Analiz Tamamlandı!'}</h3>
                        <p style={{ color: 'var(--text-secondary)', marginBottom: '25px' }}>
                            {t('corporate.analysis.successMessage') || 'Yapay zeka analiziniz başarıyla tamamlandı. Sonuçları detaylı incelemek için analiz sayfasına gidebilirsiniz.'}
                        </p>
                        <div style={{ display: 'flex', gap: '10px', justifyContent: 'center' }}>
                            <button
                                onClick={() => setShowAnalysisSuccessModal(false)}
                                className="btn btn-secondary"
                            >
                                {t('common.close') || 'Kapat'}
                            </button>
                            <button
                                onClick={() => navigate('/reports')}
                                className="btn btn-primary"
                            >
                                {t('corporate.analysis.goToReports') || 'Sonuçları Gör'} →
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Member Management Modal */}
            {showMemberManagement && selectedFolder && (
                <div className="modal-overlay" onClick={() => setShowMemberManagement(false)}>
                    <div className="modal-content" onClick={e => e.stopPropagation()} style={{ maxWidth: '600px', padding: '24px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                            <h3>{t('corporate.members.title')}</h3>
                            <button onClick={() => setShowMemberManagement(false)} style={{ background: 'none', border: 'none', fontSize: '1.2rem', cursor: 'pointer' }}>✕</button>
                        </div>

                        <div style={{ marginBottom: '20px' }}>
                            {(() => {
                                const members = selectedFolder.type === 'customer'
                                    ? userData?.customers?.find(c => c.id === selectedFolder.id)?.members
                                    : userData?.projects?.find(p => p.id === selectedFolder.id)?.members;

                                if (!members || members.length === 0) {
                                    return <div style={{ color: 'var(--text-secondary)', fontStyle: 'italic', textAlign: 'center', padding: '20px' }}>{t('corporate.members.empty')}</div>;
                                }

                                return (
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                                        {members.map(member => (
                                            <div key={member.uid || member.email} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px', backgroundColor: 'var(--surface-elevated)', borderRadius: '8px', border: '1px solid var(--border)' }}>
                                                <div style={{ display: 'flex', flexDirection: 'column' }}>
                                                    <span style={{ fontWeight: 'bold' }}>{member.displayName || member.email}</span>
                                                    <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>{member.email}</span>
                                                </div>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
                                                    <span className={`badge badge-${member.status === 'active' ? 'success' : 'warning'}`} style={{ fontSize: '0.75rem' }}>
                                                        {t(`corporate.members.status.${member.status}` as any) || member.status}
                                                    </span>
                                                    <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                                                        {t('corporate.members.role')}: 
                                                        <select 
                                                            value={member.role || 'uploader'} 
                                                            onChange={(e) => handleRoleChange(member.email, e.target.value as any)}
                                                            style={{ marginLeft: '5px', padding: '2px 4px', fontSize: '0.8rem', borderRadius: '4px', background: 'var(--surface)' }}
                                                        >
                                                            <option value="uploader">Uploader</option>
                                                            <option value="viewer">Viewer</option>
                                                            <option value="admin">Admin</option>
                                                        </select>
                                                    </span>
                                                    <button
                                                        onClick={() => handleRemoveMember(member.uid, member.email)}
                                                        title={t('corporate.members.remove')}
                                                        style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'red' }}
                                                    >
                                                        🗑
                                                    </button>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                );
                            })()}
                        </div>

                        <div style={{ borderTop: '1px solid var(--border)', paddingTop: '20px', display: 'flex', justifyContent: 'flex-end' }}>
                            <button
                                className="btn btn-primary"
                                onClick={() => {
                                    setShowMemberManagement(false);
                                    setShowMemberInvite(true);
                                }}
                            >
                                {t('corporate.members.inviteNew')}
                            </button>
                        </div>
                    </div>
                </div>
            )}

        </div>
        </PullToRefresh>
    );
};
