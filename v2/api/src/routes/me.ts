import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { parse } from '../lib/validation.js';

const settingsSchema = z.object({
  currency: z.string().length(3).optional(), language: z.enum(['auto','tr','en','de']).optional(),
  theme: z.enum(['dark','light']).optional(), notifications: z.boolean().optional(),
  monthlyBudget: z.coerce.number().min(0).optional()
});
const profileSchema = z.object({
  displayName: z.string().min(1).max(120).optional(), firstName: z.string().max(100).nullish(),
  lastName: z.string().max(100).nullish(), phoneNumber: z.string().max(40).nullish(),
  companyName: z.string().max(200).nullish(), companySize: z.string().max(80).nullish(),
  jobRole: z.string().max(120).nullish(), country: z.string().max(80).nullish(),
  newsletterOptIn: z.boolean().optional()
});

export const meRoutes: FastifyPluginAsync = async (app) => {
  app.addHook('onRequest', app.authenticate);

  app.get('/bootstrap', async (request) => {
    await app.appContext.db.query(
      `update folder_members set user_id=$1,status='active',joined_at=coalesce(joined_at,now())
       where email=$2 and status='invited'`, [request.authUser.id, request.authUser.email]
    );
    await app.appContext.db.query(
      `update organization_members set user_id=$1,status='active',joined_at=coalesce(joined_at,now())
       where email=$2 and status='invited'`, [request.authUser.id, request.authUser.email]
    );
    const result = await app.appContext.db.query(
      `select u.id,u.email,u.display_name,u.first_name,u.last_name,u.phone_number,u.photo_url,
       u.company_name,u.company_size,u.job_role,u.country,u.email_verified,u.newsletter_opt_in,u.created_at,
       s.currency,s.language,s.theme,s.notifications,s.monthly_budget,
       m.tier,m.status as membership_status,m.platform,m.renewal_date,m.trial_ends_at,m.entitlement_id,
       coalesce(au.personal_analyses_used,0) personal_analyses_used,coalesce(au.corporate_entities,'{}') corporate_entities,
       coalesce(ar.ads_watched,0) ads_watched,coalesce(ar.extra_scans,0) extra_scans,
       (select count(*)::int from reward_events re where re.user_id=u.id and re.created_at>=date_trunc('month',now())) monthly_extra_scans
       from users u join user_settings s on s.user_id=u.id join memberships m on m.user_id=u.id
       left join ai_usage_monthly au on au.user_id=u.id and au.usage_month=date_trunc('month',now())::date
       left join ad_reward_daily ar on ar.user_id=u.id and ar.reward_date=current_date where u.id=$1`,
      [request.authUser.id]
    );
    const row = result.rows[0];
    const folderAccess=await app.appContext.db.query(`select fm.folder_id,fm.folder_type,fm.role,fm.status,fm.invited_at,u.id invited_by,u.email invited_by_email,coalesce(c.name,p.name) folder_name
      from folder_members fm join users u on u.id=fm.owner_id left join customers c on fm.folder_type='customer' and c.id=fm.folder_id
      left join projects p on fm.folder_type='project' and p.id=fm.folder_id where (fm.user_id=$1 or fm.email=$2) and fm.status in('invited','active')`,[request.authUser.id,request.authUser.email]);
    return {
      profile: { uid: row.id, email: row.email, displayName: row.display_name, firstName: row.first_name,
        lastName: row.last_name, phoneNumber: row.phone_number, photoURL: row.photo_url,
        companyName: row.company_name, companySize: row.company_size, jobRole: row.job_role,
        country: row.country, emailVerified: row.email_verified, newsletterOptIn: row.newsletter_opt_in,
        providerIds: [], createdAt: row.created_at.toISOString(), lastLoginAt: new Date().toISOString(),
        folderAccess:folderAccess.rows.map(f=>({folderId:f.folder_id,folderType:f.folder_type,folderName:f.folder_name,invitedBy:f.invited_by,invitedByEmail:f.invited_by_email,role:f.role,invitedAt:f.invited_at.toISOString(),status:f.status})) },
      settings: { currency: row.currency, language: row.language, theme: row.theme, notifications: row.notifications },
      monthlyBudget: Number(row.monthly_budget),
      membership: { tier: row.tier, status: row.membership_status, platform: row.platform,
        renewalDate: row.renewal_date?.toISOString(), trialEndsAt: row.trial_ends_at?.toISOString(),
        entitlementId: row.entitlement_id, lastUpdated: new Date().toISOString() },
      aiUsage:{personalAnalysesUsed:row.personal_analyses_used,corporateAnalysesUsed:row.corporate_entities,lastResetMonth:new Date().toISOString().slice(0,7)},
      adRewardQuota: { date: new Date().toISOString().slice(0,10), adsWatchedToday: row.ads_watched, extraScansEarned: row.extra_scans,
        monthlyExtraScans: row.monthly_extra_scans }
    };
  });

  app.patch('/settings', async (request) => {
    const body = parse(settingsSchema, request.body);
    await app.appContext.db.query(
      `update user_settings set currency=coalesce($2,currency),language=coalesce($3,language),
       theme=coalesce($4,theme),notifications=coalesce($5,notifications),monthly_budget=coalesce($6,monthly_budget),updated_at=now()
       where user_id=$1`,
      [request.authUser.id, body.currency?.toUpperCase() ?? null, body.language ?? null, body.theme ?? null,
       body.notifications ?? null, body.monthlyBudget ?? null]
    );
    return { success: true };
  });

  app.patch('/profile', async (request) => {
    const body = parse(profileSchema, request.body);
    await app.appContext.db.query(
      `update users set display_name=coalesce($2,display_name),first_name=coalesce($3,first_name),
       last_name=coalesce($4,last_name),phone_number=coalesce($5,phone_number),company_name=coalesce($6,company_name),
       company_size=coalesce($7,company_size),job_role=coalesce($8,job_role),country=coalesce($9,country),
       newsletter_opt_in=coalesce($10,newsletter_opt_in),updated_at=now() where id=$1`,
      [request.authUser.id, body.displayName ?? null, body.firstName ?? null, body.lastName ?? null,
       body.phoneNumber ?? null, body.companyName ?? null, body.companySize ?? null, body.jobRole ?? null,
       body.country ?? null, body.newsletterOptIn ?? null]
    );
    return { success: true };
  });

  app.post('/membership/sync', async (request) => {
    const secret=app.appContext.config.REVENUECAT_SECRET_KEY;
    if(!secret) return { synced:false,reason:'not_configured' };
    const user=await app.appContext.db.query('select id,legacy_uid from users where id=$1',[request.authUser.id]);
    const appUserId=user.rows[0].legacy_uid||user.rows[0].id;
    const response=await fetch(`https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(appUserId)}`,{headers:{Authorization:`Bearer ${secret}`},signal:AbortSignal.timeout(15_000)});
    if(!response.ok) throw new Error(`RevenueCat sync failed: ${response.status}`);
    const data:any=await response.json();const entitlements=data.subscriber?.entitlements||{};const now=Date.now();
    const active=(name:string)=>entitlements[name]&&(!entitlements[name].expires_date||new Date(entitlements[name].expires_date).getTime()>now);
    const entitlement=active('corporate')?'corporate':active('premium')?'premium':null;
    const tier=entitlement==='corporate'?'corporate':entitlement==='premium'?'premium-monthly':'free';
    const status=entitlement?'active':'canceled';const renewal=entitlement?entitlements[entitlement].expires_date:null;
    await app.appContext.db.query(`update memberships set tier=$2::membership_tier,status=$3::membership_status,platform='ios',entitlement_id=$4,renewal_date=$5,provider_customer_id=$6,updated_at=now() where user_id=$1`,
      [request.authUser.id,tier,status,entitlement,renewal,appUserId]);
    return {synced:true,membership:{tier,status,platform:'ios',entitlementId:entitlement,renewalDate:renewal,lastUpdated:new Date().toISOString()}};
  });
};
