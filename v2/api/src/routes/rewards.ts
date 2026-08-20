import { createPublicKey,verify } from 'node:crypto';
import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { transaction } from '../db.js';
import { AppError } from '../lib/errors.js';
import { parse } from '../lib/validation.js';

const keyUrl='https://www.gstatic.com/admob/reward/verifier-keys.json';
let keyCache:{expiresAt:number;keys:Map<string,string>}|undefined;

async function admobKeys(){
  if(keyCache&&keyCache.expiresAt>Date.now())return keyCache.keys;
  const response=await fetch(keyUrl,{signal:AbortSignal.timeout(10_000)});
  if(!response.ok)throw new Error(`AdMob key server returned ${response.status}`);
  const payload=await response.json() as {keys:Array<{keyId:number|string;pem:string}>};
  const keys=new Map(payload.keys.map(key=>[String(key.keyId),key.pem]));
  if(!keys.size)throw new Error('AdMob verification keys are empty');
  keyCache={expiresAt:Date.now()+60*60*1000,keys};return keys;
}

export function verifyAdmobSignature(signedContent:string,signature:string,pem:string):boolean{
  return verify('sha256',Buffer.from(signedContent,'utf8'),createPublicKey(pem),Buffer.from(signature,'base64url'));
}

async function grantReward(app:any,userId:string,eventId:string,source:string){
  return transaction(app.appContext.db,async(client)=>{
    const inserted=await client.query(`insert into reward_events(event_id,user_id,source) values($1,$2,$3) on conflict do nothing returning event_id`,[eventId,userId,source]);
    await client.query(`insert into ad_reward_daily(user_id,reward_date) values($1,current_date) on conflict do nothing`,[userId]);
    const locked=await client.query('select ads_watched,extra_scans from ad_reward_daily where user_id=$1 and reward_date=current_date for update',[userId]);
    if(!inserted.rowCount||Number(locked.rows[0].ads_watched)>=10)return locked.rows[0];
    const result=await client.query(`update ad_reward_daily set ads_watched=ads_watched+1,extra_scans=extra_scans+1 where user_id=$1 and reward_date=current_date returning ads_watched,extra_scans`,[userId]);
    return result.rows[0];
  });
}

export const rewardRoutes:FastifyPluginAsync=async(app)=>{
  app.get('/admob/callback',{logLevel:'silent',config:{rateLimit:{max:300,timeWindow:'1 minute'}}},async(request,reply)=>{
    if(!app.appContext.config.ADMOB_SSV_ENABLED)throw new AppError(404,'not_found','SSV etkin değil.');
    const rawUrl=request.raw.url||'';const queryString=rawUrl.includes('?')?rawUrl.slice(rawUrl.indexOf('?')+1):'';
    const signatureIndex=queryString.indexOf('&signature=');
    if(signatureIndex<0)throw new AppError(400,'invalid_ssv','İmza bulunamadı.');
    const signedContent=queryString.slice(0,signatureIndex);const params=new URLSearchParams(queryString);
    const data=parse(z.object({signature:z.string().min(20),key_id:z.string().min(1),transaction_id:z.string().min(8).max(200),user_id:z.uuid(),ad_unit:z.string().min(1),reward_amount:z.coerce.number().positive()}),Object.fromEntries(params));
    const allowed=app.appContext.config.admobRewardedAdUnits.some(unit=>unit===data.ad_unit||unit.endsWith(`/${data.ad_unit}`));
    if(!allowed)throw new AppError(403,'invalid_ad_unit','Reklam birimi izinli değil.');
    const key=(await admobKeys()).get(data.key_id);if(!key)throw new AppError(400,'unknown_ssv_key','AdMob doğrulama anahtarı bulunamadı.');
    if(!verifyAdmobSignature(signedContent,data.signature,key))throw new AppError(403,'invalid_ssv_signature','AdMob imzası geçersiz.');
    const user=await app.appContext.db.query("select 1 from users u join memberships m on m.user_id=u.id where u.id=$1 and u.deleted_at is null and m.tier='free'",[data.user_id]);
    if(user.rowCount)await grantReward(app,data.user_id,data.transaction_id,'admob_ssv');
    return reply.type('text/plain').send('ok');
  });

  app.addHook('onRequest',async(request,reply)=>{if(request.routeOptions.url?.endsWith('/admob/callback'))return;await app.authenticate(request,reply);});
  app.post('/claim',{config:{rateLimit:{max:12,timeWindow:'1 day'}}},async(request)=>{
    if(app.appContext.config.ADMOB_SSV_ENABLED)throw new AppError(503,'ssv_required','Reklam ödülü sunucu doğrulaması bekleniyor.');
    const {eventId}=parse(z.object({eventId:z.string().min(16).max(200)}),request.body);
    return grantReward(app,request.authUser.id,eventId,'client_transition');
  });
};
