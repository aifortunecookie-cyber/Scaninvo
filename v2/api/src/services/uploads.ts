import { unlink } from 'node:fs/promises';
import { join } from 'node:path';
import type { Config } from '../config.js';
import type { Database } from '../db.js';

export async function cleanupUploadIfUnused(config: Config, db: Database, key: string | null | undefined): Promise<void> {
  if (!key) return;
  const removed=await db.query(`delete from uploads u where key=$1 and not exists(select 1 from receipts r where r.image_key=u.key) returning owner_id,key`,[key]);
  if (removed.rows[0]) await unlink(join(config.UPLOAD_DIR,removed.rows[0].owner_id,removed.rows[0].key)).catch(()=>undefined);
}
