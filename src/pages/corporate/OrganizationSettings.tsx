import React from 'react';
import { CorporateFileManager } from './CorporateFileManager';
import { useUserData } from '../../contexts/UserDataContext';

/**
 * Dosyalama Sistemi
 * Tüm kullanıcılar için aktif - kurumsal ve davetli kullanıcılar klasörlerini burada yönetir
 */
export const OrganizationSettings: React.FC = () => {
    const { loading } = useUserData();

    if (loading) return null;

    // No access restriction - ALL users can access
    return <CorporateFileManager />;
};
