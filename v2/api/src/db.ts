import pg from 'pg';

const { Pool } = pg;

export type Database = pg.Pool;

export function createDatabase(connectionString: string, sslCa?: string): Database {
  return new Pool({
    connectionString,
    max: 20,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
    application_name: 'scaninvo-v2-api',
    ssl: connectionString.includes('sslmode=require') ? { rejectUnauthorized: true, ca: sslCa?.replace(/\\n/g,'\n') } : undefined
  });
}

export async function transaction<T>(db: Database, work: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await db.connect();
  try {
    await client.query('begin');
    const result = await work(client);
    await client.query('commit');
    return result;
  } catch (error) {
    await client.query('rollback');
    throw error;
  } finally {
    client.release();
  }
}
