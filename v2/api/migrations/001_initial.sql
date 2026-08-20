begin;

create extension if not exists pgcrypto;
create extension if not exists citext;

create type membership_tier as enum ('guest','free','personal-monthly','personal-yearly','premium-monthly','premium-yearly','corporate-monthly','corporate-yearly','corporate');
create type membership_status as enum ('active','trial','grace','canceled','pending');
create type member_role as enum ('viewer','uploader','admin','owner','staff');
create type member_status as enum ('invited','active','suspended');
create type job_status as enum ('queued','processing','completed','failed');

create table users (
  id uuid primary key default gen_random_uuid(),
  legacy_uid text unique,
  email citext not null unique,
  password_hash text,
  display_name text not null default '',
  first_name text,
  last_name text,
  phone_number text,
  photo_url text,
  company_name text,
  company_size text,
  job_role text,
  country text,
  email_verified boolean not null default false,
  newsletter_opt_in boolean not null default false,
  is_admin boolean not null default false,
  token_version integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table auth_identities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  provider text not null,
  provider_subject text not null,
  provider_email citext,
  created_at timestamptz not null default now(),
  unique(provider, provider_subject)
);

create table refresh_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  token_hash text not null unique,
  family_id uuid not null,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  replaced_by uuid,
  user_agent text,
  ip inet,
  created_at timestamptz not null default now()
);

create table user_settings (
  user_id uuid primary key references users(id) on delete cascade,
  currency char(3) not null default 'TRY',
  language text not null default 'auto',
  theme text not null default 'dark',
  notifications boolean not null default true,
  monthly_budget numeric(14,2) not null default 0,
  updated_at timestamptz not null default now()
);

create table memberships (
  user_id uuid primary key references users(id) on delete cascade,
  tier membership_tier not null default 'free',
  status membership_status not null default 'active',
  platform text not null default 'web',
  entitlement_id text,
  renewal_date timestamptz,
  trial_ends_at timestamptz,
  provider_customer_id text,
  updated_at timestamptz not null default now()
);

create table ad_reward_daily (
  user_id uuid not null references users(id) on delete cascade,
  reward_date date not null,
  ads_watched integer not null default 0 check (ads_watched between 0 and 10),
  extra_scans integer not null default 0 check (extra_scans between 0 and 10),
  primary key(user_id, reward_date)
);

create table customers (
  id text primary key,
  owner_id uuid not null references users(id) on delete cascade,
  name text not null,
  tax_number text,
  email citext,
  phone text,
  address text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(owner_id, id)
);

create table projects (
  id text primary key,
  owner_id uuid not null references users(id) on delete cascade,
  customer_id text references customers(id) on delete set null,
  name text not null,
  description text,
  status text not null default 'active',
  start_date date,
  end_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(owner_id, id)
);

create table folder_members (
  id uuid primary key default gen_random_uuid(),
  folder_type text not null check (folder_type in ('customer','project')),
  folder_id text not null,
  owner_id uuid not null references users(id) on delete cascade,
  user_id uuid references users(id) on delete cascade,
  email citext not null,
  role member_role not null default 'uploader',
  status member_status not null default 'invited',
  invited_by uuid not null references users(id),
  invited_at timestamptz not null default now(),
  joined_at timestamptz,
  unique(folder_type, folder_id, email)
);

create table organizations (
  id uuid primary key default gen_random_uuid(),
  legacy_id text unique,
  owner_id uuid not null references users(id),
  name text not null,
  tax_number text,
  subscription_status text not null default 'trial',
  quota_total integer not null default 100,
  quota_used integer not null default 0,
  quota_reset_date date not null default current_date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table organization_members (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  user_id uuid references users(id) on delete cascade,
  email citext not null,
  display_name text,
  role member_role not null default 'staff',
  status member_status not null default 'invited',
  invited_by uuid not null references users(id),
  joined_at timestamptz,
  created_at timestamptz not null default now(),
  unique(organization_id, email)
);

create table receipts (
  id text primary key,
  owner_id uuid not null references users(id) on delete cascade,
  uploaded_by uuid references users(id) on delete set null,
  uploaded_by_name text,
  customer_id text references customers(id) on delete set null,
  project_id text references projects(id) on delete set null,
  organization_id uuid references organizations(id) on delete set null,
  merchant_name text not null,
  receipt_date timestamptz not null,
  receipt_number text,
  invoice_number text,
  serial_number text,
  tax_office text,
  tax_number text,
  total_amount numeric(14,2) not null,
  total_vat numeric(14,2),
  currency char(3) not null default 'TRY',
  category text not null default 'other',
  warranty_end_date date,
  note text,
  image_key text,
  image_sha256 char(64),
  exchange_rate numeric(18,8),
  converted_amount numeric(14,2),
  target_currency char(3),
  ocr_provider text,
  ocr_confidence numeric(5,4),
  raw_ocr jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table receipt_items (
  id uuid primary key default gen_random_uuid(),
  receipt_id text not null references receipts(id) on delete cascade,
  line_no integer not null,
  name text not null,
  quantity numeric(12,3) not null default 1,
  total_price numeric(14,2) not null,
  vat_rate numeric(6,3),
  vat_amount numeric(14,2),
  discount_amount numeric(14,2),
  unique(receipt_id, line_no)
);

create table analyses (
  id text primary key,
  owner_id uuid not null references users(id) on delete cascade,
  analysis_type text not null,
  target_id text,
  summary text not null,
  top_category text not null,
  savings_tips jsonb not null default '[]',
  analysis text not null,
  receipt_ids jsonb not null default '[]',
  provider text,
  created_at timestamptz not null default now()
);

create table ai_usage_monthly (
  user_id uuid not null references users(id) on delete cascade,
  usage_month date not null,
  personal_analyses_used integer not null default 0,
  corporate_entities jsonb not null default '{}',
  primary key(user_id, usage_month)
);

create table jobs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references users(id) on delete cascade,
  kind text not null,
  status job_status not null default 'queued',
  payload jsonb not null,
  result jsonb,
  attempts integer not null default 0,
  max_attempts integer not null default 3,
  available_at timestamptz not null default now(),
  locked_at timestamptz,
  locked_by text,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table idempotency_keys (
  owner_id uuid not null references users(id) on delete cascade,
  key text not null,
  request_hash char(64) not null,
  status_code integer,
  response jsonb,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  primary key(owner_id, key)
);

create table audit_logs (
  id bigserial primary key,
  actor_id uuid references users(id) on delete set null,
  event_type text not null,
  entity_type text,
  entity_id text,
  ip inet,
  user_agent text,
  details jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create table if not exists schema_migrations (
  filename text primary key,
  applied_at timestamptz not null default now()
);

create index receipts_owner_date_idx on receipts(owner_id, receipt_date desc);
create index receipts_customer_idx on receipts(customer_id) where customer_id is not null;
create index receipts_project_idx on receipts(project_id) where project_id is not null;
create index receipts_category_idx on receipts(owner_id, category);
create index jobs_claim_idx on jobs(status, available_at) where status in ('queued','failed');
create index audit_logs_created_idx on audit_logs(created_at desc);
create index folder_members_user_idx on folder_members(user_id, status);
create index organization_members_user_idx on organization_members(user_id, status);

commit;
