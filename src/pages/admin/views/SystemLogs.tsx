import React, { useEffect, useState } from 'react';
import { collection, getDocs, query, orderBy, limit } from 'firebase/firestore';
import { db } from '../../../services/firebase';
import { isV2Enabled } from '../../../services/v2/client';
import { V2AdminService } from '../../../services/v2/admin';

interface SystemLog {
    id: string;
    eventType: string;
    userId?: string;
    userEmail?: string;
    timestamp: string;
    details: any;
}

export const SystemLogs: React.FC = () => {
    const [logs, setLogs] = useState<SystemLog[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        fetchLogs();
    }, []);

    const fetchLogs = async () => {
        try {
            if(isV2Enabled){const rows=await V2AdminService.logs();setLogs(rows.map(r=>({id:String(r.id),eventType:r.event_type,userId:r.actor_id,timestamp:r.created_at,details:r.details})));return;}
            // Assumes 'system_logs' collection exists
            const q = query(collection(db, 'system_logs'), orderBy('timestamp', 'desc'), limit(50));
            const snapshot = await getDocs(q);
            const data = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            })) as SystemLog[];
            setLogs(data);
        } catch (error) {
            console.error('Error fetching logs:', error);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div>
            <div className="flex-between">
                <h2 className="section-title">Sistem Logları</h2>
                <button className="admin-btn admin-btn-primary" onClick={fetchLogs}>Yenile</button>
            </div>

            <div className="data-table-container">
                <table className="data-table">
                    <thead>
                        <tr>
                            <th>Tarih</th>
                            <th>Olay Tipi</th>
                            <th>Kullanıcı</th>
                            <th>Detaylar</th>
                        </tr>
                    </thead>
                    <tbody>
                        {loading ? (
                            <tr><td colSpan={4} className="text-center">Yükleniyor...</td></tr>
                        ) : logs.map(log => (
                            <tr key={log.id}>
                                <td style={{ whiteSpace: 'nowrap' }}>
                                    {new Date(log.timestamp).toLocaleString('tr-TR')}
                                </td>
                                <td>
                                    <span className="badge badge-info">{log.eventType}</span>
                                </td>
                                <td>
                                    <div>{log.userEmail || '-'}</div>
                                    <div style={{ fontSize: '0.8em', color: '#666' }}>{log.userId}</div>
                                </td>
                                <td>
                                    <pre style={{
                                        maxWidth: '400px',
                                        overflowX: 'auto',
                                        fontSize: '0.8em',
                                        background: '#f5f5f5',
                                        padding: '0.5rem',
                                        borderRadius: '4px'
                                    }}>
                                        {JSON.stringify(log.details, null, 2)}
                                    </pre>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
};
