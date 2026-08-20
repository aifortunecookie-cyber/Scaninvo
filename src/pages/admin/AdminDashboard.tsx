import React, { useState, useEffect } from 'react';
import { collection, getDocs, query, where, getCountFromServer } from 'firebase/firestore';
import { db } from '../../services/firebase';
import { isV2Enabled } from '../../services/v2/client';
import { V2AdminService } from '../../services/v2/admin';
import { useAuth } from '../../contexts/AuthContext';
import {
    BarChart,
    Bar,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    Legend,
    ResponsiveContainer,
    PieChart,
    Pie,
    Cell
} from 'recharts';

export const AdminDashboard: React.FC = () => {
    const { currentUser } = useAuth();
    const [stats, setStats] = useState({
        totalUsers: 0,
        activeUsers: 0,
        totalReceipts: 0,
        premiumUsers: 0
    });
    const [loading, setLoading] = useState(true);
    const [users, setUsers] = useState<any[]>([]);

    useEffect(() => {
        fetchData();
    }, []);

    const fetchData = async () => {
        try {
            if(isV2Enabled){const [v2Stats,v2Users]=await Promise.all([V2AdminService.stats(),V2AdminService.users()]);const mapped=v2Users.map(u=>({id:u.id,profile:{email:u.email,displayName:u.display_name},membership:{tier:u.tier,status:u.status}}));setUsers(mapped);setStats({totalUsers:v2Stats.users,activeUsers:v2Stats.active_users,totalReceipts:v2Stats.receipts,premiumUsers:v2Stats.premium_users});return;}
            // Fetch Users
            const usersSnapshot = await getDocs(collection(db, 'users'));
            const usersList = usersSnapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            }));
            setUsers(usersList);

            // Calculate Stats
            const totalUsers = usersList.length;
            const activeUsers = usersList.filter((u: any) => u.membership?.status === 'active').length;
            const premiumUsers = usersList.filter((u: any) =>
                ['premium-monthly', 'premium-yearly', 'corporate', 'corporate-monthly', 'corporate-yearly'].includes(u.membership?.tier)
            ).length;

            // Fetch Receipt Count (Aggregation)
            // Note: This might be expensive if many receipts. 
            // Better to use distributed counters or getCountFromServer if permitted on collectionGroup
            // For now, let's assume we read from a stats document or count locally from users if receipts are subcollections?
            // In the previous Firestore model, receipts were in 'receipts' array in user doc OR subcollection?
            // UserDataContext showed `receipts: arrayUnion(receipt)`, so they are in the user document!

            let totalReceipts = 0;
            usersList.forEach((u: any) => {
                if (u.receipts && Array.isArray(u.receipts)) {
                    totalReceipts += u.receipts.length;
                }
            });

            setStats({
                totalUsers,
                activeUsers,
                totalReceipts,
                premiumUsers
            });

        } catch (error) {
            console.error('Error fetching admin data:', error);
        } finally {
            setLoading(false);
        }
    };

    // Chart Data Preparation
    const membershipData = [
        { name: 'Free', value: users.filter(u => u.membership?.tier === 'free').length },
        { name: 'Premium', value: stats.premiumUsers },
        { name: 'Trial', value: users.filter(u => u.membership?.status === 'trial').length }
    ];

    const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042'];

    if (loading) {
        return <div className="p-8 text-center">Yükleniyor...</div>;
    }

    return (
        <div>
            <h1 className="text-2xl font-bold mb-6" style={{ color: 'var(--admin-text-main)' }}>Admin Dashboard</h1>

            <div className="dashboard-grid">
                <div className="stat-card">
                    <h3>Toplam Kullanıcı</h3>
                    <div className="value">{stats.totalUsers}</div>
                </div>
                <div className="stat-card">
                    <h3>Aktif Üyeler</h3>
                    <div className="value">{stats.activeUsers}</div>
                </div>
                <div className="stat-card">
                    <h3>Premium</h3>
                    <div className="value">{stats.premiumUsers}</div>
                </div>
                <div className="stat-card">
                    <h3>Toplam Fiş</h3>
                    <div className="value">{stats.totalReceipts}</div>
                </div>
            </div>

            <div className="dashboard-grid">
                <div className="stat-card" style={{ gridColumn: 'span 2' }}>
                    <h3 className="text-lg font-semibold mb-4">Üyelik Dağılımı</h3>
                    <div style={{ width: '100%', height: 300 }}>
                        <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
                            <PieChart>
                                <Pie
                                    data={membershipData}
                                    cx="50%"
                                    cy="50%"
                                    labelLine={false}
                                    label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                                    outerRadius={80}
                                    fill="#8884d8"
                                    dataKey="value"
                                >
                                    {membershipData.map((entry, index) => (
                                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                                    ))}
                                </Pie>
                                <Tooltip />
                                <Legend />
                            </PieChart>
                        </ResponsiveContainer>
                    </div>
                </div>
            </div>
        </div>
    );
};
