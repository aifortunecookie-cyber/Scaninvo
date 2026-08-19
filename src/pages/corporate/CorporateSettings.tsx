import React, { useState } from 'react';
import { useUserData } from '../../contexts/UserDataContext';
import { useNavigate } from 'react-router-dom';
import { Customer, Project } from '../../types';

export const CorporateSettings: React.FC = () => {
    const { userData, loading, addCustomer, deleteCustomer, addProject, deleteProject } = useUserData();
    const navigate = useNavigate();

    // Local state for forms
    const [activeTab, setActiveTab] = useState<'customers' | 'projects'>('customers');
    const [newCustomer, setNewCustomer] = useState({ name: '', taxNumber: '', email: '', phone: '', address: '' });
    const [newProject, setNewProject] = useState({ name: '', customerId: '', description: '', status: 'active' as const });
    const [isSubmitting, setIsSubmitting] = useState(false);

    if (loading) return <div className="p-4">Loading...</div>;

    const handleAddCustomer = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!newCustomer.name) return;
        setIsSubmitting(true);
        try {
            await addCustomer(newCustomer);
            setNewCustomer({ name: '', taxNumber: '', email: '', phone: '', address: '' });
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
        } catch (error) {
            console.error(error);
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleDeleteCustomer = async (id: string) => {
        if (window.confirm('Bu müşteriyi silmek istediğinize emin misiniz?')) {
            await deleteCustomer(id);
        }
    };

    const handleDeleteProject = async (id: string) => {
        if (window.confirm('Bu projeyi silmek istediğinize emin misiniz?')) {
            await deleteProject(id);
        }
    };

    return (
        <div className="settings-container" style={{ padding: '20px', maxWidth: '1000px', margin: '0 auto' }}>
            <div style={{ display: 'flex', alignItems: 'center', marginBottom: '20px' }}>
                <button onClick={() => navigate('/settings')} style={{ marginRight: '10px', background: 'none', border: 'none', cursor: 'pointer', fontSize: '0.8rem' }}>
                    ←
                </button>
                <h1>Kurumsal Dosyalama Ayarları</h1>
            </div>

            <div className="tabs" style={{ display: 'flex', borderBottom: '1px solid var(--border)', marginBottom: '20px' }}>
                <button
                    onClick={() => setActiveTab('customers')}
                    style={{
                        padding: '10px 20px',
                        background: 'none',
                        border: 'none',
                        borderBottom: activeTab === 'customers' ? '2px solid var(--primary)' : 'none',
                        color: activeTab === 'customers' ? 'var(--primary)' : 'var(--text-secondary)',
                        fontWeight: 'bold',
                        cursor: 'pointer'
                    }}
                >
                    Müşteriler
                </button>
                <button
                    onClick={() => setActiveTab('projects')}
                    style={{
                        padding: '10px 20px',
                        background: 'none',
                        border: 'none',
                        borderBottom: activeTab === 'projects' ? '2px solid var(--primary)' : 'none',
                        color: activeTab === 'projects' ? 'var(--primary)' : 'var(--text-secondary)',
                        fontWeight: 'bold',
                        cursor: 'pointer'
                    }}
                >
                    Projeler
                </button>
            </div>

            <div className="tab-content">
                {activeTab === 'customers' ? (
                    <div className="customers-section">
                        <div className="card" style={{ padding: '20px', backgroundColor: 'var(--surface-elevated)', borderRadius: '8px', marginBottom: '20px' }}>
                            <h3>Yeni Müşteri Ekle</h3>
                            <form onSubmit={handleAddCustomer} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '15px' }}>
                                <input
                                    className="form-input"
                                    placeholder="Müşteri Adı *"
                                    value={newCustomer.name}
                                    onChange={e => setNewCustomer({ ...newCustomer, name: e.target.value })}
                                    required
                                    style={{ padding: '10px', borderRadius: '4px', border: '1px solid var(--border)', background: 'var(--surface)' }}
                                />
                                <input
                                    className="form-input"
                                    placeholder="Vergi No"
                                    value={newCustomer.taxNumber}
                                    onChange={e => setNewCustomer({ ...newCustomer, taxNumber: e.target.value })}
                                    style={{ padding: '10px', borderRadius: '4px', border: '1px solid var(--border)', background: 'var(--surface)' }}
                                />
                                <input
                                    className="form-input"
                                    placeholder="E-posta"
                                    value={newCustomer.email}
                                    onChange={e => setNewCustomer({ ...newCustomer, email: e.target.value })}
                                    style={{ padding: '10px', borderRadius: '4px', border: '1px solid var(--border)', background: 'var(--surface)' }}
                                />
                                <input
                                    className="form-input"
                                    placeholder="Telefon"
                                    value={newCustomer.phone}
                                    onChange={e => setNewCustomer({ ...newCustomer, phone: e.target.value })}
                                    style={{ padding: '10px', borderRadius: '4px', border: '1px solid var(--border)', background: 'var(--surface)' }}
                                />
                                <input
                                    className="form-input"
                                    placeholder="Adres"
                                    value={newCustomer.address}
                                    onChange={e => setNewCustomer({ ...newCustomer, address: e.target.value })}
                                    style={{ gridColumn: '1 / -1', padding: '10px', borderRadius: '4px', border: '1px solid var(--border)', background: 'var(--surface)' }}
                                />
                                <button
                                    type="submit"
                                    disabled={isSubmitting}
                                    style={{ padding: '10px', backgroundColor: 'var(--primary)', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer', fontWeight: 'bold' }}
                                >
                                    {isSubmitting ? 'Ekleniyor...' : 'Müşteri Ekle'}
                                </button>
                            </form>
                        </div>

                        <div className="list-container">
                            <h3>Müşteri Listesi</h3>
                            {userData?.customers?.length === 0 ? (
                                <p style={{ color: 'var(--text-secondary)' }}>Henüz müşteri bulunmuyor.</p>
                            ) : (
                                <ul style={{ listStyle: 'none', padding: 0 }}>
                                    {userData?.customers?.map(customer => (
                                        <li key={customer.id} style={{ padding: '15px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                            <div>
                                                <div style={{ fontWeight: 'bold' }}>{customer.name}</div>
                                                <div style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>{customer.email} {customer.phone && `• ${customer.phone}`}</div>
                                            </div>
                                            <button
                                                onClick={() => handleDeleteCustomer(customer.id)}
                                                style={{ padding: '5px 10px', borderRadius: '4px', background: 'rgba(255,0,0,0.1)', color: 'red', border: 'none', cursor: 'pointer' }}
                                            >
                                                Sil
                                            </button>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </div>
                    </div>
                ) : (
                    <div className="projects-section">
                        <div className="card" style={{ padding: '20px', backgroundColor: 'var(--surface-elevated)', borderRadius: '8px', marginBottom: '20px' }}>
                            <h3>Yeni Proje Ekle</h3>
                            <form onSubmit={handleAddProject} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '15px' }}>
                                <input
                                    className="form-input"
                                    placeholder="Proje Adı *"
                                    value={newProject.name}
                                    onChange={e => setNewProject({ ...newProject, name: e.target.value })}
                                    required
                                    style={{ padding: '10px', borderRadius: '4px', border: '1px solid var(--border)', background: 'var(--surface)' }}
                                />
                                <select
                                    className="form-input"
                                    value={newProject.customerId}
                                    onChange={e => setNewProject({ ...newProject, customerId: e.target.value })}
                                    style={{ padding: '10px', borderRadius: '4px', border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text-primary)' }}
                                >
                                    <option value="">Bir Müşteri Seçin (Opsiyonel)</option>
                                    {userData?.customers?.map(c => (
                                        <option key={c.id} value={c.id}>{c.name}</option>
                                    ))}
                                </select>
                                <input
                                    className="form-input"
                                    placeholder="Açıklama"
                                    value={newProject.description}
                                    onChange={e => setNewProject({ ...newProject, description: e.target.value })}
                                    style={{ gridColumn: '1 / -1', padding: '10px', borderRadius: '4px', border: '1px solid var(--border)', background: 'var(--surface)' }}
                                />
                                <button
                                    type="submit"
                                    disabled={isSubmitting}
                                    style={{ padding: '10px', backgroundColor: 'var(--primary)', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer', fontWeight: 'bold' }}
                                >
                                    {isSubmitting ? 'Ekleniyor...' : 'Proje Ekle'}
                                </button>
                            </form>
                        </div>

                        <div className="list-container">
                            <h3>Proje Listesi</h3>
                            {userData?.projects?.length === 0 ? (
                                <p style={{ color: 'var(--text-secondary)' }}>Henüz proje bulunmuyor.</p>
                            ) : (
                                <ul style={{ listStyle: 'none', padding: 0 }}>
                                    {userData?.projects?.map(project => {
                                        const customerName = userData?.customers?.find(c => c.id === project.customerId)?.name;
                                        return (
                                            <li key={project.id} style={{ padding: '15px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                                <div>
                                                    <div style={{ fontWeight: 'bold' }}>{project.name}</div>
                                                    <div style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
                                                        {customerName ? `Müşteri: ${customerName}` : 'Müşteri Yok'} • {project.status}
                                                    </div>
                                                </div>
                                                <button
                                                    onClick={() => handleDeleteProject(project.id)}
                                                    style={{ padding: '5px 10px', borderRadius: '4px', background: 'rgba(255,0,0,0.1)', color: 'red', border: 'none', cursor: 'pointer' }}
                                                >
                                                    Sil
                                                </button>
                                            </li>
                                        );
                                    })}
                                </ul>
                            )}
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};
