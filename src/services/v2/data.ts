import type { AppSettings, Customer, Project, Receipt, UserData } from '../../types';
import { v2DownloadUrl, v2Request } from './client';

async function hydrateReceiptImage(receipt: Receipt): Promise<Receipt> {
  if (!receipt.image_url) return receipt;
  try { return { ...receipt, imageStorageKey: receipt.image_url, image_url: await v2DownloadUrl(receipt.image_url) }; }
  catch { return receipt; }
}

export const V2DataService = {
  bootstrap: () => v2Request<Pick<UserData,'profile'|'settings'|'membership'|'monthlyBudget'|'adRewardQuota'|'aiUsage'>>('/v2/me/bootstrap'),
  listReceipts: async (query = '') => Promise.all((await v2Request<{data:Receipt[];nextCursor:string|null}>(`/v2/receipts${query}`)).data.map(hydrateReceiptImage)),
  listSharedReceipts: async (type:'customer'|'project',id:string) => Promise.all((await v2Request<Receipt[]>(`/v2/receipts/shared/${type}/${encodeURIComponent(id)}`)).map(hydrateReceiptImage)),
  addReceipt: async (receipt: Receipt) => hydrateReceiptImage(await v2Request<Receipt>('/v2/receipts', { method:'POST', body:JSON.stringify(receipt), headers:{'Idempotency-Key':receipt.id || crypto.randomUUID()} })),
  updateReceipt: async (receipt: Receipt) => hydrateReceiptImage(await v2Request<Receipt>(`/v2/receipts/${encodeURIComponent(receipt.id)}`, { method:'PUT', body:JSON.stringify({ ...receipt, image_url: receipt.imageStorageKey || receipt.image_url }) })),
  deleteReceipt: (id: string) => v2Request<void>(`/v2/receipts/${encodeURIComponent(id)}`, { method:'DELETE' }),
  updateSettings: (settings: Partial<AppSettings> & {monthlyBudget?:number}) => v2Request('/v2/me/settings', { method:'PATCH', body:JSON.stringify(settings) }),
  updateProfile: (profile: Record<string,unknown>) => v2Request('/v2/me/profile', { method:'PATCH', body:JSON.stringify(profile) }),
  listCustomers: () => v2Request<Customer[]>('/v2/folders/customers'),
  addCustomer: (customer: Omit<Customer,'id'|'createdAt'>) => v2Request<Customer>('/v2/folders/customers',{method:'POST',body:JSON.stringify(customer)}),
  updateCustomer: (customer: Customer) => v2Request<Customer>(`/v2/folders/customers/${encodeURIComponent(customer.id)}`,{method:'PUT',body:JSON.stringify(customer)}),
  deleteCustomer: (id:string) => v2Request<void>(`/v2/folders/customers/${encodeURIComponent(id)}`,{method:'DELETE'}),
  listProjects: () => v2Request<Project[]>('/v2/folders/projects'),
  addProject: (project: Omit<Project,'id'|'createdAt'>) => v2Request<Project>('/v2/folders/projects',{method:'POST',body:JSON.stringify(project)}),
  updateProject: (project: Project) => v2Request<Project>(`/v2/folders/projects/${encodeURIComponent(project.id)}`,{method:'PUT',body:JSON.stringify(project)}),
  deleteProject: (id:string) => v2Request<void>(`/v2/folders/projects/${encodeURIComponent(id)}`,{method:'DELETE'}),
  inviteFolderMember: (type:'customer'|'project',id:string,email:string,role:string,inviterName?:string,language?:string) => v2Request(`/v2/folders/${type}/${encodeURIComponent(id)}/invitations`,{method:'POST',body:JSON.stringify({email,role,inviterName,language})}),
  updateFolderMemberRole: (type:'customer'|'project',id:string,email:string,role:string) => v2Request(`/v2/folders/${type}/${encodeURIComponent(id)}/members/${encodeURIComponent(email)}`,{method:'PATCH',body:JSON.stringify({role})}),
  removeFolderMember: (type:'customer'|'project',id:string,email:string) => v2Request<void>(`/v2/folders/${type}/${encodeURIComponent(id)}/members/${encodeURIComponent(email)}`,{method:'DELETE'}),
  exportAccount: () => v2Request<Record<string,unknown>>('/v2/account/export'),
  claimAdReward: (eventId:string) => v2Request<{ads_watched:number;extra_scans:number}>('/v2/rewards/claim',{method:'POST',body:JSON.stringify({eventId})}),
  syncMembership: () => v2Request<{synced:boolean;membership?:any}>('/v2/me/membership/sync',{method:'POST'}),
  listAnalyses: () => v2Request<any[]>('/v2/analyses')
};
