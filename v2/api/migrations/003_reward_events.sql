begin;
create table reward_events (
  event_id text primary key,
  user_id uuid not null references users(id) on delete cascade,
  source text not null default 'client_transition',
  created_at timestamptz not null default now()
);
create index reward_events_user_idx on reward_events(user_id,created_at desc);
commit;
