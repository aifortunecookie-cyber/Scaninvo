import { doc, getDoc, setDoc, updateDoc, arrayUnion } from 'firebase/firestore';
import { db } from './firebase';
import { FolderAccess } from '../types';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { isV2Enabled } from './v2/client';
import { V2DataService } from './v2/data';

const USERS_COLLECTION = 'users';

export const FolderMemberService = {
    /**
     * Invite a user to a folder (customer/project)
     * Creates user doc if doesn't exist, adds folderAccess entry
     */
    inviteMember: async (
        email: string,
        folderId: string,
        folderType: 'customer' | 'project',
        folderName: string,
        invitedBy: string,
        invitedByEmail: string,
        inviterName?: string,
        language: string = 'tr',
        role: 'viewer' | 'uploader' | 'admin' = 'uploader'
    ): Promise<void> => {
        if(isV2Enabled){await V2DataService.inviteFolderMember(folderType,folderId,email,role,inviterName || invitedByEmail,language);return;}
        const userDocRef = doc(db, USERS_COLLECTION, email);
        const userDoc = await getDoc(userDocRef);

        const folderAccess: FolderAccess = {
            folderId,
            folderType,
            folderName,
            invitedBy,
            invitedByEmail,
            role,
            invitedAt: new Date().toISOString(),
            status: 'invited'
        };

        if (userDoc.exists()) {
            // User exists - add to their folderAccess array
            await updateDoc(userDocRef, {
                'profile.folderAccess': arrayUnion(folderAccess)
            });
        } else {
            // User doesn't exist - create minimal doc with invitation
            await setDoc(userDocRef, {
                profile: {
                    email,
                    displayName: email.split('@')[0],
                    createdAt: new Date().toISOString(),
                    lastLoginAt: '',
                    providerIds: [],
                    folderAccess: [folderAccess]
                },
                membership: {
                    tier: 'free',
                    status: 'pending',
                    platform: 'web',
                    lastUpdated: new Date().toISOString()
                },
                settings: {
                    language: 'auto',
                    currency: 'TRY',
                    theme: 'dark'
                },
                receipts: [],
                monthlyBudget: 0
            });
        }

        // Add to Folder's members list (Customer or Project) to show as "Pending"
        const folderDocRef = doc(db, USERS_COLLECTION, invitedByEmail, `${folderType}s`, folderId);

        await updateDoc(folderDocRef, {
            members: arrayUnion({
                uid: null, // UID might not be known yet if new user
                email,
                role,
                status: 'invited',
                invitedAt: new Date().toISOString()
            })
        });

        // Send invitation email via Cloud Function
        try {
            const functions = getFunctions();
            const sendEmail = httpsCallable(functions, 'sendInvitationEmail');
            await sendEmail({
                email,
                inviterName: inviterName || invitedByEmail,
                inviterEmail: invitedByEmail,
                orgName: folderName,
                language
            });
        } catch (error) {
            console.error('Email send failed:', error);
        }
    },

    /**
     * Get folders user has access to (for member view)
     */
    getUserFolderAccess: async (email: string): Promise<FolderAccess[]> => {
        const userDocRef = doc(db, USERS_COLLECTION, email);
        const userDoc = await getDoc(userDocRef);

        if (!userDoc.exists()) return [];

        const data = userDoc.data();
        return data?.profile?.folderAccess || [];
    },

    /**
     * Accept invitation - update status to active
     */
    acceptInvitation: async (email: string, folderId: string): Promise<void> => {
        const userDocRef = doc(db, USERS_COLLECTION, email);
        const userDoc = await getDoc(userDocRef);

        if (!userDoc.exists()) return;

        const data = userDoc.data();
        const folderAccess = data?.profile?.folderAccess || [];

        const updatedAccess = folderAccess.map((access: FolderAccess) => {
            if (access.folderId === folderId && access.status === 'invited') {
                return { ...access, status: 'active' };
            }
            return access;
        });

        await updateDoc(userDocRef, {
            'profile.folderAccess': updatedAccess
        });
    },

    /**
     * Remove member from folder
     */
    removeMember: async (email: string, folderId: string, folderType?: 'customer' | 'project'): Promise<void> => {
        if(isV2Enabled){if(!folderType)throw new Error('V2 klasör türü gerekli.');await V2DataService.removeFolderMember(folderType,folderId,email);return;}
        const userDocRef = doc(db, USERS_COLLECTION, email);
        const userDoc = await getDoc(userDocRef);

        if (!userDoc.exists()) return;

        const data = userDoc.data();
        const folderAccess = data?.profile?.folderAccess || [];

        const updatedAccess = folderAccess.filter(
            (access: FolderAccess) => access.folderId !== folderId
        );

        await updateDoc(userDocRef, {
            'profile.folderAccess': updatedAccess
        });
    },

    /**
     * Update member role in folder
     */
    updateMemberRole: async (email: string, folderId: string, folderType: 'customer' | 'project', ownerEmail: string, newRole: 'viewer' | 'uploader' | 'admin'): Promise<void> => {
        if(isV2Enabled){await V2DataService.updateFolderMemberRole(folderType,folderId,email,newRole);return;}
        // 1. Update in member's profile
        const userDocRef = doc(db, USERS_COLLECTION, email);
        const userDoc = await getDoc(userDocRef);

        if (userDoc.exists()) {
            const data = userDoc.data();
            const folderAccess = data?.profile?.folderAccess || [];
            
            const updatedAccess = folderAccess.map((access: FolderAccess) => {
                if (access.folderId === folderId) {
                    return { ...access, role: newRole };
                }
                return access;
            });

            await updateDoc(userDocRef, {
                'profile.folderAccess': updatedAccess
            });
        }

        // 2. Update in owner's folder members list
        const folderDocRef = doc(db, USERS_COLLECTION, ownerEmail, `${folderType}s`, folderId);
        const folderDoc = await getDoc(folderDocRef);

        if (folderDoc.exists()) {
            const data = folderDoc.data();
            const members = data?.members || [];
            
            const updatedMembers = members.map((member: any) => {
                if (member.email === email) {
                    return { ...member, role: newRole };
                }
                return member;
            });

            await updateDoc(folderDocRef, {
                members: updatedMembers
            });
        }
    }
};
