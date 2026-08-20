import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { parse } from '../lib/validation.js';
import { forbidden, notFound } from '../lib/errors.js';
import { sendInvitationEmail } from '../services/email.js';

const orgSchema=z.object({name:z.string().min(2).max(250),taxNumber:z.string().max(80).nullish()});
export const organizationRoutes:FastifyPluginAsync=async(app)=>{
  app.addHook('onRequest',app.authenticate);
  app.get('/',async(request)=>{
    const r=await app.appContext.db.query(
      `select o.*,om.role,om.status from organizations o join organization_members om on om.organization_id=o.id
       where om.user_id=$1 and om.status='active' order by o.name`,[request.authUser.id]); return r.rows;
  });
  app.post('/',async(request,reply)=>{
    const b=parse(orgSchema,request.body); const client=await app.appContext.db.connect();
    try{await client.query('begin'); const r=await client.query(
      `insert into organizations(owner_id,name,tax_number) values($1,$2,$3) returning *`,[request.authUser.id,b.name,b.taxNumber??null]);
      await client.query(`insert into organization_members(organization_id,user_id,email,role,status,invited_by,joined_at)
        values($1,$2,$3,'owner','active',$2,now())`,[r.rows[0].id,request.authUser.id,request.authUser.email]);
      await client.query('commit'); return reply.code(201).send(r.rows[0]);
    }catch(e){await client.query('rollback');throw e;}finally{client.release();}
  });
  app.post('/:id/members',async(request,reply)=>{
    const {id}=parse(z.object({id:z.uuid()}),request.params);const b=parse(z.object({email:z.email(),role:z.enum(['admin','staff']),language:z.enum(['tr','en','de']).optional()}),request.body);
    const access=await app.appContext.db.query(`select role from organization_members where organization_id=$1 and user_id=$2 and status='active'`,[id,request.authUser.id]);
    if(!['owner','admin'].includes(access.rows[0]?.role)) throw forbidden();
    const user=await app.appContext.db.query('select id,display_name from users where email=$1',[b.email]);
    const organization=await app.appContext.db.query('select name from organizations where id=$1',[id]);
    const r=await app.appContext.db.query(
      `insert into organization_members(organization_id,user_id,email,display_name,role,status,invited_by)
       values($1,$2,$3,$4,$5,'invited',$6) on conflict(organization_id,email) do update set role=excluded.role,status='invited'
       returning *`,[id,user.rows[0]?.id??null,b.email,user.rows[0]?.display_name??null,b.role,request.authUser.id]);
    try {
      await sendInvitationEmail(app.appContext.config,{to:b.email.toLowerCase(),inviterName:request.authUser.email,folderName:organization.rows[0].name,language:b.language});
    } catch (error) {
      request.log.error({err:error,invitationId:r.rows[0].id},'Organization invitation email could not be sent');
    }
    return reply.code(201).send(r.rows[0]);
  });
  app.post('/invitations/:memberId/accept',async(request)=>{
    const {memberId}=parse(z.object({memberId:z.uuid()}),request.params);
    const r=await app.appContext.db.query(`update organization_members set user_id=$2,status='active',joined_at=now()
      where id=$1 and email=$3 returning *`,[memberId,request.authUser.id,request.authUser.email]);
    if(!r.rows[0])throw notFound('Davet');return r.rows[0];
  });
};
