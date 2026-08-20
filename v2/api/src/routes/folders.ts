import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { parse } from '../lib/validation.js';
import { newId } from '../lib/ids.js';
import { notFound } from '../lib/errors.js';
import { sendInvitationEmail } from '../services/email.js';
import { transaction } from '../db.js';

const idParams = z.object({ id: z.string().min(3).max(160) });
const customerSchema = z.object({
  id: z.string().max(160).optional(), name: z.string().min(1).max(250), taxNumber: z.string().max(80).nullish(),
  email: z.email().nullish(), phone: z.string().max(40).nullish(), address: z.string().max(1000).nullish()
});
const projectSchema = z.object({
  id: z.string().max(160).optional(), name: z.string().min(1).max(250), customerId: z.string().max(160).nullish(),
  description: z.string().max(5000).nullish(), status: z.enum(['active','completed','on-hold']).default('active'),
  startDate: z.string().date().nullish(), endDate: z.string().date().nullish()
});
const inviteSchema = z.object({
  email: z.email(), role: z.enum(['viewer','uploader','admin']).default('uploader'),
  inviterName: z.string().min(1).max(120).optional(), language: z.enum(['tr','en','de']).optional()
});

function mapMember(row: any) {
  return { id:row.id,email:row.email,displayName:row.display_name??undefined,uid:row.user_id??undefined,
    role:row.role,status:row.status,invitedAt:row.invited_at.toISOString(),invitedBy:row.invited_by };
}

function mapCustomer(row: any, members: any[] = []) {
  return { id:row.id,name:row.name,taxNumber:row.tax_number??undefined,email:row.email??undefined,
    phone:row.phone??undefined,address:row.address??undefined,createdAt:row.created_at.toISOString(),members:members.map(mapMember) };
}

function mapProject(row: any, members: any[] = []) {
  return { id:row.id,name:row.name,customerId:row.customer_id??undefined,description:row.description??undefined,
    status:row.status,startDate:row.start_date??undefined,endDate:row.end_date??undefined,
    createdAt:row.created_at.toISOString(),members:members.map(mapMember) };
}

async function membersByFolder(app: Parameters<FastifyPluginAsync>[0], ownerId: string, type: 'customer'|'project') {
  const result=await app.appContext.db.query('select * from folder_members where owner_id=$1 and folder_type=$2 order by invited_at',[ownerId,type]);
  return result.rows.reduce<Record<string,any[]>>((groups,row)=>{(groups[row.folder_id]??=[]).push(row);return groups;},{});
}

