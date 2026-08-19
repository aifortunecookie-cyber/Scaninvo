import React from 'react';
import { Outlet, Link, useLocation } from 'react-router-dom';
import './admin.css';

export const AdminLayout: React.FC = () => {
    const location = useLocation();

    const isActive = (path: string) => {
        return location.pathname === path || (path !== '/admin' && location.pathname.startsWith(path))
            ? 'active' : '';
    };

    return (
        <div className="admin-layout">
            <aside className="admin-sidebar">
                <div className="admin-brand">
                    <span>🛡️</span> Admin Panel
                </div>
                <nav className="admin-nav">
                    <Link to="/admin" className={`admin-nav-item ${isActive('/admin')}`}>
                        <span>📊</span> Genel Bakış
                    </Link>
                    <Link to="/admin/receipts" className={`admin-nav-item ${isActive('/admin/receipts')}`}>
                        <span>🧾</span> Fiş Yönetimi
                    </Link>
                    <Link to="/admin/users" className={`admin-nav-item ${isActive('/admin/users')}`}>
                        <span>👥</span> Kullanıcılar
                    </Link>
                    <Link to="/admin/logs" className={`admin-nav-item ${isActive('/admin/logs')}`}>
                        <span>📜</span> Sistem Logları
                    </Link>
                    <div style={{ padding: '1rem', borderTop: '1px solid rgba(255,255,255,0.1)', marginTop: 'auto' }}>
                        <Link to="/" className="admin-nav-item">
                            <span>⬅️</span> Uygulamaya Dön
                        </Link>
                    </div>
                </nav>
            </aside>

            <main className="admin-main">
                <header className="admin-header">
                    <div style={{ fontWeight: 600 }}>
                        ScanInvo Yönetim Paneli
                    </div>
                    <div className="admin-user">
                        Admin
                    </div>
                </header>
                <div className="admin-content-scroll">
                    <Outlet />
                </div>
            </main>
        </div>
    );
};
