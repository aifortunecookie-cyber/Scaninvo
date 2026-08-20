import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { receiptSchema, mapReceiptRow } from '../domain/receipt.js';
import { parse } from '../lib/validation.js';
import { createReceipt, getReceipt, updateReceipt } from '../services/receipts.js';
import { sha256 } from '../lib/ids.js';
import { AppError } from '../lib/errors.js';
import { cleanupUploadIfUnused } from '../services/uploads.js';

const paramsSchema = z.object({ id: z.string().min(3).max(160) });
const listSchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  cursor: z.string().datetime().optional(),
  customerId: z.string().optional(),
  projectId: z.string().optional(),
  category: z.string().optional(),
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional()
});

export const receiptRoutes: FastifyPluginAsync = async (app) => {
  app.addHook('onRequest', app.authenticate);

  app.get('/', async (request) => {
    const query = parse(listSchema, request.query);
    const values: unknown[] = [request.authUser.id, query.limit + 1];
    const filters: string[] = ['r.owner_id = $1'];
    const add = (sql: string, value: unknown) => { values.push(value); filters.push(sql.replace('?', `$${values.length}`)); };
    if (query.cursor) add('r.receipt_date < ?', query.cursor);
    if (query.customerId) add('r.customer_id = ?', query.customerId);
    if (query.projectId) add('r.project_id = ?', query.projectId);
    if (query.category) add('r.category = ?', query.category);
    if (query.from) add('r.receipt_date >= ?', query.from);
    if (query.to) add('r.receipt_date <= ?', query.to);
    const result = await app.appContext.db.query(
      `select r.*, coalesce(json_agg(ri order by ri.line_no) filter (where ri.id is not null), '[]') as items
       from receipts r left join receipt_items ri on ri.receipt_id = r.id
       where ${filters.join(' and ')} group by r.id order by r.receipt_date desc limit $2`, values
    );
    const hasMore = result.rows.length > query.limit;
    const rows = result.rows.slice(0, query.limit);
    return {
      data: rows.map((row) => mapReceiptRow(row, row.items)),
      nextCursor: hasMore ? new Date(rows.at(-1).receipt_date).toISOString() : null
    };
  });

  app.get('/summary', async (request) => {
    const result = await app.appContext.db.query(
      `select count(*)::int as total_receipts,
       count(*) filter(where created_at >= date_trunc('day',now()))::int as receipts_today,
       count(*) filter(where created_at >= date_trunc('month',now()))::int as receipts_this_month,
       coalesce(sum(total_amount) filter(where receipt_date >= date_trunc('month',now())),0) as total_spend_this_month,
       max(created_at) as last_receipt_at from receipts where owner_id=$1`,
      [request.authUser.id]
    );
    const row = result.rows[0];
    return {
      totalReceipts: row.total_receipts,
      receiptsToday: row.receipts_today,
      receiptsThisMonth: row.receipts_this_month,
      totalSpendThisMonth: Number(row.total_spend_this_month),
      lastReceiptAt: row.last_receipt_at?.toISOString()
    };
  });

  app.get('/shared/:type/:id',async(request)=>{
    const params=parse(z.object({type:z.enum(['customer','project']),id:z.string()}),request.params);
    const member=await app.appContext.db.query(`select owner_id,role from folder_members where folder_type=$1 and folder_id=$2 and (user_id=$3 or email=$4) and status='active'`,[params.type,params.id,request.authUser.id,request.authUser.email]);
    if(!member.rows[0])throw new AppError(403,'forbidden','Bu klasöre erişim yetkiniz yok.');
    const column=params.type==='customer'?'customer_id':'project_id';const uploaderFilter=member.rows[0].role==='uploader'?'and r.uploaded_by=$3':'';
    const result=await app.appContext.db.query(`select r.*,coalesce(json_agg(ri order by ri.line_no) filter(where ri.id is not null),'[]') items
      from receipts r left join receipt_items ri on ri.receipt_id=r.id where r.owner_id=$1 and r.${column}=$2 ${uploaderFilter} group by r.id order by r.receipt_date desc`,
      uploaderFilter?[member.rows[0].owner_id,params.id,request.authUser.id]:[member.rows[0].owner_id,params.id]);
    return result.rows.map(row=>mapReceiptRow(row,row.items));
  });

  app.get('/:id', async (request) => {
    const { id } = parse(paramsSchema, request.params);
    return getReceipt(app.appContext.db, request.authUser.id, id);
  });

  app.post('/', async (request, reply) => {
    const input = parse(receiptSchema, request.body);
    const key = typeof request.headers['idempotency-key'] === 'string' ? request.headers['idempotency-key'].slice(0, 200) : undefined;
    const requestHash = sha256(JSON.stringify(input));
    if (key) {
      const inserted = await app.appContext.db.query(
        `insert into idempotency_keys(owner_id,key,request_hash,expires_at) values($1,$2,$3,now()+interval '24 hours')
         on conflict do nothing returning key`, [request.authUser.id, key, requestHash]
      );
      if (!inserted.rowCount) {
        const existing = await app.appContext.db.query('select request_hash,status_code,response from idempotency_keys where owner_id=$1 and key=$2',[request.authUser.id,key]);
        const row = existing.rows[0];
        if (row?.request_hash !== requestHash) throw new AppError(409,'idempotency_conflict','Aynı işlem anahtarı farklı veriyle kullanıldı.');
        if (row?.response) return reply.code(row.status_code || 201).send(row.response);
        throw new AppError(409,'request_in_progress','Bu işlem halen devam ediyor.');
      }
    }
    try {
      const receipt = await createReceipt(app.appContext.db, request.authUser.id, input);
      if (key) await app.appContext.db.query('update idempotency_keys set status_code=201,response=$3 where owner_id=$1 and key=$2',[request.authUser.id,key,JSON.stringify(receipt)]);
      return reply.code(201).send(receipt);
    } catch (error) {
      if (key) await app.appContext.db.query('delete from idempotency_keys where owner_id=$1 and key=$2',[request.authUser.id,key]);
      throw error;
    }
  });

  app.put('/:id', async (request) => {
    const { id } = parse(paramsSchema, request.params);
    return updateReceipt(app.appContext.db, request.authUser.id, id, parse(receiptSchema, request.body));
  });

  app.delete('/:id', async (request, reply) => {
    const { id } = parse(paramsSchema, request.params);
    const result = await app.appContext.db.query(`delete from receipts r where id=$1 and (owner_id=$2 or (uploaded_by=$2 and exists(select 1 from folder_members fm where fm.user_id=$2 and fm.status='active' and ((fm.folder_type='customer' and fm.folder_id=r.customer_id) or (fm.folder_type='project' and fm.folder_id=r.project_id))))) returning id,image_key`, [id, request.authUser.id]);
    if (!result.rowCount) return reply.code(404).send({ code: 'not_found', message: 'Fiş bulunamadı.' });
    await cleanupUploadIfUnused(app.appContext.config,app.appContext.db,result.rows[0].image_key);
    return reply.code(204).send();
  });
};
