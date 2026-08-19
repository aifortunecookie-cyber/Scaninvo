import {
    getFunctions,
    httpsCallable
} from 'firebase/functions';
import {
    collection,
    doc,
    setDoc,
    getDoc,
    getDocs,
    query,
    where,
    updateDoc,
    addDoc,
    serverTimestamp,
    increment
} from 'firebase/firestore';
import { db } from './firebase';
import { Organization, OrganizationMember, OrganizationRole } from '../types';

const ORG_COLLECTION = 'organizations';
const MEMBER_COLLECTION = 'organization_members';

export const OrganizationService = {
    /**
     * Create a new organization
     */
    createOrganization: async (ownerUid: string, name: string): Promise<string> => {
        const orgRef = doc(collection(db, ORG_COLLECTION));
        const now = new Date().toISOString();

        const newOrg: Organization = {
            id: orgRef.id,
            ownerUid,
            name,
            subscriptionStatus: 'active', // Default or based on plan
            quota: {
                total: 100, // Default Limit
                used: 0,
                resetDate: now,
            },
            createdAt: now,
            updatedAt: now
        };

        await setDoc(orgRef, newOrg);

        // Add owner as the first member with 'owner' role
        await OrganizationService.addMember(orgRef.id, ownerUid, 'owner', 'active', ownerUid);

        return orgRef.id;
    },

    /**
     * Get organization by ID
     */
    getOrganization: async (orgId: string): Promise<Organization | null> => {
        const docRef = doc(db, ORG_COLLECTION, orgId);
        const docSnap = await getDoc(docRef);
        return docSnap.exists() ? (docSnap.data() as Organization) : null;
    },

    /**
     * Check if a user is a member of any organization
     */
    getUserOrganizations: async (uid: string): Promise<OrganizationMember[]> => {
        const q = query(
            collection(db, MEMBER_COLLECTION),
            where('uid', '==', uid),
            where('status', '==', 'active')
        );
        const snapshot = await getDocs(q);
        return snapshot.docs.map(doc => doc.data() as OrganizationMember);
    },

    /**
     * Invite a member (Simulated for now, creates a member record)
     */
    /**
     * Invite a member (Trigger Email via Cloud Function)
     */
    inviteMember: async (
        orgId: string,
        email: string,
        role: OrganizationRole,
        invitedByUid: string
    ) => {
        // 1. Create the DB record first (status: invited)
        const memberRef = doc(collection(db, MEMBER_COLLECTION));
        const now = new Date().toISOString();

        const member: OrganizationMember = {
            id: memberRef.id,
            orgId,
            uid: '',
            email,
            role,
            status: 'invited',
            joinedAt: now,
            invitedBy: invitedByUid
        };

        await setDoc(memberRef, member);

        // 2. Call Cloud Function to send real email
        const functions = getFunctions();
        const sendEmail = httpsCallable(functions, 'sendInvitationEmail');

        try {
            await sendEmail({
                email,
                inviterName: 'Saninvo Kullanıcısı',
                orgName: 'Kurumsal Ekip',
            });
        } catch (error) {
            console.error("Email send failed (but DB record created):", error);
        }

        return memberRef.id;
    },

    /**
     * Internal helper to add a member directly
     */
    addMember: async (
        orgId: string,
        uid: string,
        role: OrganizationRole,
        status: 'active' | 'invited',
        addedBy: string
    ) => {
        const id = `${orgId}_${uid}`; // Composite ID to prevent duplicates
        const memberRef = doc(db, MEMBER_COLLECTION, id);
        const now = new Date().toISOString();

        const member: OrganizationMember = {
            id,
            orgId,
            uid,
            email: '', // Fetch from auth if needed, or update later
            role,
            status,
            joinedAt: now,
            invitedBy: addedBy
        };

        await setDoc(memberRef, member);
    },

    /**
     * Get pending invitations for a user (by email)
     */
    getPendingInvitations: async (email: string): Promise<OrganizationMember[]> => {
        const q = query(
            collection(db, MEMBER_COLLECTION),
            where('email', '==', email),
            where('status', '==', 'invited')
        );
        const snapshot = await getDocs(q);
        return snapshot.docs.map(doc => doc.data() as OrganizationMember);
    },

    /**
     * Accept an invitation
     */
    acceptInvitation: async (invitationId: string, uid: string) => {
        const docRef = doc(db, MEMBER_COLLECTION, invitationId);
        await updateDoc(docRef, {
            uid: uid,
            status: 'active',
            joinedAt: new Date().toISOString()
        });
    },

    /**
     * Reject an invitation
     */
    rejectInvitation: async (invitationId: string) => {
        const docRef = doc(db, MEMBER_COLLECTION, invitationId);
        await updateDoc(docRef, {
            status: 'suspended' // or deleteDoc
        });
    },

    /**
     * Check and Increment Quota
     * calculated: If valid, increments used count.
     */
    checkAndIncrementQuota: async (orgId: string): Promise<boolean> => {
        const orgRef = doc(db, ORG_COLLECTION, orgId);
        // Note: In client SDK, we cannot rely on reading then writing transactionally easily for strict enforcing,
        // but for a smooth UX we check locally first. Ideally done via Cloud Function.

        const orgSnap = await getDoc(orgRef);
        if (!orgSnap.exists()) return false;

        const org = orgSnap.data() as Organization;
        if (org.quota.used >= org.quota.total) {
            return false;
        }

        // Increment
        await updateDoc(orgRef, {
            'quota.used': increment(1),
            updatedAt: new Date().toISOString()
        });
        return true;
    }
};
