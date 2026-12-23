-- Push notifications.
--
-- A serverless request cannot keep working after it has answered, so nothing
-- sends a push inline. Every event writes to an outbox instead, and the nightly
-- cron that generates fee vouchers drains it. That also means an attendance
-- register still saves when Expo is down.
--
-- The outbox stores who a message is for, never the tokens themselves. Tokens
-- are resolved when the message is actually sent, so a parent who is linked to a
-- child after the event still hears about it, and one who is unlinked does not.
begin;

create table public.school_push_devices (
  school_id text not null references public.school_workspaces(id),
  user_id uuid not null references public.school_accounts(user_id) on delete cascade,
  token text not null check (length(token) between 1 and 400),
  platform text not null check (platform in ('ios','android','web')),
  updated_at timestamptz not null default now(),
  -- One token is one installation, whoever last signed in on it.
  primary key (school_id, token)
);
create index on public.school_push_devices(school_id, user_id);

create table public.school_push_outbox (
  id bigint generated always as identity primary key,
  school_id text not null references public.school_workspaces(id),
  created_at timestamptz not null default now(),
  audience jsonb not null,
  title text not null check (length(title) between 1 and 120),
  body text not null check (length(body) between 1 and 400),
  payload jsonb not null default '{}'::jsonb,
  attempts integer not null default 0,
  settled_at timestamptz,
  last_error text
);
-- While a message is still waiting, a repeat of the same event coalesces into it
-- rather than sending a parent the same thing twice.
create unique index on public.school_push_outbox(school_id, audience) where settled_at is null;
create index on public.school_push_outbox(school_id, id) where settled_at is null;

alter table public.school_push_devices enable row level security;
alter table public.school_push_outbox enable row level security;
revoke all on public.school_push_devices, public.school_push_outbox from public, anon, authenticated;
grant all on public.school_push_devices, public.school_push_outbox to service_role;
grant usage, select on all sequences in schema public to service_role;

-- A device registers on sign-in and is forgotten on sign-out.
create function public.school_register_push_device(p_school text, p_user uuid,
  p_token text, p_platform text) returns jsonb
language plpgsql set search_path = public, pg_temp as $$
begin
  if not exists(select 1 from public.school_accounts where user_id = p_user)
    then raise exception 'School account required'; end if;
  if coalesce(p_token,'') = '' then raise exception 'A device token is required'; end if;
  if p_platform not in ('ios','android','web') then raise exception 'Unknown device platform'; end if;
  insert into public.school_push_devices(school_id,user_id,token,platform)
    values(p_school,p_user,p_token,p_platform)
    on conflict (school_id,token) do update
      set user_id = excluded.user_id, platform = excluded.platform, updated_at = now();
  return jsonb_build_object('registered', true);
end $$;

create function public.school_forget_push_device(p_school text, p_user uuid, p_token text)
returns jsonb language sql set search_path = public, pg_temp as $$
  with gone as (
    delete from public.school_push_devices
    where school_id = p_school and token = p_token and user_id = p_user returning 1)
  select jsonb_build_object('removed', (select count(*) from gone));
$$;

-- Who a queued message is for. Resolved at send time, not when it was queued.
create function public.school_push_recipients(p_school text, p_audience jsonb)
returns table(user_id uuid) language sql stable set search_path = public, pg_temp as $$
  select distinct c.user_id from public.parent_children c
    join public.school_attendance_marks m
      on m.school_id = p_school and m.student_id = c.student_id
    where p_audience->>'kind' = 'attendance'
      and m.register_id = p_audience->>'registerId'
      and m.status in ('Absent','Late')
  union
  select a.user_id from public.school_accounts a
    where p_audience->>'kind' = 'notice'
      and public.school_notice_targeted(p_school, a.role, a.person_id,
        coalesce((select array_agg(c.student_id) from public.parent_children c
          where c.user_id = a.user_id), '{}'::text[]),
        p_audience->>'noticeId')
  union
  select a.user_id from public.school_accounts a
    where p_audience->>'kind' = 'account' and a.user_id = (p_audience->>'userId')::uuid;
$$;

-- Messages the cron should send, with their tokens. Claiming a message counts an
-- attempt, so a message that keeps failing is given up on rather than retried
-- for ever.
create function public.school_push_due(p_school text, p_limit integer default 50)
returns jsonb language plpgsql set search_path = public, pg_temp as $$
declare claimed bigint[];
begin
  select coalesce(array_agg(id), '{}'::bigint[]) into claimed from (
    select id from public.school_push_outbox
    where school_id = p_school and settled_at is null and attempts < 5
    order by id limit least(greatest(coalesce(p_limit,50),1),200) for update skip locked) due;
  if cardinality(claimed) = 0 then return jsonb_build_object('items','[]'::jsonb); end if;
  update public.school_push_outbox set attempts = attempts + 1 where id = any(claimed);
  -- Anything that has now used up its attempts is settled as failed, so the
  -- outbox cannot grow without bound.
  update public.school_push_outbox set settled_at = now(),
    last_error = coalesce(last_error,'Gave up after 5 attempts')
    where id = any(claimed) and attempts >= 5 and settled_at is null;
  return jsonb_build_object('items', coalesce((
    select jsonb_agg(jsonb_build_object('id',o.id,'title',o.title,'body',o.body,
      'payload',o.payload,'tokens',coalesce((
        select jsonb_agg(distinct d.token) from public.school_push_devices d
        where d.school_id = p_school
          and d.user_id in (select r.user_id from public.school_push_recipients(p_school,o.audience) r)),
        '[]'::jsonb)) order by o.id)
    from public.school_push_outbox o where o.id = any(claimed)), '[]'::jsonb));
