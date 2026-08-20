import type { FastifyPluginAsync } from 'fastify';
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, readFile, stat, unlink } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { createHash, randomUUID } from 'node:crypto';
import { AppError } from '../lib/errors.js';

const allowedTypes: Record<string, string> = {
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/heic': 'heic', 'application/pdf': 'pdf'
};

function matchesDeclaredType(buffer: Buffer, mimeType: string): boolean {
  if (mimeType === 'image/jpeg') return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  if (mimeType === 'image/png') return buffer.subarray(0,8).equals(Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]));
  if (mimeType === 'image/webp') return buffer.subarray(0,4).toString() === 'RIFF' && buffer.subarray(8,12).toString() === 'WEBP';
  if (mimeType === 'image/heic') return buffer.subarray(4,8).toString() === 'ftyp' && ['heic','heix','hevc','hevx','mif1'].includes(buffer.subarray(8,12).toString());
  if (mimeType === 'application/pdf') return buffer.subarray(0,5).toString() === '%PDF-';
  return false;
}

export const uploadRoutes: FastifyPluginAsync = async (app) => {
  app.addHook('onRequest', app.authenticate);

  app.post('/', async (request, reply) => {
    const file = await request.file();
    if (!file) throw new AppError(400, 'file_required', 'Dosya bulunamadı.');
    const extension = allowedTypes[file.mimetype];
    if (!extension) throw new AppError(415, 'unsupported_file', 'Bu dosya türü desteklenmiyor.');
    const userDir = join(app.appContext.config.UPLOAD_DIR, request.authUser.id);
    await mkdir(userDir, { recursive: true });
    const key = `${randomUUID()}.${extension}`;
    const path = join(userDir, key);
    const hash = createHash('sha256');
    let size = 0;
    let tooLarge = false;
    file.file.on('data', (chunk: Buffer) => {
      size += chunk.length;
      hash.update(chunk);
      if (size > app.appContext.config.MAX_UPLOAD_BYTES) {
        tooLarge = true;
        file.file.destroy(new Error('file too large'));
      }
    });
    try { await pipeline(file.file, createWriteStream(path, { flags: 'wx', mode: 0o600 })); }
    catch (error:any) {
      await unlink(path).catch(() => undefined);
      if (tooLarge || error?.code === 'FST_REQ_FILE_TOO_LARGE') throw new AppError(413,'file_too_large','Dosya boyutu sınırı aşıyor.');
      throw error;
    }
    const signature = await readFile(path).then(buffer=>buffer.subarray(0,16));
    if (!matchesDeclaredType(signature,file.mimetype)) {
      await unlink(path).catch(()=>undefined);
      throw new AppError(415,'invalid_file_content','Dosya içeriği belirtilen türle eşleşmiyor.');
    }
    const digest = hash.digest('hex');
    await app.appContext.db.query(`insert into uploads(key,owner_id,mime_type,size_bytes,sha256) values($1,$2,$3,$4,$5)`,
      [key,request.authUser.id,file.mimetype,size,digest]);
    return reply.code(201).send({ key, size, sha256: digest, mimeType: file.mimetype });
  });

  app.get('/:key', async (request: any, reply) => {
    const key = basename(String(request.params.key));
    const owned = await app.appContext.db.query(`select u.owner_id,u.mime_type from uploads u left join receipts r on r.image_key=u.key
      where u.key=$2 and (u.owner_id=$1 or r.owner_id=$1 or r.uploaded_by=$1 or exists(select 1 from folder_members fm where fm.user_id=$1 and fm.status='active' and ((fm.folder_type='customer' and fm.folder_id=r.customer_id) or (fm.folder_type='project' and fm.folder_id=r.project_id))))`, [request.authUser.id, key]);
    if (!owned.rowCount) throw new AppError(404, 'not_found', 'Dosya bulunamadı.');
    const path = join(app.appContext.config.UPLOAD_DIR, owned.rows[0].owner_id, key);
    const info = await stat(path).catch(() => null);
    if (!info) throw new AppError(404, 'not_found', 'Dosya bulunamadı.');
    reply.header('Cache-Control', 'private, max-age=300');
    reply.header('X-Content-Type-Options','nosniff');
    reply.type(owned.rows[0].mime_type);
    return reply.send(createReadStream(path));
  });
};
