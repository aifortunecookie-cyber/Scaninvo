import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';

const DEFAULT_ADMIN_EMAILS = ['admin@scaninvo.com', 'atakancelik44@gmail.com'];

export const AdminGuard: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const { currentUser, loading } = useAuth();
    const location = useLocation();

    if (loading) {
        return <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh' }}>Yükleniyor...</div>;
    }

    if (!currentUser) {
        return <Navigate to="/login" state={{ from: location }} replace />;
    }

    const envAdminEmails = (import.meta.env.VITE_ADMIN_EMAILS || '')
        .split(',')
        .map((e: string) => e.trim().toLowerCase())
        .filter(Boolean);

    const allowedAdmins = [...DEFAULT_ADMIN_EMAILS, ...envAdminEmails];
    const userEmail = (currentUser.email || '').toLowerCase();

    const isAdmin = userEmail && allowedAdmins.includes(userEmail);

    if (!isAdmin) {
        console.warn(`[AdminGuard] Unauthorized access attempt by: ${userEmail}`);
        return <Navigate to="/" replace />;
    }

    return <>{children}</>;
};
