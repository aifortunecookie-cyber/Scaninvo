import type { FastifyPluginAsync } from 'fastify';
import { verify } from '@node-rs/argon2';
import { z } from 'zod';
import { parse } from '../lib/validation.js';
import { AppError } from '../lib/errors.js';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { transaction } from '../db.js';

export const accountRoutes:FastifyPluginAsync=async(app)=>{
  app.addHook('onRequest',app.authenticate);
  app.get('/export',async(request,reply)=>{
    reply.header('Cache-Control','no-store');
    const db=app.appContext.db;const id=request.authUser.id;
    const [user,settings,membership,receipts,items,customers,projects,analyses,organizations]=await Promise.all([
      db.query(`select id,email,display_name,first_name,last_name,phone_number,company_name,country,created_at from users where id=$1`,[id]),
      db.query('select * from user_settings where user_id=$1',[id]),db.query('select * from memberships where user_id=$1',[id]),
      db.query('select * from receipts where owner_id=$1',[id]),db.query(`select ri.* from receipt_items ri join receipts r on r.id=ri.receipt_id where r.owner_id=$1`,[id]),
      db.query('select * from customers where owner_id=$1',[id]),db.query('select * from projects where owner_id=$1',[id]),
      db.query('select * from analyses where owner_id=$1',[id]),db.query(`select o.* from organizations o join organization_members om on om.organization_id=o.id where om.user_id=$1`,[id])]);
    return {exportedAt:new Date().toISOString(),user:user.rows[0],settings:settings.rows[0],membership:membership.rows[0],receipts:receipts.rows,receiptItems:items.rows,customers:customers.rows,projects:projects.rows,analyses:analyses.rows,organizations:organizations.rows};
  });
  app.delete('/',async(request,reply)=>{
    const {password,firebaseIdToken}=parse(z.object({password:z.string().min(8).optional(),firebaseIdToken:z.string().min(100).optional()}),request.body);
    const user=await app.appContext.db.query('select password_hash,legacy_uid from users where id=$1',[request.authUser.id]);
    let verified=false;
    if(password&&user.rows[0]?.password_hash)verified=await verify(user.rows[0].password_hash,password);
    if(!verified&&firebaseIdToken&&app.appContext.config.FIREBASE_PROJECT_ID){
      const projectId=app.appContext.config.FIREBASE_PROJECT_ID;const keys=createRemoteJWKSet(new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'));
      const {payload}=await jwtVerify(firebaseIdToken,keys,{issuer:`https://securetoken.google.com/${projectId}`,audience:projectId,algorithms:['RS256']});verified=payload.sub===user.rows[0]?.legacy_uid;
    }
    if(!verified)throw new AppError(401,'recent_auth_required','Hesap silme işlemi için kimliğinizi yeniden doğrulayın.');
    const uploads=await transaction(app.appContext.db,async client=>{
      const files=await client.query('select key from uploads where owner_id=$1',[request.authUser.id]);
      await client.query(`update organization_members om set invited_by=o.owner_id from organizations o
        where om.organization_id=o.id and om.invited_by=$1 and o.owner_id<>$1`,[request.authUser.id]);
      await client.query('delete from organizations where owner_id=$1',[request.authUser.id]);
      await client.query('delete from users where id=$1',[request.authUser.id]);
      return files.rows;
    });
    await Promise.all(uploads.map(row=>unlink(join(app.appContext.config.UPLOAD_DIR,request.authUser.id,row.key)).catch(()=>undefined)));
    return reply.code(204).send();
  });
};
