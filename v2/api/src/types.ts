import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { Config } from './config.js';
import type { Database } from './db.js';

export interface AuthUser {
  id: string;
  email: string;
  isAdmin: boolean;
  tokenVersion: number;
}

export interface AppContext {
  config: Config;
  db: Database;
}

declare module 'fastify' {
  interface FastifyInstance {
    appContext: AppContext;
    authenticate: (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
  }

  interface FastifyRequest {
    authUser: AuthUser;
  }
}

declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload: AuthUser;
    user: AuthUser;
  }
}

export type App = FastifyInstance;
