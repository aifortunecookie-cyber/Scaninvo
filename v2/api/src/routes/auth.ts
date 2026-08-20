import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { parse } from '../lib/validation.js';
import { authenticatePassword, createUser, issueSession, rotateRefreshToken } from '../services/auth.js';
import { hmacSha256 } from '../lib/ids.js';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { AppError } from '../lib/errors.js';
import { transaction } from '../db.js';

const credentialsSchema = z.object({ email: z.email(), password: z.string().min(8).max(128) });

export const authRoutes: FastifyPluginAsync = async (app) => {
  app.post('/register', { config: { rateLimit: { max: 10, timeWindow: '1 hour' } } }, async (request, reply) => {
    if(!app.appContext.config.LOCAL_AUTH_ENABLED)throw new AppError(404,'not_found','Yerel kayıt etkin değil.');
    const body = parse(credentialsSchema.extend({ displayName: z.string().min(2).max(120) }), request.body);
    const user = await createUser(app.appContext.db, body);
    return reply.code(201).send(await issueSession(app, user, request));
  });

  app.post('/login', { config: { rateLimit: { max: 10, timeWindow: '15 minutes' } } }, async (request) => {
    if(!app.appContext.config.LOCAL_AUTH_ENABLED)throw new AppError(404,'not_found','Yerel giriş etkin değil.');
    const body = parse(credentialsSchema, request.body);
    const user = await authenticatePassword(app.appContext.db, body.email, body.password);
    return issueSession(app, user, request);
  });

  app.post('/refresh', async (request) => {
    const { refreshToken } = parse(z.object({ refreshToken: z.string().min(32) }), request.body);
    return rotateRefreshToken(app, refreshToken, request);
  });

  app.post('/firebase/exchange', { config: { rateLimit: { max: 30, timeWindow: '15 minutes' } } }, async (request) => {
    const { idToken } = parse(z.object({ idToken: z.string().min(100) }), request.body);
    const projectId = app.appContext.config.FIREBASE_PROJECT_ID;
    if (!projectId) throw new AppError(503, 'firebase_bridge_disabled', 'Firebase geçiş köprüsü etkin değil.');
    const keys = createRemoteJWKSet(new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'));
    const { payload: decoded } = await jwtVerify(idToken, keys, {
      issuer: `https://securetoken.google.com/${projectId}`,
      audience: projectId,
      algorithms: ['RS256']
    });
    const email = typeof decoded.email === 'string' ? decoded.email : undefined;
    const uid = decoded.sub;
    if (!email || !uid) throw new AppError(400, 'email_required', 'Kimlik sağlayıcısı e-posta döndürmedi.');
    if (decoded.email_verified !== true) throw new AppError(403,'email_not_verified','V2 geçişi için e-posta adresinizi doğrulayın.');
    const user = await transaction(app.appContext.db, async (client) => {
      const existing=await client.query('select legacy_uid,password_hash from users where email=$1 for update',[email.toLowerCase()]);
      if(existing.rows[0]?.password_hash&&!existing.rows[0]?.legacy_uid)throw new AppError(409,'account_link_required','Bu e-posta için güvenli hesap bağlama işlemi gerekli.');
      if(existing.rows[0]?.legacy_uid&&existing.rows[0].legacy_uid!==uid)throw new AppError(409,'identity_conflict','Bu e-posta başka bir kimliğe bağlı.');
      const result = await client.query(
        `insert into users(legacy_uid,email,display_name,email_verified,photo_url,is_admin)
         values($1,$2,$3,$4,$5,$6)
         on conflict(email) do update set legacy_uid=coalesce(users.legacy_uid,excluded.legacy_uid),
         email_verified=users.email_verified or excluded.email_verified,photo_url=coalesce(users.photo_url,excluded.photo_url),
         is_admin=users.is_admin or excluded.is_admin,updated_at=now()
         returning id,email,display_name,is_admin,token_version`,
        [uid, email.toLowerCase(), decoded.name ?? email.split('@')[0], Boolean(decoded.email_verified), decoded.picture ?? null, app.appContext.config.adminEmails.includes(email.toLowerCase())]
      );
      await client.query('insert into user_settings(user_id) values($1) on conflict do nothing', [result.rows[0].id]);
      await client.query('insert into memberships(user_id) values($1) on conflict do nothing', [result.rows[0].id]);
      await client.query(
        `insert into auth_identities(user_id,provider,provider_subject,provider_email) values($1,'firebase',$2,$3)
        on conflict(provider,provider_subject) do nothing`, [result.rows[0].id, uid, email]
      );
      return result.rows[0];
    });
    return issueSession(app, user, request);
  });

  app.post('/logout', async (request, reply) => {
    const { refreshToken } = parse(z.object({ refreshToken: z.string().min(32) }), request.body);
    await app.appContext.db.query('update refresh_tokens set revoked_at = now() where token_hash = $1 and revoked_at is null', [hmacSha256(refreshToken,app.appContext.config.JWT_REFRESH_SECRET)]);
    return reply.code(204).send();
  });
};
