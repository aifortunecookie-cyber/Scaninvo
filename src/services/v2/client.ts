import { auth } from '../firebase';

const baseUrl = (import.meta.env.VITE_V2_API_URL || '').replace(/\/$/, '');
export const isV2Enabled = import.meta.env.VITE_DATA_PROVIDER === 'v2' && Boolean(baseUrl);

type Session = { accessToken: string; refreshToken: string; expiresAt: number };
const sessionKey = 'scaninvo_v2_session';
let memorySession: Session | null = null;
let refreshPromise: Promise<Session> | null = null;
const imageUrls=new Map<string,Promise<string>>();
const objectUrls=new Set<string>();

function loadSession(): Session | null {
  if (memorySession) return memorySession;
  try { memorySession = JSON.parse(localStorage.getItem(sessionKey) || 'null'); } catch { memorySession = null; }
  return memorySession;
}

function saveSession(payload: { accessToken: string; refreshToken: string; expiresIn: number }): Session {
  memorySession = { accessToken: payload.accessToken, refreshToken: payload.refreshToken, expiresAt: Date.now() + payload.expiresIn * 1000 };
  localStorage.setItem(sessionKey, JSON.stringify(memorySession));
  return memorySession;
}

async function raw<T>(path: string, init: RequestInit = {}): Promise<T> {
  const contentHeaders = init.body ? { 'Content-Type': 'application/json' } : {};
  const response = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers: { ...contentHeaders, 'X-Scaninvo-Client': 'mobile-v2', ...init.headers },
    signal: init.signal ?? AbortSignal.timeout(120_000)
  });
  if (!response.ok) {
    const error = await response.json().catch(() => ({ message: `HTTP ${response.status}` }));
    throw Object.assign(new Error(error.message || 'V2 API isteği başarısız.'), { status: response.status, code: error.code, details: error.details });
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

async function exchangeFirebaseSession(): Promise<Session> {
  const user = auth.currentUser;
  if (!user) throw new Error('V2 oturumu için kullanıcı girişi gerekli.');
  const idToken = await user.getIdToken();
  const result = await raw<{ accessToken: string; refreshToken: string; expiresIn: number }>('/v2/auth/firebase/exchange', {
    method: 'POST', body: JSON.stringify({ idToken })
  });
  return saveSession(result);
}

async function ensureSession(): Promise<Session> {
  const session = loadSession();
  if (!session) return exchangeFirebaseSession();
  if (session.expiresAt - Date.now() > 60_000) return session;
  if (!refreshPromise) {
    refreshPromise = raw<{ accessToken: string; refreshToken: string; expiresIn: number }>('/v2/auth/refresh', {
      method: 'POST', body: JSON.stringify({ refreshToken: session.refreshToken })
    }).then(saveSession).catch(async () => {
      localStorage.removeItem(sessionKey); memorySession = null;
      return exchangeFirebaseSession();
    }).finally(() => { refreshPromise = null; });
  }
  return refreshPromise;
}

export async function v2Request<T>(path: string, init: RequestInit = {}): Promise<T> {
  if (!isV2Enabled) throw new Error('V2 veri sağlayıcısı etkin değil.');
  const session = await ensureSession();
  try {
    return await raw<T>(path, { ...init, headers: { Authorization: `Bearer ${session.accessToken}`, ...init.headers } });
  } catch (error: any) {
    if (error.status !== 401) throw error;
    memorySession = null; localStorage.removeItem(sessionKey);
    const renewed = await ensureSession();
    return raw<T>(path, { ...init, headers: { Authorization: `Bearer ${renewed.accessToken}`, ...init.headers } });
  }
}

export async function v2Upload(file: Blob, filename: string): Promise<{key:string;size:number;sha256:string;mimeType:string}> {
  if (!isV2Enabled) throw new Error('V2 veri sağlayıcısı etkin değil.');
  const session = await ensureSession();
  const form = new FormData(); form.append('file', file, filename);
  const response = await fetch(`${baseUrl}/v2/uploads`, {
    method:'POST', body:form, headers:{Authorization:`Bearer ${session.accessToken}`}, signal:AbortSignal.timeout(120_000)
  });
  if(!response.ok){const error=await response.json().catch(()=>({message:`HTTP ${response.status}`}));throw Object.assign(new Error(error.message),error);}
  return response.json();
}

export async function v2DownloadUrl(key: string): Promise<string> {
  if (!key || /^https?:\/\//i.test(key) || key.startsWith('blob:')) return key;
  const cached=imageUrls.get(key);if(cached)return cached;
  const download=(async()=>{const session = await ensureSession();
    const response = await fetch(`${baseUrl}/v2/uploads/${encodeURIComponent(key)}`, {
      headers:{Authorization:`Bearer ${session.accessToken}`}, signal:AbortSignal.timeout(30_000)
    });
    if(!response.ok) throw new Error('Fiş görseli indirilemedi.');
    const url=URL.createObjectURL(await response.blob());objectUrls.add(url);return url;})();
  imageUrls.set(key,download);download.catch(()=>imageUrls.delete(key));return download;
}

export function clearV2Session() { memorySession = null; localStorage.removeItem(sessionKey); imageUrls.clear();for(const url of objectUrls)URL.revokeObjectURL(url);objectUrls.clear(); }
