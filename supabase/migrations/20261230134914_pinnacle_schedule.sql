create schema if not exists extensions;
create extension if not exists btree_gist with schema extensions;

create table public.pinnacle_slots (
  id text primary key,
  room text not null,
  date date not null,
  start integer not null,
  "end" integer not null,
  status text not null check (status in ('pending', 'blocked', 'released')),
  name text,
  email text,
  delivery text check (delivery in ('queued', 'sending', 'sent', 'failed')),
  check (start >= 8 and start < "end" and "end" <= 24),
  check (email is null or "end" - start <= 4),
  constraint no_overlapping_slots exclude using gist (
    room with =, date with =, int4range(start, "end", '[)') with &&
  ) where (status <> 'released')
);

create index pinnacle_schedule_date on public.pinnacle_slots (date, start, room)
  where status <> 'released';

create table public.pinnacle_sessions (
  token_hash text primary key,
  expires_at timestamptz not null
);

create table public.pinnacle_login_attempts (
  ip_hash text not null,
  attempted_at timestamptz not null default now()
);

alter table public.pinnacle_slots enable row level security;
alter table public.pinnacle_sessions enable row level security;
alter table public.pinnacle_login_attempts enable row level security;

revoke all on public.pinnacle_slots, public.pinnacle_sessions, public.pinnacle_login_attempts
  from public, anon, authenticated;
grant select, insert, update on public.pinnacle_slots to service_role;
grant select, insert, delete on public.pinnacle_sessions, public.pinnacle_login_attempts to service_role;
