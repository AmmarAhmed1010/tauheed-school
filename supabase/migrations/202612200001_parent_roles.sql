-- Apply before deploying the parent portal.
alter table public.school_accounts drop constraint if exists school_accounts_role_check;
alter table public.school_accounts drop constraint if exists school_accounts_check;
alter table public.school_accounts drop constraint if exists school_accounts_link_check;
alter table public.school_accounts add column if not exists student_ids text[] not null default '{}';

-- Preserve old student mappings for review before removing school access.
create table if not exists public.school_legacy_student_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  person_id text,
  archived_at timestamptz not null default now()
);
alter table public.school_legacy_student_accounts enable row level security;
revoke all on public.school_legacy_student_accounts from public, anon, authenticated;
grant all on public.school_legacy_student_accounts to service_role;
insert into public.school_legacy_student_accounts(user_id, person_id)
  select user_id, person_id from public.school_accounts where role = 'Student'
  on conflict (user_id) do nothing;
-- Existing principals become School Admins. Student accounts lose school access.
delete from public.school_accounts where role = 'Student';
update public.school_accounts set role = 'Management' where role = 'Principal';
alter table public.school_accounts add constraint school_accounts_role_check
  check (role in ('Management','IT','Teacher','Parent'));
alter table public.school_accounts add constraint school_accounts_link_check
  check ((role <> 'Teacher' or person_id is not null)
    and (role <> 'Parent' or cardinality(student_ids) > 0));
