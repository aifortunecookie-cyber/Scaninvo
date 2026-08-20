import { buildApp } from './app.js';
import { loadConfig } from './config.js';
import { createDatabase } from './db.js';

const config = loadConfig();
const db = createDatabase(config.DATABASE_URL,config.DATABASE_SSL_CA);
const app = await buildApp(config, db);

const shutdown = async (signal: string) => {
  app.log.info({ signal }, 'shutdown requested');
  await app.close();
  process.exit(0);
};
process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));

await app.listen({ host: config.HOST, port: config.PORT });
