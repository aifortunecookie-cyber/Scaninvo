import { readFile } from 'node:fs/promises';
import { loadConfig } from '../config.js';
import { createDatabase, transaction } from '../db.js';

type LegacyUser={id?:string;email?:string;profile?:any;settings?:any;membership?:any;monthlyBudget?:number;receipts?:any[];customers?:any[];projects?:any[];analyses?:any[]};
const memberRoles=new Set(['viewer','uploader','admin']);const memberStatuses=new Set(['invited','active']);
const membershipStatuses=new Set(['active','trial','grace','canceled','pending']);const platforms=new Set(['web','ios','android']);
const currency=(value:unknown,fallback:string|null='TRY')=>/^[A-Za-z]{3}$/.test(String(value||''))?String(value).toUpperCase():fallback;
const inputPath=process.argv[2];
if(!inputPath)throw new Error('Usage: npm run import:legacy -- <firebase-export.json>');
const parsed=JSON.parse(await readFile(inputPath,'utf8')) as {users:LegacyUser[]}|LegacyUser[];
const users=Array.isArray(parsed)?parsed:parsed.users;const config=loadConfig();const db=createDatabase(config.DATABASE_URL,config.DATABASE_SSL_CA);
let imported=0;
for(const legacy of users){
  const email=String(legacy.email||legacy.profile?.email||'').trim().toLowerCase();if(!email){process.stderr.write('skipped user without email\n');continue;}
  await transaction(db,async(client)=>{
    const collision=await client.query('select 1 from users where email=$1 and legacy_uid is null and password_hash is not null for update',[email]);
    if(collision.rowCount)throw new Error(`Unsafe local-account collision for ${email}; link this account manually before import.`);
    const u=await client.query(`insert into users(legacy_uid,email,display_name,first_name,last_name,phone_number,photo_url,company_name,company_size,job_role,country,email_verified,newsletter_opt_in,created_at)
      values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,coalesce($14::timestamptz,now()))
      on conflict(email) do update set legacy_uid=coalesce(users.legacy_uid,excluded.legacy_uid),display_name=excluded.display_name,updated_at=now() returning id`,
      [legacy.id||legacy.profile?.uid||null,email,legacy.profile?.displayName||email.split('@')[0],legacy.profile?.firstName||null,legacy.profile?.lastName||null,
       legacy.profile?.phoneNumber||null,legacy.profile?.photoURL||null,legacy.profile?.companyName||null,legacy.profile?.companySize||null,legacy.profile?.jobRole||null,
       legacy.profile?.country||null,Boolean(legacy.profile?.emailVerified),Boolean(legacy.profile?.newsletterOptIn),legacy.profile?.createdAt||null]);
    const userId=u.rows[0].id;
    await client.query(`insert into user_settings(user_id,currency,language,theme,notifications,monthly_budget) values($1,$2,$3,$4,$5,$6)
      on conflict(user_id) do update set currency=excluded.currency,language=excluded.language,theme=excluded.theme,notifications=excluded.notifications,monthly_budget=excluded.monthly_budget`,
      [userId,legacy.settings?.currency||'TRY',legacy.settings?.language||'auto',legacy.settings?.theme||'dark',legacy.settings?.notifications!==false,legacy.monthlyBudget||0]);
    const allowedTiers=['guest','free','personal-monthly','personal-yearly','premium-monthly','premium-yearly','corporate-monthly','corporate-yearly','corporate'];
    const tier=allowedTiers.includes(legacy.membership?.tier)?legacy.membership.tier:'free';
    await client.query(`insert into memberships(user_id,tier,status,platform,entitlement_id,renewal_date,trial_ends_at) values($1,$2,$3,$4,$5,$6,$7)
      on conflict(user_id) do update set tier=excluded.tier,status=excluded.status,platform=excluded.platform,entitlement_id=excluded.entitlement_id,renewal_date=excluded.renewal_date,trial_ends_at=excluded.trial_ends_at`,
      [userId,tier,membershipStatuses.has(legacy.membership?.status)?legacy.membership.status:'active',platforms.has(legacy.membership?.platform)?legacy.membership.platform:'web',legacy.membership?.entitlementId||null,legacy.membership?.renewalDate||null,legacy.membership?.trialEndsAt||null]);
    for(const c of legacy.customers||[]){if(!c.id||!c.name)continue;await client.query(`insert into customers(id,owner_id,name,tax_number,email,phone,address,created_at) values($1,$2,$3,$4,$5,$6,$7,coalesce($8::timestamptz,now())) on conflict(id) do nothing`,
      [c.id,userId,c.name,c.taxNumber||null,c.email||null,c.phone||null,c.address||null,c.createdAt||null]);
      for(const member of c.members||[]){if(!member.email)continue;const linked=await client.query('select id from users where email=$1',[String(member.email).toLowerCase()]);await client.query(`insert into folder_members(folder_type,folder_id,owner_id,user_id,email,role,status,invited_by,invited_at,joined_at) values('customer',$1,$2,$3,$4,$5,$6,$2,coalesce($7::timestamptz,now()),$8) on conflict(folder_type,folder_id,email) do update set role=excluded.role,status=excluded.status,user_id=coalesce(folder_members.user_id,excluded.user_id)`,[c.id,userId,linked.rows[0]?.id??null,String(member.email).toLowerCase(),memberRoles.has(member.role)?member.role:'uploader',memberStatuses.has(member.status)?member.status:'invited',member.invitedAt||null,member.status==='active'?(member.joinedAt||member.invitedAt||new Date().toISOString()):null]);}
    }
    for(const p of legacy.projects||[]){if(!p.id||!p.name)continue;await client.query(`insert into projects(id,owner_id,customer_id,name,description,status,start_date,end_date,created_at) values($1,$2,$3,$4,$5,$6,$7,$8,coalesce($9::timestamptz,now())) on conflict(id) do nothing`,
      [p.id,userId,p.customerId||null,p.name,p.description||null,['active','completed','on-hold'].includes(p.status)?p.status:'active',p.startDate||null,p.endDate||null,p.createdAt||null]);
      for(const member of p.members||[]){if(!member.email)continue;const linked=await client.query('select id from users where email=$1',[String(member.email).toLowerCase()]);await client.query(`insert into folder_members(folder_type,folder_id,owner_id,user_id,email,role,status,invited_by,invited_at,joined_at) values('project',$1,$2,$3,$4,$5,$6,$2,coalesce($7::timestamptz,now()),$8) on conflict(folder_type,folder_id,email) do update set role=excluded.role,status=excluded.status,user_id=coalesce(folder_members.user_id,excluded.user_id)`,[p.id,userId,linked.rows[0]?.id??null,String(member.email).toLowerCase(),memberRoles.has(member.role)?member.role:'uploader',memberStatuses.has(member.status)?member.status:'invited',member.invitedAt||null,member.status==='active'?(member.joinedAt||member.invitedAt||new Date().toISOString()):null]);}
    }
    for(const r of legacy.receipts||[]){
      if(!r.id)continue;
      await client.query(`insert into receipts(id,owner_id,uploaded_by,uploaded_by_name,customer_id,project_id,merchant_name,receipt_date,receipt_number,invoice_number,serial_number,tax_office,tax_number,total_amount,total_vat,currency,category,warranty_end_date,note,image_key,exchange_rate,converted_amount,target_currency,created_at)
        values($1,$2,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,coalesce($23::timestamptz,now())) on conflict(id) do nothing`,
        [r.id,userId,r.uploadedByName||null,r.customerId||null,r.projectId||null,r.isletme_adi||'Bilinmeyen',r.tarih||r.createdAt||new Date().toISOString(),r.fis_numarasi||null,r.fatura_numarasi||null,r.seri_sira_no||null,r.vergi_dairesi||null,r.vergi_numarasi||null,r.toplam_tutar||0,r.toplam_kdv??null,currency(r.currency||r.para_birimi),r.kategori||'other',r.garanti_bitis_tarihi||null,r.note||null,r.image_url||null,r.exchangeRate??null,r.convertedAmount??null,currency(r.targetCurrency,null),r.createdAt||null]);
      let line=0;for(const item of r.urunler||[])await client.query(`insert into receipt_items(receipt_id,line_no,name,quantity,total_price,vat_rate,vat_amount,discount_amount) values($1,$2,$3,$4,$5,$6,$7,$8) on conflict(receipt_id,line_no) do nothing`,
        [r.id,line++,item.urun_adi||'Ürün',item.miktar||1,item.toplam_fiyat||0,item.kdv_orani||null,item.kdv_tutari||null,item.discount_amount||null]);
    }
    for(const a of legacy.analyses||[]){const result=a.result||{};if(!a.id)continue;await client.query(`insert into analyses(id,owner_id,analysis_type,target_id,summary,top_category,savings_tips,analysis,receipt_ids,provider,created_at) values($1,$2,$3,$4,$5,$6,$7,$8,$9,'legacy',coalesce($10::timestamptz,now())) on conflict(id) do nothing`,[a.id,userId,['general','customer','project'].includes(a.type)?a.type:'general',a.targetId||null,result.summary||'',result.topCategory||'',JSON.stringify(Array.isArray(result.savingsTips)?result.savingsTips:[]),result.analysis||'',JSON.stringify(Array.isArray(a.receiptIds)?a.receiptIds:[]),a.timestamp||null]);}
  }); imported++;process.stdout.write(`imported ${email}\n`);
}
await db.end();process.stdout.write(`complete: ${imported} users\n`);
