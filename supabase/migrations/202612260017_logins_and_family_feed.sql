-- Phone logins, a notification for every attendance mark, fee notifications,
-- the in-app family feed, and voucher generation for one class.
--
-- 1. Logins. Parents and teachers sign in with their Pakistani mobile number.
--    Each account may carry one number. The School Admin can read the
--    password the school set, so it can be passed on; once the person changes
--    it, the copy is cleared and only a reset gives the school a new one.
--
-- 2. Attendance. Parents asked to hear about Present as well, so every mark
--    queues one message naming the child, the mark and the day. The mark is
--    re-checked at send time, so a message whose mark was corrected before it
--    went out reaches nobody; the correction sends its own.
--
-- 3. Leave decisions. The app records a refusal as Declined, which the trigger
--    never matched, so a declined parent was never told.
--
-- 4. Fees. A new voucher and a received payment each notify the child's
--    parents. Vouchers only change through the records procedures, so these
--    insert triggers fire once per real voucher or payment.
--
-- 5. Family feed. The outbox already holds every message with its audience, so
--    the web notifications panel reads it back for the signed-in parent. A
--    parent sees the same messages whether or not a phone is registered.
--
-- 6. Vouchers for one class, at each student's own monthly fee, for the class
--    print screen. The school-wide form and its typed amount are gone.
begin;

create table public.school_account_logins (
  user_id uuid primary key,
  phone text unique check (phone ~ '^\+923\d{9}$'),
  password text check (password is null or length(password) between 6 and 128),
  password_source text not null default 'default'
    check (password_source in ('default','admin','changed')),
  updated_at timestamptz not null default now()
);
alter table public.school_account_logins enable row level security;
revoke all on public.school_account_logins from public, anon, authenticated;
grant all on public.school_account_logins to service_role;

create or replace function public.school_push_recipients(p_school text, p_audience jsonb)
returns table(user_id uuid) language sql stable set search_path = public, pg_temp as $$
  select distinct c.user_id from public.parent_children c
    join public.school_attendance_marks m
      on m.school_id = p_school and m.student_id = c.student_id
    where p_audience->>'kind' = 'attendance'
      and c.student_id = p_audience->>'studentId'
      and m.register_id = p_audience->>'registerId'
      -- Messages queued before this migration carry no status and were only
      -- ever queued for Absent or Late.
      and m.status = coalesce(p_audience->>'status', case when m.status in ('Absent','Late') then m.status end)
  union
  select c.user_id from public.parent_children c
    where p_audience->>'kind' = 'student' and c.student_id = p_audience->>'studentId'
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

create or replace function public.school_attendance_message(p_school text, p_register text, p_student text, p_status text)
returns void language sql set search_path = public, pg_temp as $$
  select public.school_queue_push(p_school,
    jsonb_build_object('kind','attendance','registerId',p_register,'studentId',p_student,'status',p_status),
    'Attendance: ' || p_status,
    coalesce((select s.name from public.school_students s where s.school_id = p_school and s.id = p_student), 'Your child')
      || ' was marked ' || lower(p_status)
      || coalesce(' on ' || (select to_char(r.date, 'FMDay DD Mon') from public.school_attendance_registers r
        where r.school_id = p_school and r.id = p_register), ' today') || '.',
    jsonb_build_object('tab','Attendance'));
$$;

create or replace function public.school_push_on_attendance() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public.school_attendance_message(m.school_id, m.register_id, m.student_id, m.status)
  from (select distinct school_id, register_id, student_id, status from marked) m;
  return null;
end $$;

create or replace function public.school_push_on_attendance_change() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public.school_attendance_message(m.school_id, m.register_id, m.student_id, m.status)
  from (select distinct n.school_id, n.register_id, n.student_id, n.status from marked n
          join prior o on o.school_id = n.school_id and o.id = n.id
         where o.status is distinct from n.status) m;
  return null;
end $$;

create or replace function public.school_push_on_request() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare recipient uuid;
begin
  if new.status not in ('Approved','Declined','Rejected') or (tg_op = 'UPDATE' and old.status = new.status)
    then return null; end if;
  for recipient in
    select a.user_id from public.school_accounts a
      where new.requester_role = 'Teacher'
        and a.role = 'Teacher' and a.person_id = new.requester_id
    union
    select c.user_id from public.parent_children c
      where new.requester_role in ('Parent','Student') and c.student_id = new.requester_id
  loop
    perform public.school_queue_push(new.school_id,
      jsonb_build_object('kind','account','userId',recipient,'requestId',new.id,'status',new.status),
      coalesce(nullif(trim(new.name),''),'Request') || ' ' || lower(new.status),
      'Your request for ' || to_char(new.from_date,'DD Mon')
        || case when new.to_date is distinct from new.from_date then ' to ' || to_char(new.to_date,'DD Mon') else '' end
        || ' has been ' || lower(new.status) || '.'
        || coalesce(' Note: ' || nullif(trim(new.decision_note),''), ''),
      jsonb_build_object('tab','Leave'));
  end loop;
  return null;
