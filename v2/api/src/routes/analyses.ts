import type { FastifyPluginAsync } from 'fastify';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { parse } from '../lib/validation.js';
import { AppError } from '../lib/errors.js';
import { newId } from '../lib/ids.js';
import { transaction } from '../db.js';

const requestSchema=z.object({
  type:z.enum(['general','customer','project']).default('general'),targetId:z.string().max(160).optional(),
  receiptIds:z.array(z.string()).max(50).optional(),language:z.enum(['tr','en','de']).default('tr'),promptText:z.string().max(6000).optional()
}).refine(value=>value.type==='general'||Boolean(value.targetId),{message:'Müşteri veya proje analizi için hedef kimliği gerekli.',path:['targetId']});
const resultSchema=z.object({summary:z.string(),topCategory:z.string(),savingsTips:z.array(z.string()).min(1).max(10),analysis:z.string()});
const resultResponseSchema={type:'object',additionalProperties:false,required:['summary','topCategory','savingsTips','analysis'],properties:{
  summary:{type:'string'},topCategory:{type:'string'},savingsTips:{type:'array',items:{type:'string'},minItems:1,maxItems:10},analysis:{type:'string'}
}} as const;

export const analysisRoutes:FastifyPluginAsync=async(app)=>{
  app.addHook('onRequest',app.authenticate);
  app.get('/',async(request)=>{
    const r=await app.appContext.db.query('select * from analyses where owner_id=$1 order by created_at desc limit 100',[request.authUser.id]);
    return r.rows.map((x)=>({id:x.id,timestamp:x.created_at.toISOString(),type:x.analysis_type,targetId:x.target_id,
      result:{summary:x.summary,topCategory:x.top_category,savingsTips:x.savings_tips,analysis:x.analysis},receiptIds:x.receipt_ids}));
  });
  app.post('/',{config:{rateLimit:{max:10,timeWindow:'1 hour'}}},async(request,reply)=>{
    const body=parse(requestSchema,request.body);if(!app.appContext.config.GEMINI_API_KEY)throw new AppError(503,'analysis_not_configured','Analiz sağlayıcısı yapılandırılmamış.');
    const params:unknown[]=[request.authUser.id];let filter='owner_id=$1';
    if(body.receiptIds?.length){params.push(body.receiptIds);filter+=' and id=any($2)';}
    else if(body.type==='customer'&&body.targetId){params.push(body.targetId);filter+=' and customer_id=$2';}
    else if(body.type==='project'&&body.targetId){params.push(body.targetId);filter+=' and project_id=$2';}
    const receipts=await app.appContext.db.query(`select id,merchant_name,receipt_date,total_amount,total_vat,currency,category from receipts where ${filter} order by receipt_date desc limit 50`,params);
    if(!receipts.rowCount)throw new AppError(400,'no_receipts','Analiz edilecek fiş bulunamadı.');
    const month=new Date().toISOString().slice(0,7)+'-01';
    const quotaKey=body.targetId||'__general__';
    const reserved=await transaction(app.appContext.db,async(client)=>{
      await client.query('select pg_advisory_xact_lock(hashtext($1))',[request.authUser.id]);
      const usage=await client.query(`select m.tier,coalesce(a.personal_analyses_used,0) personal,coalesce(a.corporate_entities,'{}') entities
        from memberships m left join ai_usage_monthly a on a.user_id=m.user_id and a.usage_month=$2 where m.user_id=$1`,[request.authUser.id,month]);
      const u=usage.rows[0];const tier=String(u.tier);const personal=tier.includes('premium')||tier.includes('personal');const corporate=tier.includes('corporate');
      if(!personal&&!corporate)throw new AppError(429,'analysis_quota','AI analiz özelliği üyeliğinize dahil değil.');
      if(personal&&Number(u.personal)>=1)throw new AppError(429,'analysis_quota','Aylık analiz hakkınız doldu.');
      const entities=u.entities||{};if(corporate&&(entities[quotaKey]||Object.keys(entities).length>=50))throw new AppError(429,'analysis_quota','Kurumsal analiz hakkınız doldu.');
      await client.query(`insert into ai_usage_monthly(user_id,usage_month,personal_analyses_used,corporate_entities) values($1,$2,$3,$4)
        on conflict(user_id,usage_month) do update set personal_analyses_used=ai_usage_monthly.personal_analyses_used+excluded.personal_analyses_used,
        corporate_entities=ai_usage_monthly.corporate_entities||excluded.corporate_entities`,
        [request.authUser.id,month,personal?1:0,JSON.stringify(corporate?{[quotaKey]:1}:{})]);
      return {personal,corporate};
    });
    try{
      const ai=new GoogleGenAI({apiKey:app.appContext.config.GEMINI_API_KEY,httpOptions:{timeout:60_000}});
      const response=await ai.models.generateContent({model:app.appContext.config.OCR_MODEL,contents:{parts:[{text:
        `Scaninvo finans analistisin. ${body.language} dilinde JSON üret: summary, topCategory, savingsTips, analysis.\n${body.promptText??''}\n${JSON.stringify(receipts.rows)}`}]},
        config:{responseMimeType:'application/json',responseJsonSchema:resultResponseSchema}});
      let generated:unknown;try{generated=JSON.parse(response.text||'');}catch{throw new AppError(502,'analysis_invalid_response','Analiz sağlayıcısı geçersiz yanıt verdi.');}
      const analysis=parse(resultSchema,generated);const id=newId('analysis');
      await app.appContext.db.query(`insert into analyses(id,owner_id,analysis_type,target_id,summary,top_category,savings_tips,analysis,receipt_ids,provider)
        values($1,$2,$3,$4,$5,$6,$7,$8,$9,'gemini')`,[id,request.authUser.id,body.type,body.targetId??null,analysis.summary,analysis.topCategory,JSON.stringify(analysis.savingsTips),analysis.analysis,JSON.stringify(receipts.rows.map(r=>r.id))]);
      return reply.code(201).send({id,timestamp:new Date().toISOString(),type:body.type,targetId:body.targetId,result:analysis,receiptIds:receipts.rows.map(r=>r.id)});
    }catch(error){
      await app.appContext.db.query(`update ai_usage_monthly set personal_analyses_used=greatest(0,personal_analyses_used-$3),
        corporate_entities=case when $4 then corporate_entities-$5 else corporate_entities end where user_id=$1 and usage_month=$2`,
        [request.authUser.id,month,reserved.personal?1:0,reserved.corporate,quotaKey]);
      throw error;
    }
  });
};
