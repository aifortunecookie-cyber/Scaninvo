import React from 'react';
import '../admin.css';

interface AdminLayoutProps {
    children: React.ReactNode;
    activeTab: string;
    onTabChange: (tab: string) => void;
    userEmail?: string;
    onLogout: () => void;
}

export const AdminLayout: React.FC<AdminLayoutProps> = ({
    children, activeTab, onTabChange, userEmail, onLogout
}) => {
    return (
        <div className="admin-layout">
            <aside className="admin-sidebar">
                <div className="admin-brand">
                    ⚡ Admin Panel
                </div>
                <nav className="admin-nav">
                    <a
                        className={`admin-nav-item ${activeTab === 'dashboard' ? 'active' : ''}`}
                        onClick={() => onTabChange('dashboard')}
                    >
                        📊 Dashboard
                    </a>
                    <a
                        className={`admin-nav-item ${activeTab === 'users' ? 'active' : ''}`}
                        onClick={() => onTabChange('users')}
                    >
                        👥 Kullanıcılar
                    </a>
                    <a
                        className={`admin-nav-item ${activeTab === 'receipts' ? 'active' : ''}`}
                        onClick={() => onTabChange('receipts')}
                    >
                        🧾 Fiş Yönetimi
                    </a>
                    <a
                        className={`admin-nav-item ${activeTab === 'logs' ? 'active' : ''}`}
                        onClick={() => onTabChange('logs')}
                    >
                        ⚠️ Sistem Logları
                    </a>
                </nav>
            </aside>
            <main className="admin-main">
                <header className="admin-header">
                    <div className="admin-breadcrumb" style={{ fontWeight: 600 }}>
                        {activeTab === 'dashboard' && 'Genel Bakış'}
                        {activeTab === 'users' && 'Kullanıcı Yönetimi'}
                        {activeTab === 'receipts' && 'Fiş Operasyonları'}
                        {activeTab === 'logs' && 'Sistem İzleme'}
                    </div>
                    <div className="admin-user-menu">
                        <span style={{ marginRight: '1rem', color: 'var(--admin-text-secondary)' }}>
                            {userEmail}
                        </span>
                        <button onClick={onLogout} className="admin-btn admin-btn-danger" style={{ padding: '0.4rem 0.8rem' }}>
                            Çıkış
                        </button>
                    </div>
                </header>
                <div className="admin-content-scroll">
                    {children}
                </div>
            </main>
        </div>
    );
};
