
export interface ReceiptItem {
    urun_adi: string;
    miktar: number;
    toplam_fiyat: number;
    kdv_orani?: number;
    kdv_tutari?: number;
    discount_amount?: number;
}

export interface Receipt {
    id: string;
    isletme_adi: string;
    tarih: string; // YYYY-MM-DD
    fis_numarasi?: string;
    fatura_numarasi?: string;
    seri_sira_no?: string;
    vergi_dairesi?: string;
    vergi_numarasi?: string;
    toplam_tutar: number;
    toplam_kdv?: number;
    kategori: string;
    urunler: ReceiptItem[];
    garanti_bitis_tarihi?: string;
    createdAt?: string;
    note?: string;
    currency?: string;
    exchangeRate?: number;      // Döviz kuru (örn: 1 EUR = 25.49 TRY)
    convertedAmount?: number;   // Kullanıcı para birimine çevrilmiş tutar
    targetCurrency?: string;    // Hangi para birimine çevrildiği (örn: TRY, USD)
    image_url?: string;
    imageStorageKey?: string; // V2 private storage key; image_url may be a temporary blob URL
    // Corporate Filing Fields
    customerId?: string;
    projectId?: string;
    organizationId?: string; // If set, belongs to an organization
    uploadedBy?: string;     // UID of the user who uploaded/scanned this receipt
    uploadedByName?: string; // Display name for filtering/reporting
}

// Folder Member - Used for Customer/Project member invitations
export interface FolderMember {
    id: string;
    email: string;
    displayName?: string;
    uid?: string; // Empty if not yet registered
    role: 'viewer' | 'uploader' | 'admin';
    status: 'invited' | 'active';
    invitedAt: string;
    invitedBy: string;
}

export interface Customer {
    id: string;
    name: string;
    taxNumber?: string;
    email?: string;
    phone?: string;
    address?: string;
    createdAt: string;
    members?: FolderMember[];
}

// ... existing Project interface ...

export interface Organization {
    id: string;
    ownerUid: string;
    name: string;
    taxNumber?: string;
    subscriptionStatus: 'active' | 'trial' | 'past_due' | 'canceled';
    quota: {
        total: number;
        used: number;
        resetDate: string;
    };
    createdAt: string;
    updatedAt: string;
}

export type OrganizationRole = 'owner' | 'admin' | 'staff';
export type MemberStatus = 'active' | 'invited' | 'suspended';

export interface OrganizationMember {
    id: string;
    orgId: string;
    uid: string; // Empty if only invited via email and no account yet exists
    email: string;
    displayName?: string;
    role: OrganizationRole;
    status: MemberStatus;
    joinedAt: string;
    invitedBy: string;
}

export interface Project {
    id: string;
    name: string;
    customerId?: string; // Optional: Link project to a customer
    description?: string;
    status: 'active' | 'completed' | 'on-hold';
    startDate?: string;
    endDate?: string;
    createdAt: string;
    members?: FolderMember[];
}

export type LanguageCode = 'auto' | 'tr' | 'en' | 'de';

export interface AppSettings {
    currency: string;
    language: LanguageCode;
    theme: 'dark' | 'light';
    notifications?: boolean;
}

export type MembershipTier = 'guest' | 'free' | 'personal-monthly' | 'personal-yearly' | 'corporate-monthly' | 'corporate-yearly' | 'premium-monthly' | 'premium-yearly' | 'corporate';

export interface UserProfile {
    uid: string;
    email: string;
    displayName: string;
    customName?: string;
    photoURL?: string | null;
    providerIds: string[];
    createdAt: string;
    lastLoginAt: string;
    firstName?: string;
    lastName?: string;
    phoneNumber?: string;
    companyName?: string;
    companySize?: string;
    jobRole?: string;
    country?: string;
    newsletterOptIn?: boolean;
    termsAcceptedAt?: string;
    provider?: string;
    // Folder invitations - tracks which customers/projects user has access to
    folderAccess?: FolderAccess[];
    emailVerified?: boolean;
}

// Tracks user's access to a customer or project folder
export interface FolderAccess {
    folderId: string;        // customerId or projectId
    folderType: 'customer' | 'project';
    folderName: string;
    invitedBy: string;       // UID of admin who invited
    invitedByEmail: string;
    role: 'viewer' | 'uploader' | 'admin';
    invitedAt: string;
    status: 'invited' | 'active';
}

export interface MembershipInfo {
    tier: MembershipTier;
    status: 'active' | 'trial' | 'grace' | 'canceled' | 'pending';
    platform: 'web' | 'ios' | 'android';
    renewalDate?: string;
    trialEndsAt?: string;
    lastUpdated: string;
    entitlementId?: string;
    pendingTier?: MembershipTier;
    features?: MembershipFeatures;
}

export interface MembershipFeatures {
    maxReceiptsPerMonth: number;
    dataRetentionDays: number;
    allowExport: boolean;
    allowMultiUpload: boolean;
}

export interface UsageSummary {
    totalReceipts: number;
    receiptsToday: number;
    receiptsThisMonth: number;
    totalSpendThisMonth: number;
    lastReceiptAt?: string;
}

export interface Analysis {
    id: string;
    timestamp: string;
    type: 'general' | 'customer' | 'project';
    targetId?: string; // customerId or projectId
    result: {
        summary: string;
        topCategory: string;
        savingsTips: string[];
        analysis: string;
    };
    receiptIds: string[];
}

export interface AiUsage {
    personalAnalysesUsed: number;
    corporateAnalysesUsed: Record<string, number>; // entityId -> count
    lastResetMonth: string; // YYYY-MM
}

export interface AdRewardQuota {
    date: string; // YYYY-MM-DD
    adsWatchedToday: number;
    extraScansEarned: number;
    monthlyExtraScans?: number;
}

export interface UserData {
    receipts: Receipt[];
    monthlyBudget: number;
    settings: AppSettings;
    profile: UserProfile;
    membership: MembershipInfo;
    customers?: Customer[];
    projects?: Project[];
    analyses?: Analysis[];
    aiUsage?: AiUsage;
    adRewardQuota?: AdRewardQuota;
}

export type EnvRecord = Record<string, string | undefined>;

export type CategoryDefinition = {
    canonical: string;
    key: string;
    translations: Record<Exclude<LanguageCode, 'auto'>, string>;
    synonyms: string[];
    icon?: string;
};

declare global {
    interface MediaTrackCapabilities {
        zoom?: { min: number; max: number; step: number };
        torch?: boolean;
        focusMode?: string[];
        focusDistance?: { min: number; max: number; step: number };
        exposureMode?: string[];
    }

    interface MediaTrackConstraintSet {
        zoom?: number | ConstrainDouble;
        torch?: boolean | ConstrainBoolean;
        focusMode?: string | ConstrainDOMString;
        focusDistance?: number | ConstrainDouble;
        exposureMode?: string | ConstrainDOMString;
    }
}
