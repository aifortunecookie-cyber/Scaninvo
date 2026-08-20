import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { parse } from '../lib/validation.js';
import { forbidden, notFound } from '../lib/errors.js';
import { cleanupUploadIfUnused } from '../services/uploads.js';

export const adminRoutes:FastifyPluginAsync=async(app)=>{
  app.addHook('onRequest',app.authenticate);app.addHook('preHandler',async(request)=>{if(!request.authUser.isAdmin)throw forbidden();});
  app.get('/stats',async()=>{
    const r=await app.appContext.db.query(`select (select count(*) from users where deleted_at is null)::int users,
      (select count(*) from memberships where status='active')::int active_users,
      (select count(*) from memberships where tier<>'free' and tier<>'guest')::int premium_users,
      (select count(*) from receipts)::int receipts,(select count(*) from organizations)::int organizations,
      (select coalesce(sum(total_amount),0) from receipts) volume`);return {...r.rows[0],volume:Number(r.rows[0].volume)};
  });
  app.get('/users',async(request)=>{
    const q=parse(z.object({limit:z.coerce.number().int().min(1).max(200).default(50),offset:z.coerce.number().int().min(0).default(0),search:z.string().max(100).optional()}),request.query);
    const r=await app.appContext.db.query(`select u.id,u.email,u.display_name,u.email_verified,u.is_admin,u.created_at,m.tier,m.status
      from users u join memberships m on m.user_id=u.id where u.deleted_at is null and ($3::text is null or u.email::text ilike '%'||$3||'%' or u.display_name ilike '%'||$3||'%')
      order by u.created_at desc limit $1 offset $2`,[q.limit,q.offset,q.search??null]);return r.rows;
  });
  app.patch('/users/:id/membership',async(request)=>{
    const {id}=parse(z.object({id:z.uuid()}),request.params);const b=parse(z.object({
      tier:z.enum(['guest','free','personal-monthly','personal-yearly','premium-monthly','premium-yearly','corporate-monthly','corporate-yearly','corporate']),
      status:z.enum(['active','trial','grace','canceled','pending'])
    }),request.body);
    const r=await app.appContext.db.query(`update memberships set tier=$2::membership_tier,status=$3::membership_status,updated_at=now() where user_id=$1 returning *`,[id,b.tier,b.status]);
    if(!r.rows[0])throw notFound('Kullanıcı');return r.rows[0];
  });
  app.get('/receipts',async(request)=>{
    const q=parse(z.object({limit:z.coerce.number().int().min(1).max(200).default(50),offset:z.coerce.number().int().min(0).default(0)}),request.query);
    return (await app.appContext.db.query(`select r.id,r.merchant_name,r.receipt_date,r.total_amount,r.currency,r.category,u.email owner_email from receipts r join users u on u.id=r.owner_id order by r.created_at desc limit $1 offset $2`,[q.limit,q.offset])).rows;
  });
  app.delete('/receipts/:id',async(request,reply)=>{const {id}=parse(z.object({id:z.string()}),request.params);const r=await app.appContext.db.query('delete from receipts where id=$1 returning id,image_key',[id]);if(!r.rowCount)throw notFound('Fiş');await cleanupUploadIfUnused(app.appContext.config,app.appContext.db,r.rows[0].image_key);return reply.code(204).send();});
  app.get('/logs',async(request)=>{
    const q=parse(z.object({limit:z.coerce.number().int().min(1).max(200).default(50)}),request.query);
    return (await app.appContext.db.query('select * from audit_logs order by created_at desc limit $1',[q.limit])).rows;
  });
};