export const folderRoutes: FastifyPluginAsync = async (app) => {
  app.addHook('onRequest', app.authenticate);

  app.get('/customers', async (request) => {
    const [result,members] = await Promise.all([
      app.appContext.db.query('select * from customers where owner_id=$1 order by name', [request.authUser.id]),
      membersByFolder(app,request.authUser.id,'customer')
    ]);
    return result.rows.map((row) => mapCustomer(row,members[row.id]));
  });
  app.post('/customers', async (request, reply) => {
    const body = parse(customerSchema, request.body); const id = body.id ?? newId('cust');
    const result = await app.appContext.db.query(
      `insert into customers(id,owner_id,name,tax_number,email,phone,address) values($1,$2,$3,$4,$5,$6,$7) returning *`,
      [id,request.authUser.id,body.name,body.taxNumber??null,body.email??null,body.phone??null,body.address??null]);
    return reply.code(201).send(mapCustomer(result.rows[0]));
  });
  app.put('/customers/:id', async (request) => {
    const {id}=parse(idParams,request.params); const b=parse(customerSchema,request.body);
    const result=await app.appContext.db.query(
      `update customers set name=$3,tax_number=$4,email=$5,phone=$6,address=$7,updated_at=now() where id=$1 and owner_id=$2 returning *`,
      [id,request.authUser.id,b.name,b.taxNumber??null,b.email??null,b.phone??null,b.address??null]);
    if(!result.rows[0]) throw notFound('Müşteri');
    const members=await app.appContext.db.query("select * from folder_members where owner_id=$1 and folder_type='customer' and folder_id=$2 order by invited_at",[request.authUser.id,id]);
    return mapCustomer(result.rows[0],members.rows);
  });
  app.delete('/customers/:id', async(request,reply)=>{
    const {id}=parse(idParams,request.params); const result=await transaction(app.appContext.db,async client=>{const deleted=await client.query('delete from customers where id=$1 and owner_id=$2 returning id',[id,request.authUser.id]);if(deleted.rowCount)await client.query("delete from folder_members where owner_id=$1 and folder_type='customer' and folder_id=$2",[request.authUser.id,id]);return deleted;});
    if(!result.rowCount) throw notFound('Müşteri'); return reply.code(204).send();
  });

  app.get('/projects', async (request) => {
    const [result,members]=await Promise.all([
      app.appContext.db.query('select * from projects where owner_id=$1 order by name',[request.authUser.id]),
      membersByFolder(app,request.authUser.id,'project')
    ]);
    return result.rows.map((row)=>mapProject(row,members[row.id]));
  });
  app.post('/projects', async(request,reply)=>{
    const b=parse(projectSchema,request.body); const id=b.id??newId('proj');
    const result=await app.appContext.db.query(
      `insert into projects(id,owner_id,customer_id,name,description,status,start_date,end_date) values($1,$2,$3,$4,$5,$6,$7,$8) returning *`,
      [id,request.authUser.id,b.customerId??null,b.name,b.description??null,b.status,b.startDate??null,b.endDate??null]);
    return reply.code(201).send(mapProject(result.rows[0]));
  });
  app.put('/projects/:id', async(request)=>{
    const {id}=parse(idParams,request.params); const b=parse(projectSchema,request.body);
    const result=await app.appContext.db.query(
      `update projects set customer_id=$3,name=$4,description=$5,status=$6,start_date=$7,end_date=$8,updated_at=now() where id=$1 and owner_id=$2 returning *`,
      [id,request.authUser.id,b.customerId??null,b.name,b.description??null,b.status,b.startDate??null,b.endDate??null]);
    if(!result.rows[0]) throw notFound('Proje');
    const members=await app.appContext.db.query("select * from folder_members where owner_id=$1 and folder_type='project' and folder_id=$2 order by invited_at",[request.authUser.id,id]);
    return mapProject(result.rows[0],members.rows);
  });
  app.delete('/projects/:id',async(request,reply)=>{
    const {id}=parse(idParams,request.params); const result=await transaction(app.appContext.db,async client=>{const deleted=await client.query('delete from projects where id=$1 and owner_id=$2 returning id',[id,request.authUser.id]);if(deleted.rowCount)await client.query("delete from folder_members where owner_id=$1 and folder_type='project' and folder_id=$2",[request.authUser.id,id]);return deleted;});
    if(!result.rowCount) throw notFound('Proje'); return reply.code(204).send();
  });

  app.post('/:type/:id/invitations', async(request,reply)=>{
    const params=parse(z.object({type:z.enum(['customer','project']),id:z.string().min(3)}),request.params);
    const body=parse(inviteSchema,request.body); const table=params.type==='customer'?'customers':'projects';
    const folder=await app.appContext.db.query(`select name from ${table} where id=$1 and owner_id=$2`,[params.id,request.authUser.id]);
    if(!folder.rows[0]) throw notFound('Klasör');
    const user=await app.appContext.db.query('select id from users where email=$1 and deleted_at is null',[body.email.toLowerCase()]);
    const result=await app.appContext.db.query(
      `insert into folder_members(folder_type,folder_id,owner_id,user_id,email,role,status,invited_by)
       values($1,$2,$3,$4,$5,$6,'invited',$3)
       on conflict(folder_type,folder_id,email) do update set role=excluded.role,status='invited',invited_at=now()
       returning *`,[params.type,params.id,request.authUser.id,user.rows[0]?.id??null,body.email.toLowerCase(),body.role]);
    try {
      await sendInvitationEmail(app.appContext.config, {
        to: body.email.toLowerCase(), inviterName: body.inviterName ?? request.authUser.email,
        folderName: folder.rows[0].name, language: body.language
      });
    } catch (error) {
      request.log.error({ err: error, invitationId: result.rows[0].id }, 'Invitation email could not be sent');
    }
    return reply.code(201).send(result.rows[0]);
  });
  app.patch('/:type/:id/members/:email',async(request)=>{
    const params=parse(z.object({type:z.enum(['customer','project']),id:z.string(),email:z.email()}),request.params);const {role}=parse(z.object({role:z.enum(['viewer','uploader','admin'])}),request.body);
    const table=params.type==='customer'?'customers':'projects';const owner=await app.appContext.db.query(`select 1 from ${table} where id=$1 and owner_id=$2`,[params.id,request.authUser.id]);if(!owner.rowCount)throw notFound('Klasör');
    const result=await app.appContext.db.query(`update folder_members set role=$4::member_role where folder_type=$1 and folder_id=$2 and email=$3 returning *`,[params.type,params.id,params.email.toLowerCase(),role]);if(!result.rows[0])throw notFound('Üye');return result.rows[0];
  });
  app.delete('/:type/:id/members/:email',async(request,reply)=>{
    const params=parse(z.object({type:z.enum(['customer','project']),id:z.string(),email:z.email()}),request.params);
    const table=params.type==='customer'?'customers':'projects';
    const owner=await app.appContext.db.query(`select 1 from ${table} where id=$1 and owner_id=$2`,[params.id,request.authUser.id]);
    if(!owner.rowCount)throw notFound('Klasör');
    const result=await app.appContext.db.query('delete from folder_members where folder_type=$1 and folder_id=$2 and email=$3',[params.type,params.id,params.email.toLowerCase()]);
    if(!result.rowCount)throw notFound('Üye');
    return reply.code(204).send();
  });
  app.get('/invitations',async(request)=>{
    const result=await app.appContext.db.query(
      `select fm.*,coalesce(c.name,p.name) folder_name from folder_members fm
       left join customers c on fm.folder_type='customer' and c.id=fm.folder_id
       left join projects p on fm.folder_type='project' and p.id=fm.folder_id
       where fm.email=$1 order by fm.invited_at desc`,[request.authUser.email]); return result.rows;
  });
  app.post('/invitations/:id/accept',async(request)=>{
    const {id}=parse(z.object({id:z.uuid()}),request.params);
    const result=await app.appContext.db.query(
      `update folder_members set status='active',user_id=$2,joined_at=now() where id=$1 and email=$3 returning *`,
      [id,request.authUser.id,request.authUser.email]); if(!result.rows[0]) throw notFound('Davet'); return result.rows[0];
  });
};
