import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Layout } from './components/layout/Layout';
import { Login } from './pages/auth/Login';
import { Register } from './pages/auth/Register';
import { ForgotPassword } from './pages/auth/ForgotPassword';
import { AdminLayout } from './pages/admin/AdminLayout';
import { AdminDashboard } from './pages/admin/AdminDashboard';
import { ReceiptManagement } from './pages/admin/views/ReceiptManagement';
import { UserManagement } from './pages/admin/views/UserManagement';
import { SystemLogs } from './pages/admin/views/SystemLogs';
import { AuthGuard } from './components/auth/AuthGuard';
import { AdminGuard } from './components/auth/AdminGuard';
import { Dashboard } from './pages/Dashboard';
import { ReceiptList } from './pages/receipts/ReceiptList';
import { Reports } from './pages/dashboard/Reports';
import { CameraView } from './pages/scan/CameraView';
import { Profile } from './pages/profile/Profile';
import { Settings } from './pages/settings/Settings';
import { Membership } from './pages/membership/Membership';
import { PrivacyPolicy } from './pages/legal/PrivacyPolicy';
import { DataDeletion } from './pages/legal/DataDeletion';
import { Terms } from './pages/legal/Terms';
import { OrganizationSettings } from './pages/corporate/OrganizationSettings';

export const App: React.FC = () => {
    return (
        <BrowserRouter>
            <Routes>
                <Route path="/login" element={<Login />} />
                <Route path="/register" element={<Register />} />
                <Route path="/forgot-password" element={<ForgotPassword />} />
                <Route path="/admin" element={
                    <AdminGuard>
                        <AdminLayout />
                    </AdminGuard>
                }>
                    <Route index element={<AdminDashboard />} />
                    <Route path="receipts" element={<ReceiptManagement />} />
                    <Route path="users" element={<UserManagement />} />
                    <Route path="logs" element={<SystemLogs />} />
                </Route>
                <Route path="/" element={
                    <AuthGuard>
                        <Layout />
                    </AuthGuard>
                }>
                    <Route index element={<Dashboard />} />
                    <Route path="receipts" element={<ReceiptList />} />
                    <Route path="reports" element={<Reports />} />
                    <Route path="scan" element={<CameraView />} />
                    <Route path="membership" element={<Membership />} />
                    <Route path="profile" element={<Profile />} />
                    <Route path="settings" element={<Settings />} />
                    <Route path="corporate" element={<OrganizationSettings />} />
                    <Route path="organization" element={<Navigate to="/corporate" replace />} />
                    <Route path="corporate-files" element={<Navigate to="/corporate" replace />} />
                    <Route path="privacy-policy" element={<PrivacyPolicy />} />
                    <Route path="data-deletion" element={<DataDeletion />} />
                    <Route path="terms" element={<Terms />} />
                    <Route path="*" element={<Navigate to="/" replace />} />
                </Route>
            </Routes>
        </BrowserRouter>
    );
};
