import 'dotenv/config';
import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  HOST: z.string().default('0.0.0.0'),
  PORT: z.coerce.number().int().positive().default(8080),
  DATABASE_URL: z.string().min(1),
  DATABASE_SSL_CA: z.string().optional(),
  JWT_SECRET: z.string().min(32),
  JWT_REFRESH_SECRET: z.string().min(32),
  LOCAL_AUTH_ENABLED: z.string().default('false').transform((value) => value === 'true'),
  CORS_ORIGINS: z.string().default('http://localhost:5173'),
  GEMINI_API_KEY: z.string().optional(),
  OCR_PROVIDER: z.enum(['gemini']).default('gemini'),
  OCR_MODEL: z.string().default('gemini-2.5-flash'),
  UPLOAD_DIR: z.string().default('./data/uploads'),
  MAX_UPLOAD_BYTES: z.coerce.number().int().positive().default(12 * 1024 * 1024),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().positive().default(465),
  SMTP_SECURE: z.string().default('true').transform((value) => value === 'true'),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  SMTP_FROM: z.string().optional(),
  APP_URL: z.string().url().default('https://app.scaninvo.com'),
  FIREBASE_PROJECT_ID: z.string().optional(),
  REVENUECAT_SECRET_KEY: z.string().optional(),
  ADMOB_SSV_ENABLED: z.string().default('false').transform((value) => value === 'true'),
  ADMOB_REWARDED_AD_UNITS: z.string().default(''),
  ADMIN_EMAILS: z.string().default('')
});

export type Config = z.infer<typeof schema> & { corsOrigins: string[]; adminEmails: string[]; admobRewardedAdUnits:string[] };

export function loadConfig(environment: NodeJS.ProcessEnv = process.env): Config {
  const parsed = schema.parse(environment);
  return {
    ...parsed,
    corsOrigins: parsed.CORS_ORIGINS.split(',').map((origin) => origin.trim()).filter(Boolean),
    adminEmails: parsed.ADMIN_EMAILS.split(',').map((email) => email.trim().toLowerCase()).filter(Boolean),
    admobRewardedAdUnits:parsed.ADMOB_REWARDED_AD_UNITS.split(',').map(value=>value.trim()).filter(Boolean)
  };
}
