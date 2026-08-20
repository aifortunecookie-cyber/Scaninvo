import { readdir, readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig } from '../config.js';
import { createDatabase } from '../db.js';

const config = loadConfig();
const db = createDatabase(config.DATABASE_URL,config.DATABASE_SSL_CA);
const here = dirname(fileURLToPath(import.meta.url));
const migrationsDir = join(here, '../../migrations');

await db.query(`create table if not exists schema_migrations(filename text primary key, applied_at timestamptz not null default now())`);
const applied = new Set((await db.query('select filename from schema_migrations')).rows.map((row) => row.filename));
for (const filename of (await readdir(migrationsDir)).filter((name) => name.endsWith('.sql')).sort()) {
  if (applied.has(filename)) continue;
  const sql = await readFile(join(migrationsDir, filename), 'utf8');
  await db.query(sql);
  await db.query('insert into schema_migrations(filename) values($1) on conflict do nothing', [filename]);
  process.stdout.write(`applied ${filename}\n`);
}
await db.end();
