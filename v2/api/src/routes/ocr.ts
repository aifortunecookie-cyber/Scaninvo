import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { parse } from '../lib/validation.js';
import { createOcrProvider } from '../services/ocr/index.js';
import { AppError } from '../lib/errors.js';
import { assertOcrQuota } from '../services/quota.js';
import { transaction } from '../db.js';

const bodySchema = z.object({
  imageBase64: z.string().min(100),
  mimeType: z.enum(['image/jpeg','image/png','image/webp','image/heic']).default('image/jpeg'),
  language: z.string().max(10).optional(),
  prompt: z.string().max(12_000).optional(),
  customerId:z.string().max(160).optional(),projectId:z.string().max(160).optional()
}).refine(value=>!(value.customerId&&value.projectId),'Aynı anda yalnızca bir hedef klasör seçilebilir.');

async function resolveQuotaOwner(app:any,actorId:string,customerId?:string,projectId?:string):Promise<string>{
  const type=customerId?'customer':projectId?'project':null;const id=customerId||projectId;
  if(!type||!id)return actorId;
  const table=type==='customer'?'customers':'projects';
  const owned=await app.appContext.db.query(`select owner_id from ${table} where id=$1 and owner_id=$2`,[id,actorId]);
  if(owned.rows[0])return actorId;
  const member=await app.appContext.db.query(`select owner_id,role from folder_members where folder_type=$1 and folder_id=$2 and user_id=$3 and status='active'`,[type,id,actorId]);
  if(!member.rows[0])throw new AppError(403,'forbidden','Bu klasöre erişim yetkiniz yok.');
  if(member.rows[0].role==='viewer')throw new AppError(403,'forbidden','Bu klasöre fiş yükleme yetkiniz yok.');
  return member.rows[0].owner_id;
}

export const ocrRoutes: FastifyPluginAsync = async (app) => {
  app.addHook('onRequest', app.authenticate);
  app.post('/analyze', { config: { rateLimit: { max: 20, timeWindow: '1 hour' } } }, async (request) => {
    const body = parse(bodySchema, request.body);
    const quotaOwnerId=await resolveQuotaOwner(app,request.authUser.id,body.customerId,body.projectId);
    const estimatedBytes = Math.floor(body.imageBase64.length * 0.75);
    if (estimatedBytes > app.appContext.config.MAX_UPLOAD_BYTES) {
      throw new AppError(413,'image_too_large','Görsel boyutu sınırı aşıyor.');
    }
    const reservationId=crypto.randomUUID();
    await transaction(app.appContext.db,async(client)=>{
      await client.query('select pg_advisory_xact_lock(hashtext($1))',[quotaOwnerId]);
      await assertOcrQuota(client,quotaOwnerId);
      await client.query(`insert into audit_logs(actor_id,event_type,entity_type,entity_id,details) values($1,'ocr.started','quota_owner',$2,$3)`,
        [request.authUser.id,quotaOwnerId,JSON.stringify({reservationId})]);
    });
    try{
      const provider = createOcrProvider(app.appContext.config);
      const result = await provider.analyze(body);
      await app.appContext.db.query(`update audit_logs set event_type='ocr.completed',details=$2 where details->>'reservationId'=$1`,
        [reservationId,JSON.stringify({reservationId,provider:result.provider,model:result.model,durationMs:result.durationMs})]);
      return result;
    }catch(error){
      await app.appContext.db.query(`delete from audit_logs where event_type='ocr.started' and details->>'reservationId'=$1`,[reservationId]);
      throw error;
    }
  });

  app.post('/jobs', { config: { rateLimit: { max: 50, timeWindow: '1 hour' } } }, async (request, reply) => {
    const body = parse(z.object({ imageKey:z.string().uuid().or(z.string().regex(/^[a-f0-9-]+\.(jpg|png|webp|heic|pdf)$/)), mimeType:z.string(), language:z.string().optional(), prompt:z.string().max(12_000).optional(),customerId:z.string().max(160).optional(),projectId:z.string().max(160).optional() }).refine(value=>!(value.customerId&&value.projectId)), request.body);
    const quotaOwnerId=await resolveQuotaOwner(app,request.authUser.id,body.customerId,body.projectId);
    const result=await transaction(app.appContext.db,async(client)=>{
      await client.query('select pg_advisory_xact_lock(hashtext($1))',[quotaOwnerId]);
      await assertOcrQuota(client,quotaOwnerId);
      const upload=await client.query('select mime_type from uploads where key=$1 and owner_id=$2',[body.imageKey,request.authUser.id]);
      if(!upload.rowCount)throw new AppError(404,'not_found','Yüklenen görsel bulunamadı.');
      return client.query(`insert into jobs(owner_id,kind,payload) values($1,'ocr',$2) returning id,status,created_at`,
        [request.authUser.id,JSON.stringify({...body,mimeType:upload.rows[0].mime_type,quotaOwnerId})]);
    });
    return reply.code(202).send(result.rows[0]);
  });

  app.get('/jobs/:id',async(request,reply)=>{
    const {id}=parse(z.object({id:z.uuid()}),request.params);
    const result=await app.appContext.db.query('select id,status,result,attempts,last_error,created_at,updated_at from jobs where id=$1 and owner_id=$2',[id,request.authUser.id]);
    if(!result.rows[0])return reply.code(404).send({code:'not_found',message:'İş bulunamadı.'});
    return result.rows[0];
  });
};