end $$;

create or replace function public.school_money(p_amount numeric) returns text
language sql immutable set search_path = public, pg_temp as $$
  select 'PKR ' || case when p_amount = trunc(p_amount) then to_char(p_amount, 'FM999,999,999,990')
    else to_char(p_amount, 'FM999,999,999,990.00') end;
$$;

create function public.school_push_on_fee() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public.school_queue_push(f.school_id,
    jsonb_build_object('kind','student','studentId',f.student_id,'feeId',f.id),
    'Fee voucher issued',
    coalesce(s.name,'Your child') || '''s fee for '
      || to_char(to_date(f.month || '-01','YYYY-MM-DD'),'FMMonth YYYY') || ' is '
      || public.school_money(f.amount) || coalesce(', due ' || to_char(f.due_date,'DD Mon'), '') || '.',
    jsonb_build_object('tab','Fees'))
  from issued f
  left join public.school_students s on s.school_id = f.school_id and s.id = f.student_id;
  return null;
end $$;

create trigger school_push_fee_insert after insert on public.school_fees
  referencing new table as issued for each statement
  execute function public.school_push_on_fee();

create function public.school_push_on_payment() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public.school_queue_push(p.school_id,
    jsonb_build_object('kind','student','studentId',f.student_id,'paymentId',p.id),
    'Fee payment received',
    public.school_money(p.amount) || ' received for ' || coalesce(s.name,'your child') || '''s '
      || to_char(to_date(f.month || '-01','YYYY-MM-DD'),'FMMonth YYYY') || ' fee.',
    jsonb_build_object('tab','Fees'))
  from paid p
  join public.school_fees f on f.school_id = p.school_id and f.id = p.fee_id
  left join public.school_students s on s.school_id = f.school_id and s.id = f.student_id
  where p.amount > 0;
  return null;
end $$;

create trigger school_push_payment_insert after insert on public.school_fee_payments
  referencing new table as paid for each statement
  execute function public.school_push_on_payment();

create function public.school_family_feed(p_school text, p_user uuid, p_limit integer default 20)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('items', coalesce(jsonb_agg(item order by created_at desc, id desc), '[]'::jsonb))
  from (
    select o.id, o.created_at, jsonb_build_object(
        'id', o.id::text, 'title', o.title, 'content', o.body,
        'date', to_char(o.created_at at time zone 'Asia/Karachi', 'YYYY-MM-DD'),
        'createdAt', o.created_at, 'tab', o.payload->>'tab',
        'kind', o.audience->>'kind', 'studentIds',
        case when o.audience ? 'studentId' then jsonb_build_array(o.audience->>'studentId') else '[]'::jsonb end) item
    from (select * from public.school_push_outbox
           where school_id = p_school and created_at > now() - interval '60 days'
           order by created_at desc, id desc limit 400) o
    where exists(select 1 from public.school_push_recipients(p_school, o.audience) r where r.user_id = p_user)
    order by o.created_at desc, o.id desc
    limit greatest(1, least(coalesce(p_limit, 20), 50))
  ) feed;
$$;

revoke all on function public.school_family_feed(text,uuid,integer) from public, anon, authenticated;
grant execute on function public.school_family_feed(text,uuid,integer) to service_role;
revoke all on function public.school_attendance_message(text,text,text,text) from public, anon, authenticated;
revoke all on function public.school_push_on_fee() from public, anon, authenticated;
revoke all on function public.school_push_on_payment() from public, anon, authenticated;

