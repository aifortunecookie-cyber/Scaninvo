import { createHash, createHmac, randomBytes, randomUUID } from 'node:crypto';

export const newId = (prefix: string) => `${prefix}_${Date.now()}_${randomUUID().slice(0, 8)}`;
export const randomToken = () => randomBytes(48).toString('base64url');
export const sha256 = (value: string | Buffer) => createHash('sha256').update(value).digest('hex');
export const hmacSha256 = (value: string | Buffer, secret: string) => createHmac('sha256',secret).update(value).digest('hex');
