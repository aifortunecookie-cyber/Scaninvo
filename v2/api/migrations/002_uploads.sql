begin;
create table uploads (
  key text primary key,
  owner_id uuid not null references users(id) on delete cascade,
  mime_type text not null,
  size_bytes bigint not null,
  sha256 char(64) not null,
  created_at timestamptz not null default now(),
  attached_at timestamptz
);
create index uploads_owner_idx on uploads(owner_id,created_at desc);
commit;
