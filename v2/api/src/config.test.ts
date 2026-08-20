import { describe, expect, it } from 'vitest';
import { loadConfig } from './config.js';

const base = {
  DATABASE_URL: 'postgres://scaninvo:test@localhost:5432/scaninvo',
  JWT_SECRET: 'a'.repeat(32),
  JWT_REFRESH_SECRET: 'b'.repeat(32)
};

describe('loadConfig', () => {
  it('parses defaults and comma separated CORS origins', () => {
    const config = loadConfig({ ...base, CORS_ORIGINS: 'https://app.scaninvo.com, http://localhost:5173' });
    expect(config.PORT).toBe(8080);
    expect(config.corsOrigins).toEqual(['https://app.scaninvo.com', 'http://localhost:5173']);
    expect(config.LOCAL_AUTH_ENABLED).toBe(false);
  });

  it('rejects weak signing secrets', () => {
    expect(() => loadConfig({ ...base, JWT_SECRET: 'weak' })).toThrow();
  });
});
