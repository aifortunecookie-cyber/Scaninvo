import type pg from 'pg';
import type { Database } from '../db.js';
import { AppError } from '../lib/errors.js';

export async function assertScanQuota(client: pg.PoolClient, userId: string) {
  const result = await client.query(
    `select m.tier,
      count(r.id) filter (where r.created_at >= date_trunc('day', now()))::int as daily_count,
      count(r.id) filter (where r.created_at >= date_trunc('month', now()))::int as monthly_count,
      coalesce(ar.extra_scans, 0)::int as extra_scans,
      (select count(*) from reward_events re where re.user_id=m.user_id and re.created_at>=date_trunc('month',now()))::int as monthly_extra
     from memberships m
     left join receipts r on r.owner_id = m.user_id
     left join ad_reward_daily ar on ar.user_id = m.user_id and ar.reward_date = current_date
     where m.user_id = $1
     group by m.user_id,m.tier, ar.extra_scans`,
    [userId]
  );
  const usage = result.rows[0] ?? { tier: 'free', daily_count: 0, monthly_count: 0, extra_scans: 0 };
  const tier = String(usage.tier);
  if (tier === 'free') {
    if (usage.daily_count >= 1 + usage.extra_scans) throw new AppError(429, 'daily_scan_quota', 'Günlük tarama hakkınız doldu.');
    if (usage.monthly_count >= 30 + usage.monthly_extra) throw new AppError(429, 'monthly_scan_quota', 'Aylık tarama hakkınız doldu.');
  } else if ((tier.includes('premium')||tier.includes('personal')) && usage.monthly_count >= 1000) {
    throw new AppError(429, 'monthly_scan_quota', 'Aylık 1000 fiş sınırına ulaştınız.');
  } else if (tier.includes('corporate') && usage.monthly_count >= 10000) {
    throw new AppError(429, 'monthly_scan_quota', 'Aylık 10000 fiş sınırına ulaştınız.');
  }
}

export async function assertOcrQuota(db: Pick<Database,'query'>, userId: string) {
  const result=await db.query(`select m.tier,
    (select count(*) from audit_logs a where a.event_type in('ocr.started','ocr.completed') and a.entity_id=$1::uuid::text and a.created_at>=date_trunc('day',now()))::int+
    (select count(*) from jobs j where coalesce(j.payload->>'quotaOwnerId',j.owner_id::text)=$1::uuid::text and j.status<>'failed' and j.created_at>=date_trunc('day',now()))::int daily_count,
    (select count(*) from audit_logs a where a.event_type in('ocr.started','ocr.completed') and a.entity_id=$1::uuid::text and a.created_at>=date_trunc('month',now()))::int+
    (select count(*) from jobs j where coalesce(j.payload->>'quotaOwnerId',j.owner_id::text)=$1::uuid::text and j.status<>'failed' and j.created_at>=date_trunc('month',now()))::int monthly_count,
    coalesce((select extra_scans from ad_reward_daily where user_id=$1::uuid and reward_date=current_date),0)::int daily_extra,
    (select count(*) from reward_events where user_id=$1::uuid and created_at>=date_trunc('month',now()))::int monthly_extra
    from memberships m where m.user_id=$1::uuid`,[userId]);
  const usage=result.rows[0]??{tier:'free',daily_count:0,monthly_count:0,daily_extra:0,monthly_extra:0};
  const tier=String(usage.tier);
  if(tier==='free'&&Number(usage.daily_count)>=1+Number(usage.daily_extra))throw new AppError(429,'daily_ocr_quota','Günlük OCR hakkınız doldu.');
  if(tier==='free'&&Number(usage.monthly_count)>=30+Number(usage.monthly_extra))throw new AppError(429,'monthly_ocr_quota','Aylık OCR hakkınız doldu.');
  if((tier.includes('premium')||tier.includes('personal'))&&Number(usage.monthly_count)>=1000)throw new AppError(429,'monthly_ocr_quota','Aylık 1000 OCR sınırına ulaştınız.');
  if(tier.includes('corporate')&&Number(usage.monthly_count)>=10000)throw new AppError(429,'monthly_ocr_quota','Aylık 10000 OCR sınırına ulaştınız.');
}
