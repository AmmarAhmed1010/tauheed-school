-- Run in the Supabase SQL editor or with the Supabase CLI.
create table if not exists public.school_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('Management','Principal','IT','Teacher','Student')),
  person_id text,
  check (role not in ('Teacher','Student') or person_id is not null)
);
create table if not exists public.school_state (
  id text primary key,
  revision bigint not null default 0,
  data jsonb not null check (jsonb_typeof(data) = 'object'),
  updated_at timestamptz not null default now()
);
alter table public.school_accounts enable row level security;
alter table public.school_state enable row level security;
-- All access goes through the authenticated Next.js server.
revoke all on public.school_accounts, public.school_state from anon, authenticated;
grant all on public.school_accounts, public.school_state to service_role;
