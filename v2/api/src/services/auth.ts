import { hash, verify } from '@node-rs/argon2';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { Database } from '../db.js';
import { transaction } from '../db.js';
import { AppError, conflict } from '../lib/errors.js';
import { hmacSha256, randomToken } from '../lib/ids.js';
import type { AuthUser } from '../types.js';

const passwordOptions = { memoryCost: 19_456, timeCost: 2, parallelism: 1 };

export async function createUser(db: Database, input: { email: string; password: string; displayName: string }) {
  const email = input.email.trim().toLowerCase();
  const passwordHash = await hash(input.password, passwordOptions);
  try {
    return await transaction(db, async (client) => {
      const userResult = await client.query(
        `insert into users(email, password_hash, display_name)
         values ($1, $2, $3)
         returning id, email, display_name, is_admin, token_version`,
        [email, passwordHash, input.displayName.trim()]
      );
      const user = userResult.rows[0];
      await client.query('insert into user_settings(user_id) values ($1)', [user.id]);
      await client.query('insert into memberships(user_id) values ($1)', [user.id]);
      return user;
    });
  } catch (error: any) {
    if (error?.code === '23505') throw conflict('Bu e-posta adresi zaten kayıtlı.');
    throw error;
  }
}

export async function authenticatePassword(db: Database, emailInput: string, password: string) {
  const result = await db.query(
    `select id, email, display_name, password_hash, is_admin, token_version
       from users where email = $1 and deleted_at is null`,
    [emailInput.trim().toLowerCase()]
  );
  const user = result.rows[0];
  if (!user?.password_hash || !(await verify(user.password_hash, password))) {
    throw new AppError(401, 'invalid_credentials', 'E-posta veya şifre hatalı.');
  }
  return user;
}

export async function issueSession(app: FastifyInstance, user: any, request: FastifyRequest) {
  const payload: AuthUser = {
    id: user.id,
    email: user.email,
    isAdmin: Boolean(user.is_admin),
    tokenVersion: Number(user.token_version)
  };
  const accessToken = app.jwt.sign(payload, { expiresIn: '15m' });
  const refreshToken = randomToken();
  const familyId = crypto.randomUUID();
  await app.appContext.db.query(
    `insert into refresh_tokens(user_id, token_hash, family_id, expires_at, user_agent, ip)
     values ($1, $2, $3, now() + interval '30 days', $4, $5)`,
    [user.id, hmacSha256(refreshToken,app.appContext.config.JWT_REFRESH_SECRET), familyId, request.headers['user-agent'] ?? null, request.ip]
  );
  return { accessToken, refreshToken, expiresIn: 900, user: payload };
}

export async function rotateRefreshToken(app: FastifyInstance, token: string, request: FastifyRequest) {
  const outcome = await transaction(app.appContext.db, async (client) => {
    const result = await client.query(
      `select rt.*, u.email, u.is_admin, u.token_version
       from refresh_tokens rt join users u on u.id = rt.user_id
       where rt.token_hash = $1 for update`,
      [hmacSha256(token,app.appContext.config.JWT_REFRESH_SECRET)]
    );
    const current = result.rows[0];
    if (!current || current.expires_at < new Date()) {
      throw new AppError(401, 'invalid_refresh_token', 'Oturum yenileme anahtarı geçersiz.');
    }
    if (current.revoked_at) {
      await client.query('update refresh_tokens set revoked_at = now() where family_id = $1 and revoked_at is null', [current.family_id]);
      return { reused: true as const };
    }
    const nextToken = randomToken();
    const nextResult = await client.query(
      `insert into refresh_tokens(user_id, token_hash, family_id, expires_at, user_agent, ip)
       values ($1, $2, $3, now() + interval '30 days', $4, $5) returning id`,
      [current.user_id, hmacSha256(nextToken,app.appContext.config.JWT_REFRESH_SECRET), current.family_id, request.headers['user-agent'] ?? null, request.ip]
    );
    await client.query('update refresh_tokens set revoked_at = now(), replaced_by = $2 where id = $1', [current.id, nextResult.rows[0].id]);
    const payload: AuthUser = {
      id: current.user_id,
      email: current.email,
      isAdmin: Boolean(current.is_admin),
      tokenVersion: Number(current.token_version)
    };
    return { reused: false as const, accessToken: app.jwt.sign(payload, { expiresIn: '15m' }), refreshToken: nextToken, expiresIn: 900 };
  });
  if (outcome.reused) throw new AppError(401, 'refresh_token_reuse', 'Oturum güvenlik nedeniyle sonlandırıldı.');
  return { accessToken: outcome.accessToken, refreshToken: outcome.refreshToken, expiresIn: outcome.expiresIn };
}
