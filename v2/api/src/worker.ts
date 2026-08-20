import { readFile, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { loadConfig } from './config.js';
import { createDatabase, transaction } from './db.js';
import { createOcrProvider } from './services/ocr/index.js';

const config=loadConfig();const db=createDatabase(config.DATABASE_URL,config.DATABASE_SSL_CA);const workerId=`${process.pid}-${crypto.randomUUID()}`;
let stopping=false;process.on('SIGTERM',()=>{stopping=true;});process.on('SIGINT',()=>{stopping=true;});
let lastMaintenance=0;

async function runMaintenance(){
  await db.query(`delete from audit_logs where event_type='ocr.started' and created_at<now()-interval '15 minutes'`);
  await db.query(`update jobs set
    status=case when attempts>=max_attempts then 'failed'::job_status else 'queued'::job_status end,
    last_error=left(concat_ws(' | ',last_error,'Worker kilidi zaman aşımına uğradı.'),2000),
    available_at=now(),locked_at=null,locked_by=null,updated_at=now()
    where status='processing' and locked_at<now()-interval '5 minutes'`);
  const expired=await db.query(`delete from receipts r using memberships m where r.owner_id=m.user_id and m.tier='free' and r.created_at<date_trunc('month',now()) returning r.image_key`);
  for(const receipt of expired.rows){
    if(!receipt.image_key)continue;
    const removed=await db.query(`delete from uploads u where key=$1 and not exists(select 1 from receipts r where r.image_key=u.key) returning owner_id,key`,[receipt.image_key]);
    if(removed.rows[0])await unlink(join(config.UPLOAD_DIR,removed.rows[0].owner_id,removed.rows[0].key)).catch(()=>undefined);
  }
  const stale=await db.query(`select key,owner_id from uploads where attached_at is null and created_at<now()-interval '24 hours' limit 500`);
  for(const upload of stale.rows){
    await unlink(join(config.UPLOAD_DIR,upload.owner_id,upload.key)).catch(()=>undefined);
    await db.query('delete from uploads where key=$1 and attached_at is null',[upload.key]);
  }
  await db.query(`delete from idempotency_keys where expires_at<now()`);
  await db.query(`delete from refresh_tokens where expires_at<now()-interval '7 days' or revoked_at<now()-interval '30 days'`);
}

async function claim(){return transaction(db,async(client)=>{
  const r=await client.query(`select * from jobs where kind='ocr' and status in('queued','failed') and available_at<=now() and attempts<max_attempts
    order by created_at for update skip locked limit 1`);if(!r.rows[0])return null;
  await client.query(`update jobs set status='processing',attempts=attempts+1,locked_at=now(),locked_by=$2,updated_at=now() where id=$1`,[r.rows[0].id,workerId]);return r.rows[0];
});}
while(!stopping){
  if(Date.now()-lastMaintenance>3_600_000){await runMaintenance();lastMaintenance=Date.now();}
  const job=await claim();if(!job){await new Promise(r=>setTimeout(r,1000));continue;}
  try{
    const p=job.payload;const image=await readFile(join(config.UPLOAD_DIR,job.owner_id,p.imageKey));
    const provider=createOcrProvider(config);const result=await provider.analyze({imageBase64:image.toString('base64'),mimeType:p.mimeType,language:p.language,prompt:p.prompt});
    await db.query(`update jobs set status='completed',result=$2,locked_at=null,locked_by=null,updated_at=now() where id=$1`,[job.id,JSON.stringify(result)]);
  }catch(error:any){
    await db.query(`update jobs set status=case when attempts>=max_attempts then 'failed'::job_status else 'queued'::job_status end,
      last_error=$2,available_at=now()+(interval '10 seconds'*greatest(attempts,1)),locked_at=null,locked_by=null,updated_at=now() where id=$1`,[job.id,String(error?.message||error).slice(0,2000)]);
  }
}
await db.end();
