import React, { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Layout } from './components/layout/Layout';
import { AuthGuard } from './components/auth/AuthGuard';
import { AdminGuard } from './components/auth/AdminGuard';

const Login = lazy(() => import('./pages/auth/Login').then(m => ({ default: m.Login })));
const Register = lazy(() => import('./pages/auth/Register').then(m => ({ default: m.Register })));
const ForgotPassword = lazy(() => import('./pages/auth/ForgotPassword').then(m => ({ default: m.ForgotPassword })));
const AdminLayout = lazy(() => import('./pages/admin/AdminLayout').then(m => ({ default: m.AdminLayout })));
const AdminDashboard = lazy(() => import('./pages/admin/AdminDashboard').then(m => ({ default: m.AdminDashboard })));
const ReceiptManagement = lazy(() => import('./pages/admin/views/ReceiptManagement').then(m => ({ default: m.ReceiptManagement })));
const UserManagement = lazy(() => import('./pages/admin/views/UserManagement').then(m => ({ default: m.UserManagement })));
const SystemLogs = lazy(() => import('./pages/admin/views/SystemLogs').then(m => ({ default: m.SystemLogs })));
const Dashboard = lazy(() => import('./pages/Dashboard').then(m => ({ default: m.Dashboard })));
const ReceiptList = lazy(() => import('./pages/receipts/ReceiptList').then(m => ({ default: m.ReceiptList })));
const Reports = lazy(() => import('./pages/dashboard/Reports').then(m => ({ default: m.Reports })));
const CameraView = lazy(() => import('./pages/scan/CameraView').then(m => ({ default: m.CameraView })));
const Profile = lazy(() => import('./pages/profile/Profile').then(m => ({ default: m.Profile })));
const Settings = lazy(() => import('./pages/settings/Settings').then(m => ({ default: m.Settings })));
const Membership = lazy(() => import('./pages/membership/Membership').then(m => ({ default: m.Membership })));
const PrivacyPolicy = lazy(() => import('./pages/legal/PrivacyPolicy').then(m => ({ default: m.PrivacyPolicy })));
const DataDeletion = lazy(() => import('./pages/legal/DataDeletion').then(m => ({ default: m.DataDeletion })));
const Terms = lazy(() => import('./pages/legal/Terms').then(m => ({ default: m.Terms })));
const OrganizationSettings = lazy(() => import('./pages/corporate/OrganizationSettings').then(m => ({ default: m.OrganizationSettings })));

const RouteLoader = () => <div className="page-loading" role="status" aria-live="polite">Yükleniyor…</div>;

export const App: React.FC = () => {
    return (
        <BrowserRouter>
          <Suspense fallback={<RouteLoader />}>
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
          </Suspense>
        </BrowserRouter>
    );
};
