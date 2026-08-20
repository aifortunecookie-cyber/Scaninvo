import Fastify from 'fastify';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import jwt from '@fastify/jwt';
import multipart from '@fastify/multipart';
import rateLimit from '@fastify/rate-limit';
import type { Config } from './config.js';
import type { Database } from './db.js';
import { AppError } from './lib/errors.js';
import { authRoutes } from './routes/auth.js';
import { meRoutes } from './routes/me.js';
import { receiptRoutes } from './routes/receipts.js';
import { ocrRoutes } from './routes/ocr.js';
import { uploadRoutes } from './routes/uploads.js';
import { folderRoutes } from './routes/folders.js';
import { organizationRoutes } from './routes/organizations.js';
import { analysisRoutes } from './routes/analyses.js';
import { accountRoutes } from './routes/account.js';
import { adminRoutes } from './routes/admin.js';
import { rewardRoutes } from './routes/rewards.js';

export async function buildApp(config: Config, db: Database) {
  const app = Fastify({
    logger: { level: config.NODE_ENV === 'production' ? 'info' : 'debug', redact: ['req.headers.authorization','body.password','body.refreshToken','body.idToken','body.firebaseIdToken','body.imageBase64'] },
    trustProxy: true,
    bodyLimit: config.MAX_UPLOAD_BYTES * 2
  });
  app.decorate('appContext', { config, db });
  await app.register(helmet, { contentSecurityPolicy: false });
  await app.register(cors, {
    origin(origin, callback) {
      if (!origin || config.corsOrigins.includes(origin)) return callback(null, true);
      callback(new Error('Origin not allowed'), false);
    }, credentials: true
  });
  await app.register(rateLimit, { max: 120, timeWindow: '1 minute' });
  await app.register(jwt, { secret: config.JWT_SECRET });
  await app.register(multipart, { limits: { fileSize: config.MAX_UPLOAD_BYTES, files: 1 } });

  app.decorate('authenticate', async function authenticate(request) {
    await request.jwtVerify();
    const tokenUser = request.user;
    const result = await db.query('select token_version,deleted_at from users where id=$1', [tokenUser.id]);
    if (!result.rows[0] || result.rows[0].deleted_at || Number(result.rows[0].token_version) !== tokenUser.tokenVersion) {
      throw new AppError(401, 'session_revoked', 'Oturum geçersiz veya sonlandırılmış.');
    }
    request.authUser = tokenUser;
  });

  app.get('/health', async () => ({ status: 'ok', version: '2.0.0', time: new Date().toISOString() }));
  app.get('/ready', async (_request, reply) => {
    try { await db.query('select 1'); return { status: 'ready' }; }
    catch { return reply.code(503).send({ status: 'not_ready' }); }
  });

  await app.register(authRoutes, { prefix: '/v2/auth' });
  await app.register(meRoutes, { prefix: '/v2/me' });
  await app.register(receiptRoutes, { prefix: '/v2/receipts' });
  await app.register(ocrRoutes, { prefix: '/v2/ocr' });
  await app.register(uploadRoutes, { prefix: '/v2/uploads' });
  await app.register(folderRoutes, { prefix: '/v2/folders' });
  await app.register(organizationRoutes, { prefix: '/v2/organizations' });
  await app.register(analysisRoutes, { prefix: '/v2/analyses' });
  await app.register(accountRoutes, { prefix: '/v2/account' });
  await app.register(adminRoutes, { prefix: '/v2/admin' });
  await app.register(rewardRoutes, { prefix: '/v2/rewards' });

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof AppError) return reply.code(error.statusCode).send({ code: error.code, message: error.message, details: error.details });
    if ((error as any).validation) return reply.code(400).send({ code: 'validation_error', message: 'Gönderilen veri geçersiz.' });
    if ((error as any).code === 'FST_REQ_FILE_TOO_LARGE') return reply.code(413).send({ code:'file_too_large',message:'Dosya boyutu sınırı aşıyor.' });
    if ((error as any).code === '23505') return reply.code(409).send({ code: 'conflict', message: 'Bu kayıt zaten mevcut.' });
    request.log.error(error);
    return reply.code(500).send({ code: 'internal_error', message: 'Beklenmeyen bir sunucu hatası oluştu.' });
  });

  app.addHook('onClose', async () => { await db.end(); });
  return app;
}