-- One voucher per active student per month, optionally for one class only.
-- Students without a monthly fee are skipped and counted, so the screen can say
-- who still needs one.
create function public.school_generate_vouchers(p_school text, p_role text, p_actor uuid, p_month text, p_class text)
returns jsonb language plpgsql set search_path = public, pg_temp as $$
declare rev bigint; made integer := 0; missing integer := 0; first_day date;
begin
  if p_role is distinct from 'Management' then raise exception 'School management access required'; end if;
  if p_month !~ '^\d{4}-(0[1-9]|1[0-2])$' then raise exception 'Choose a valid month'; end if;
  first_day := (p_month || '-01')::date;
  select revision into rev from public.school_workspaces where id=p_school for update;
  if not found then raise exception 'School workspace unavailable'; end if;
  if p_class is not null and not exists(select 1 from public.school_classes where school_id=p_school and id=p_class)
    then raise exception 'Choose a valid class'; end if;
  insert into public.school_fees(school_id,id,sort_index,student_id,month,amount,due_date)
    select p_school,gen_random_uuid()::text,0,s.id,p_month,s.monthly_fee,
      case when s.admission_date is not null and s.admission_date > first_day
        then s.admission_date + 10 else first_day + 9 end
      from public.school_students s
      join public.school_classes c on c.school_id=s.school_id and c.id=s.class_id
      join public.school_branches b on b.school_id=c.school_id and b.id=c.branch_id
      where s.school_id=p_school and s.status='Active' and b.active and s.monthly_fee is not null
        and (p_class is null or s.class_id = p_class)
        and (s.admission_date is null
          or s.admission_date <= (first_day + interval '1 month' - interval '1 day')::date)
        and not exists(select 1 from public.school_fees f
          where f.school_id=p_school and f.student_id=s.id and f.month=p_month);
  get diagnostics made = row_count;
  select count(*) into missing from public.school_students s
    where s.school_id=p_school and s.status='Active' and s.monthly_fee is null
      and (p_class is null or s.class_id = p_class);
  if made > 0 then
    update public.school_workspaces set revision=revision+1,updated_at=now() where id=p_school returning revision into rev;
    insert into public.school_audit_events(school_id,revision,actor_id,action) values(p_school,rev,p_actor,'fees.generate');
  end if;
  return jsonb_build_object('revision',rev,'id',p_month,'created',made,'missingFee',missing);
end $$;

create or replace function public.school_generate_vouchers(p_school text, p_role text, p_actor uuid, p_month text)
returns jsonb language sql set search_path = public, pg_temp as $$
  select public.school_generate_vouchers(p_school, p_role, p_actor, p_month, null::text);
$$;

revoke all on function public.school_generate_vouchers(text,text,uuid,text,text) from public, anon, authenticated;

-- Copied from 202612200009; fees.generate now passes the optional class.
create or replace function public.school_write_records(p_school text,p_role text,p_person text,p_actor uuid,p_revision bigint,p_action text,p_input jsonb)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare result jsonb; fee_value numeric; admitted date;
begin
  if p_action='fee.pay' then return public.school_confirm_payment(p_school,p_role,p_actor,p_revision,p_input); end if;
  if p_action='fee.reverse' then return public.school_reverse_payment(p_school,p_role,p_actor,p_revision,p_input); end if;
  if p_action='fees.generate' then return public.school_generate_vouchers(p_school,p_role,p_actor,
    coalesce(p_input->>'month',''),nullif(p_input->>'classId','')); end if;
  if p_action in ('student.create','student.update') then
    if p_role is distinct from 'Management' then raise exception 'School management access required'; end if;
    if p_action='student.create' and not (p_input ? 'monthlyFee' and p_input ? 'admissionDate')
      then raise exception 'Enter the monthly fee in PKR and the admission date'; end if;
    if p_input ? 'monthlyFee' then
      fee_value := nullif(p_input->>'monthlyFee','')::numeric;
      if fee_value is null or fee_value='NaN'::numeric or fee_value<0
        or fee_value<>round(fee_value,2) or fee_value>999999999999.99
        then raise exception 'Enter a valid monthly fee in PKR'; end if;
    end if;
    if p_input ? 'admissionDate' then
      admitted := nullif(p_input->>'admissionDate','')::date;
      if admitted is null or admitted>(now() at time zone 'Asia/Karachi')::date
        then raise exception 'Enter an admission date that is not in the future'; end if;
    end if;
    result := public.school_write_records_previous(p_school,p_role,p_person,p_actor,p_revision,p_action,
      p_input - 'monthlyFee' - 'admissionDate');
    if result ? 'conflict' then return result; end if;
    if p_input ? 'monthlyFee' then
      update public.school_students set monthly_fee=fee_value
        where school_id=p_school and id=result->>'id';
    end if;
    if p_input ? 'admissionDate' then
      update public.school_students set admission_date=admitted
        where school_id=p_school and id=result->>'id';
    end if;
    return result;
  end if;
  return public.school_write_records_previous(p_school,p_role,p_person,p_actor,p_revision,p_action,p_input);
end $$;

commit;
