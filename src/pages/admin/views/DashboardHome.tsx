import React from 'react';

interface DashboardStats {
    totalUsers: number;
    totalReceipts: number;
    totalRevenue: number; // This month
    activeUsers: number;
    membershipBreakdown?: Record<string, number>;
    performance?: { avg: number; min: number; max: number };
}

interface DashboardHomeProps {
    stats: DashboardStats;
}

export const DashboardHome: React.FC<DashboardHomeProps> = ({ stats }) => {
    return (
        <div>
            <div className="flex-between">
                <h2 className="section-title">Genel Bakış</h2>
                <button className="admin-btn admin-btn-primary">Rapor İndir</button>
            </div>

            <div className="dashboard-grid">
                <div className="stat-card">
                    <h3>Toplam Kullanıcı</h3>
                    <div className="value">{stats.totalUsers}</div>
                </div>
                <div className="stat-card">
                    <h3>Aktif Kullanıcılar</h3>
                    <div className="value">{stats.activeUsers}</div>
                </div>
                <div className="stat-card">
                    <h3>Toplam Fiş</h3>
                    <div className="value">{stats.totalReceipts}</div>
                </div>
                <div className="stat-card">
                    <h3>Aylık Ciro (Tahmini)</h3>
                    <div className="value">₺{stats.totalRevenue.toFixed(2)}</div>
                </div>
            </div>

            <h3 className="section-title" style={{ marginTop: '2rem', marginBottom: '1rem' }}>Üyelik Dağılımı</h3>
            <div className="dashboard-grid">
                <div className="stat-card" style={{ borderLeft: '4px solid #9ca3af' }}>
                    <h3>Free</h3>
                    <div className="value">{stats.membershipBreakdown?.free || 0}</div>
                </div>
                <div className="stat-card" style={{ borderLeft: '4px solid #3b82f6' }}>
                    <h3>Premium (Aylık)</h3>
                    <div className="value">{stats.membershipBreakdown?.['premium-monthly'] || 0}</div>
                </div>
                <div className="stat-card" style={{ borderLeft: '4px solid #2563eb' }}>
                    <h3>Premium (Yıllık)</h3>
                    <div className="value">{stats.membershipBreakdown?.['premium-yearly'] || 0}</div>
                </div>
                <div className="stat-card" style={{ borderLeft: '4px solid #7c3aed' }}>
                    <h3>Kurumsal</h3>
                    <div className="value">{stats.membershipBreakdown?.corporate || 0}</div>
                </div>
            </div>

            <h3 className="section-title" style={{ marginTop: '2rem', marginBottom: '1rem' }}>Tarama Performansı (ms)</h3>
            <div className="dashboard-grid">
                <div className="stat-card">
                    <h3>Ortalama Süre</h3>
                    <div className="value">{stats.performance?.avg.toFixed(0) || 0} ms</div>
                </div>
                <div className="stat-card">
                    <h3>En Hızlı</h3>
                    <div className="value" style={{ color: 'var(--admin-success)' }}>{stats.performance?.min || 0} ms</div>
                </div>
                <div className="stat-card">
                    <h3>En Yavaş</h3>
                    <div className="value" style={{ color: 'var(--admin-danger)' }}>{stats.performance?.max || 0} ms</div>
                </div>
            </div>

            {/* Placeholder for charts */}
            <div className="data-table-container" style={{ padding: '2rem', textAlign: 'center', color: 'var(--admin-text-secondary)' }}>
                <p>Grafikler ve detaylı analizler burada yer alacak.</p>
            </div>
        </div>
    );
};