end $$;

create function public.school_push_settle(p_school text, p_ids bigint[], p_error text default null)
returns jsonb language sql set search_path = public, pg_temp as $$
  with done as (
    update public.school_push_outbox set settled_at = now(), last_error = p_error
    where school_id = p_school and id = any(p_ids) and settled_at is null returning 1)
  select jsonb_build_object('settled', (select count(*) from done));
$$;

-- Expo reports a token that no longer belongs to an install. Keeping it would
-- waste a slot in every later batch.
create function public.school_forget_push_tokens(p_school text, p_tokens text[])
returns jsonb language sql set search_path = public, pg_temp as $$
  with gone as (
    delete from public.school_push_devices
    where school_id = p_school and token = any(p_tokens) returning 1)
  select jsonb_build_object('removed', (select count(*) from gone));
$$;

create function public.school_queue_push(p_school text, p_audience jsonb,
  p_title text, p_body text, p_payload jsonb default '{}'::jsonb) returns void
language sql set search_path = public, pg_temp as $$
  insert into public.school_push_outbox(school_id,audience,title,body,payload)
    values(p_school,p_audience,left(p_title,120),left(p_body,400),coalesce(p_payload,'{}'::jsonb))
    on conflict (school_id,audience) where settled_at is null do nothing;
$$;

-- The three triggers. They sit on the tables rather than in the write paths,
-- because attendance, notices and leave decisions are each written by both the
-- records API and the legacy whole-workspace save.
create function public.school_push_on_attendance() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public.school_queue_push(m.school_id,
    jsonb_build_object('kind','attendance','registerId',m.register_id),
    'Attendance recorded',
    'Your child was marked absent or late today. Open the app for the register.',
    jsonb_build_object('tab','Attendance'))
  from (select distinct school_id, register_id from marked where status in ('Absent','Late')) m;
  return null;
end $$;
-- A transition table may only serve one event, so insert and update get a
-- trigger each over the same function.
create trigger school_push_attendance_insert after insert on public.school_attendance_marks
  referencing new table as marked for each statement
  execute function public.school_push_on_attendance();
create trigger school_push_attendance_update after update on public.school_attendance_marks
  referencing new table as marked for each statement
  execute function public.school_push_on_attendance();

create function public.school_push_on_notice() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.status = 'Published' and new.date <= (now() at time zone 'Asia/Karachi')::date
    and (tg_op = 'INSERT' or old.status is distinct from 'Published') then
    perform public.school_queue_push(new.school_id,
      jsonb_build_object('kind','notice','noticeId',new.id),
      new.title, coalesce(nullif(left(new.content,400),''),'A new notice has been published.'),
      jsonb_build_object('tab','Notices'));
  end if;
  return null;
end $$;
create trigger school_push_notice after insert or update on public.school_notices
  for each row execute function public.school_push_on_notice();

create function public.school_push_on_request() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare recipient uuid;
begin
  if new.status not in ('Approved','Rejected') or (tg_op = 'UPDATE' and old.status = new.status)
    then return null; end if;
  -- The request names a teacher; the push goes to whoever signs in as them.
  select a.user_id into recipient from public.school_accounts a
    where a.role = 'Teacher' and a.person_id = new.person limit 1;
  if recipient is null then return null; end if;
  perform public.school_queue_push(new.school_id,
    jsonb_build_object('kind','account','userId',recipient,'requestId',new.id),
    'Leave request ' || lower(new.status),
    'Your leave request from ' || to_char(new.from_date,'DD Mon') || ' has been '
      || lower(new.status) || '.',
    jsonb_build_object('tab','Leave requests'));
  return null;
end $$;
create trigger school_push_request after insert or update on public.school_requests
  for each row execute function public.school_push_on_request();

revoke all on function public.school_register_push_device(text,uuid,text,text),
  public.school_forget_push_device(text,uuid,text),
  public.school_push_recipients(text,jsonb),
  public.school_push_due(text,integer),
  public.school_push_settle(text,bigint[],text),
  public.school_forget_push_tokens(text,text[]),
  public.school_queue_push(text,jsonb,text,text,jsonb) from public, anon, authenticated;
grant execute on function public.school_register_push_device(text,uuid,text,text),
  public.school_forget_push_device(text,uuid,text),
  public.school_push_recipients(text,jsonb),
  public.school_push_due(text,integer),
  public.school_push_settle(text,bigint[],text),
  public.school_forget_push_tokens(text,text[]),
  public.school_queue_push(text,jsonb,text,text,jsonb) to service_role;

commit;
