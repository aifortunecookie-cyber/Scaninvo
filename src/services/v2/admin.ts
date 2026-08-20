import { v2Request } from './client';

export const V2AdminService={
  stats:()=>v2Request<any>('/v2/admin/stats'),
  users:()=>v2Request<any[]>('/v2/admin/users?limit=200'),
  updateMembership:(id:string,membership:any)=>v2Request(`/v2/admin/users/${encodeURIComponent(id)}/membership`,{method:'PATCH',body:JSON.stringify(membership)}),
  receipts:()=>v2Request<any[]>('/v2/admin/receipts?limit=50'),
  deleteReceipt:(id:string)=>v2Request<void>(`/v2/admin/receipts/${encodeURIComponent(id)}`,{method:'DELETE'}),
  logs:()=>v2Request<any[]>('/v2/admin/logs?limit=50')
};
