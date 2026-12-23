begin;

-- Fee schedule. Adds per-student fee setup, voucher due dates, partial
-- payments, payment reversal and automatic monthly generation.
--
-- Payment reversal is recorded as a contra entry: the original payment row and
-- its receipt are preserved and a matching negative payment is written against
-- the same voucher. Every existing balance is a sum over school_fee_payments,
-- so a reversal nets out without changing any other query.

alter table public.school_students
  add column monthly_fee numeric(14,2)
    check (monthly_fee >= 0 and monthly_fee <= 999999999999.99),
  add column admission_date date;
alter table public.school_fees add column due_date date;

-- Existing vouchers keep the standard schedule.
update public.school_fees set due_date = (month || '-10')::date
  where due_date is null and month ~ '^\d{4}-(0[1-9]|1[0-2])$';

-- Any insert path that does not state a due date gets the standard 10th.
-- Automatic generation states its own date for a mid-month admission.
create function public.school_fee_due_date() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if new.due_date is null and new.month ~ '^\d{4}-(0[1-9]|1[0-2])$'
    then new.due_date := (new.month || '-10')::date; end if;
  return new;
end $$;
create trigger school_fee_due before insert on public.school_fees
  for each row execute function public.school_fee_due_date();

-- A reversal is a negative entry, so payments may no longer be positive-only.
-- Zero stays invalid. The constraint name is resolved rather than assumed.
do $block$ declare c text; begin
  for c in select conname from pg_constraint
    where conrelid='public.school_fee_payments'::regclass and contype='c'
      and pg_get_constraintdef(oid) like '%amount > %'
  loop execute format('alter table public.school_fee_payments drop constraint %I', c); end loop;
end $block$;
alter table public.school_fee_payments
  add constraint school_fee_payment_amount_nonzero check (amount <> 0);

create table public.school_payment_reversals (
  school_id text not null,
  payment_id text not null,
  reversal_id text not null,
  reason text not null check (btrim(reason) <> '' and length(reason) <= 500),
  reversed_at timestamptz not null default now(),
  actor_id uuid,
  primary key (school_id, payment_id),
  unique (school_id, reversal_id),
  foreign key (school_id, payment_id) references public.school_fee_payments(school_id, id),
  foreign key (school_id, reversal_id) references public.school_fee_payments(school_id, id)
);
alter table public.school_payment_reversals enable row level security;
revoke all on public.school_payment_reversals from public, anon, authenticated;
grant all on public.school_payment_reversals to service_role;


-- Copied from 202612200007 with the fee-setup columns excluded, so a legacy
-- workspace save can never blank them.
create or replace function public.school_sync_relation(p_school text, p_table text, p_rows jsonb)
returns void language plpgsql set search_path=public,pg_temp as $$
declare cols text[]; updates text; encoded jsonb;
begin
  if not exists(select 1 from public.school_relation_catalog() c where c.table_name=p_table)
    then raise exception 'Unknown school relation'; end if;
  if jsonb_typeof(p_rows)<>'array' then raise exception 'Expected an array'; end if;
  select array_agg(a.attname::text order by a.attnum),
    string_agg(format('%I = excluded.%I',a.attname,a.attname),', ' order by a.attnum)
    into cols,updates from pg_attribute a
    where a.attrelid=format('public.%I',p_table)::regclass and a.attnum>0 and not a.attisdropped
      and a.attname not in ('school_id','sort_index','extra','id','scan_code',
        'monthly_fee','admission_date','due_date');
  cols := array_append(cols,'id');
  updates := 'sort_index = excluded.sort_index, extra = excluded.extra' ||
    case when updates is null then '' else ', ' || updates end;
  select coalesce(jsonb_agg(public.school_encode_row(r,cols,p_school,(n-1)::integer) order by n),'[]'::jsonb)
    into encoded from jsonb_array_elements(p_rows) with ordinality a(r,n);
  execute format('delete from public.%I t where school_id=$1 and id not in
    (select x->>''id'' from jsonb_array_elements($2) x)',p_table) using p_school,encoded;
  execute format('insert into public.%I as t select * from jsonb_populate_recordset(null::public.%I, $1)
    on conflict (school_id,id) do update set %s where to_jsonb(t) is distinct from to_jsonb(excluded)',
    p_table,p_table,updates) using encoded;
end $$;


-- An admin reverses an incorrect payment with a reason. The original entry
-- stays, so the voucher keeps its full history.
create function public.school_reverse_payment(p_school text, p_role text, p_actor uuid, p_revision bigint, p_input jsonb)
returns jsonb language plpgsql set search_path = public, pg_temp as $$
declare rev bigint; req text := p_input->>'requestId'; source text := p_input->>'paymentId';
  why text := btrim(coalesce(p_input->>'reason','')); original public.school_fee_payments%rowtype;
begin
  if p_role is distinct from 'Management' or p_actor is null then raise exception 'School management access required'; end if;
  if req is null or req !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    or source is null or source = '' or length(why) not between 1 and 500 then
    raise exception 'Enter a reason for the reversal';
  end if;
  select revision into rev from public.school_workspaces where id=p_school for update;
  if not found then raise exception 'School workspace unavailable'; end if;
  -- Replaying an acknowledged reversal must never reverse twice.
  if exists(select 1 from public.school_payment_reversals where school_id=p_school and reversal_id=req) then
    return jsonb_build_object('revision',rev,
      'id',(select payment_id from public.school_payment_reversals where school_id=p_school and reversal_id=req),
      'replayed',true);
  end if;
  if p_revision is distinct from rev then return jsonb_build_object('conflict',true,'revision',rev); end if;
  select * into original from public.school_fee_payments where school_id=p_school and id=source for update;
  if not found then raise exception 'Payment not found'; end if;
  if original.amount <= 0 then raise exception 'This entry is already a reversal'; end if;
  if exists(select 1 from public.school_payment_reversals where school_id=p_school and payment_id=source)
    then raise exception 'This payment is already reversed'; end if;
  insert into public.school_fee_payments(school_id,id,sort_index,fee_id,amount,date,reference)
    values(p_school,req,0,original.fee_id,-original.amount,
      (now() at time zone 'Asia/Karachi')::date,left('Reversal: ' || why,300));
  insert into public.school_payment_reversals(school_id,payment_id,reversal_id,reason,actor_id)
    values(p_school,source,req,why,p_actor);
  update public.school_workspaces set revision=revision+1,updated_at=now() where id=p_school returning revision into rev;
  insert into public.school_audit_events(school_id,revision,actor_id,action) values(p_school,rev,p_actor,'fee.reverse');
  return jsonb_build_object('revision',rev,'id',original.fee_id,'created',1);
end $$;

-- One voucher per active student per month. Safe to retry: a student who
-- already has a voucher for the month is skipped, so a missed or repeated run
-- never duplicates. Takes the workspace lock so concurrent runs serialise.
create function public.school_generate_vouchers(p_school text, p_role text, p_actor uuid, p_month text)
returns jsonb language plpgsql set search_path = public, pg_temp as $$
declare rev bigint; made integer := 0; first_day date;
begin
  if p_role is distinct from 'Management' then raise exception 'School management access required'; end if;
  if p_month !~ '^\d{4}-(0[1-9]|1[0-2])$' then raise exception 'Choose a valid month'; end if;
  first_day := (p_month || '-01')::date;
  select revision into rev from public.school_workspaces where id=p_school for update;
  if not found then raise exception 'School workspace unavailable'; end if;
  insert into public.school_fees(school_id,id,sort_index,student_id,month,amount,due_date)
    select p_school,gen_random_uuid()::text,0,s.id,p_month,s.monthly_fee,
      -- Joining after the 1st: the first payment falls due ten days after
      -- admission. Every other month uses the standard 10th.
      case when s.admission_date is not null and s.admission_date > first_day
        then s.admission_date + 10 else first_day + 9 end
      from public.school_students s
      join public.school_classes c on c.school_id=s.school_id and c.id=s.class_id
      join public.school_branches b on b.school_id=c.school_id and b.id=c.branch_id
      where s.school_id=p_school and s.status='Active' and b.active and s.monthly_fee is not null
        and (s.admission_date is null
          or s.admission_date <= (first_day + interval '1 month' - interval '1 day')::date)
        and not exists(select 1 from public.school_fees f
          where f.school_id=p_school and f.student_id=s.id and f.month=p_month);
  get diagnostics made = row_count;
  if made > 0 then
    update public.school_workspaces set revision=revision+1,updated_at=now() where id=p_school returning revision into rev;
    insert into public.school_audit_events(school_id,revision,actor_id,action) values(p_school,rev,p_actor,'fees.generate');
  end if;
  return jsonb_build_object('revision',rev,'id',p_month,'created',made);
end $$;


-- Copied from 202612200007. Partial payments are accepted up to the balance.
create or replace function public.school_confirm_payment(p_school text,p_role text,p_actor uuid,p_revision bigint,p_input jsonb)
returns jsonb language plpgsql set search_path=public,pg_temp as $$
declare rev bigint; target text := p_input->>'id'; req text := p_input->>'requestId';
  value numeric := (p_input->>'amount')::numeric; due numeric; old_payment public.school_fee_payments%rowtype;
  receipt jsonb; day date := (p_input->>'date')::date; ref text := trim(coalesce(p_input->>'reference',''));
begin
  if p_role is distinct from 'Management' or p_actor is null then raise exception 'School management access required'; end if;
  if req is null or req !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    or value is null or value='NaN'::numeric or value<=0 or value<>round(value,2)
    or day is null or day>(now() at time zone 'Asia/Karachi')::date or length(ref) not between 1 and 300 then
    raise exception 'Enter a valid payment';
  end if;
  select revision into rev from public.school_workspaces where id=p_school for update;
  if not found then raise exception 'School workspace unavailable'; end if;
  select * into old_payment from public.school_fee_payments where school_id=p_school and id=req;
  if found then
    if old_payment.fee_id<>target or old_payment.amount<>value or old_payment.date<>day or old_payment.reference<>ref
      or not exists(select 1 from public.school_payment_receipts where school_id=p_school and payment_id=req and actor_id=p_actor)
      then raise exception 'Payment request does not match'; end if;
    select snapshot into receipt from public.school_payment_receipts where school_id=p_school and payment_id=req;
    return jsonb_build_object('revision',rev,'id',target,'replayed',true,'receipt',receipt);
  end if;
  if p_revision is distinct from rev then return jsonb_build_object('conflict',true,'revision',rev); end if;
  select f.amount-coalesce((select sum(p.amount) from public.school_fee_payments p where p.school_id=p_school and p.fee_id=f.id),0)
    into due from public.school_fees f where f.school_id=p_school and f.id=target for update;
  if not found then raise exception 'Voucher not found'; end if;
  if due<=0 then raise exception 'Voucher is already paid'; end if;
  if value>due then raise exception 'Payment exceeds the outstanding balance'; end if;
  insert into public.school_fee_payments(school_id,id,sort_index,fee_id,amount,date,reference)
    values(p_school,req,0,target,value,day,ref);
  receipt := public.school_make_receipt(p_school,req,p_actor,now());
  receipt := jsonb_set(receipt,'{cashier}',to_jsonb(coalesce(nullif(left(trim(p_input->>'cashier'),120),''),p_actor::text)));
  update public.school_payment_receipts set snapshot=receipt where school_id=p_school and payment_id=req;
  update public.school_workspaces set revision=revision+1,updated_at=now() where id=p_school returning revision into rev;
  insert into public.school_audit_events(school_id,revision,actor_id,action) values(p_school,rev,p_actor,'fee.pay');
  return jsonb_build_object('revision',rev,'id',target,'created',1,'receipt',receipt);
end $$;

-- Payment history needs to know which entries are already reversed.
create or replace function public.school_fee_collection(p_school text,p_role text,p_fee text)
returns jsonb language plpgsql stable set search_path=public,pg_temp as $$
declare f public.school_fees%rowtype; result jsonb;
begin
  if p_role<>'Management' then raise exception 'Voucher access required'; end if;
  select * into f from public.school_fees where school_id=p_school and id=p_fee;
  if not found then raise exception 'Voucher not found'; end if;
  select jsonb_build_object('otherDues',coalesce((select sum(greatest(0,x.amount-coalesce(
    (select sum(p.amount) from public.school_fee_payments p where p.school_id=p_school and p.fee_id=x.id),0)))
    from public.school_fees x where x.school_id=p_school and x.student_id=f.student_id and x.id<>f.id and x.month<f.month),0),
    'reversals',coalesce((select jsonb_agg(r.payment_id order by r.reversed_at)
      from public.school_payment_reversals r join public.school_fee_payments p
        on p.school_id=r.school_id and p.id=r.payment_id
      where r.school_id=p_school and p.fee_id=f.id),'[]'),
    'receipts',coalesce((select jsonb_agg(r.snapshot order by r.recorded_at,r.number)
      from public.school_payment_receipts r where r.school_id=p_school and r.fee_id=f.id),'[]')) into result;
  return result;
end $$;

-- Route the new fee actions, and apply fee setup in the same transaction as the
-- admission or student edit it arrived with.
create or replace function public.school_write_records(p_school text,p_role text,p_person text,p_actor uuid,p_revision bigint,p_action text,p_input jsonb)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare result jsonb; fee_value numeric; admitted date;
begin
  if p_action='fee.pay' then return public.school_confirm_payment(p_school,p_role,p_actor,p_revision,p_input); end if;
  if p_action='fee.reverse' then return public.school_reverse_payment(p_school,p_role,p_actor,p_revision,p_input); end if;
  if p_action='fees.generate' then return public.school_generate_vouchers(p_school,p_role,p_actor,coalesce(p_input->>'month','')); end if;
  if p_action in ('student.create','student.update') then
    if p_role is distinct from 'Management' then raise exception 'School management access required'; end if;
    if p_action='student.create' and not (p_input ? 'monthlyFee' and p_input ? 'admissionDate')
      then raise exception 'Enter the monthly fee in PKR and the admission date'; end if;
    -- Each field is validated and applied on its own, so an edit may carry one
    -- without the other.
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
    -- Changing the amount affects later vouchers only. Existing vouchers and
    -- payments are untouched because no fee row is written here.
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

-- Parent reads: the child's record, that child's vouchers, one voucher and its
-- receipts. Every branch resolves the owning student through
-- school_visible_student before returning anything.
create or replace function public.school_parent_records(p_school text, p_children text[], p_kind text, p_params jsonb default '{}')
returns jsonb language plpgsql stable set search_path = public, pg_temp as $$
declare rev bigint; record_id text := coalesce(p_params->>'id',''); target_class text; row_json jsonb; owner text;
begin
  -- Kinds first, so a staff-only listing reads as denied rather than as a
  -- missing link, and an unlinked parent cannot tell the two apart.
  if p_kind not in ('student','student-fees','fee','fee-collection') then raise exception 'Access denied'; end if;
  if p_children is null or cardinality(p_children) = 0 then raise exception 'No linked children'; end if;
  select revision into rev from public.school_workspaces where id = p_school;
  if not found then raise exception 'School workspace is unavailable'; end if;

  if p_kind = 'student' then
    if not public.school_visible_student(p_school, 'Parent', null, p_children, record_id)
      then raise exception 'Student not found'; end if;
    select s.class_id, public.school_decode_row(to_jsonb(s)) into target_class, row_json
      from public.school_students s where s.school_id = p_school and s.id = record_id;
    -- Internal notes, the school contact address and fee setup stay with staff.
    row_json := row_json - 'email' - 'note' - 'monthlyFee';
    return jsonb_build_object('record', row_json,
      'class', (select public.school_decode_row(to_jsonb(c)) from public.school_classes c
        where c.school_id = p_school and c.id = target_class),
      'revision', rev);
  end if;

  if p_kind = 'student-fees' then
    if not public.school_visible_student(p_school, 'Parent', null, p_children, record_id)
      then raise exception 'Student not found'; end if;
    return (select coalesce(jsonb_agg(public.school_decode_row(to_jsonb(f)) ||
      jsonb_build_object('payments',coalesce((select jsonb_agg(public.school_decode_row(to_jsonb(p)) - 'feeId' order by p.date,p.id)
        from public.school_fee_payments p where p.school_id=p_school and p.fee_id=f.id),'[]')) order by f.month desc,f.id),'[]')
      from public.school_fees f where f.school_id=p_school and f.student_id=record_id);
  end if;

  -- The remaining kinds are addressed by voucher, so resolve its student first.
  select f.student_id into owner from public.school_fees f where f.school_id=p_school and f.id=record_id;
  if owner is null or not public.school_visible_student(p_school,'Parent',null,p_children,owner)
    then raise exception 'Voucher not found'; end if;

  if p_kind = 'fee' then
    select public.school_decode_row(to_jsonb(f)) || jsonb_build_object('payments',
      coalesce((select jsonb_agg(public.school_decode_row(to_jsonb(p)) - 'feeId' order by p.date,p.id)
        from public.school_fee_payments p where p.school_id=p_school and p.fee_id=f.id),'[]'::jsonb))
      into row_json from public.school_fees f where f.school_id=p_school and f.id=record_id;
    return jsonb_build_object('record',row_json,
      'student',(select public.school_decode_row(to_jsonb(s)) - 'email' - 'note' - 'monthlyFee'
        from public.school_students s where s.school_id=p_school and s.id=owner),
      'className',(select c.name from public.school_classes c join public.school_students s
        on s.school_id=c.school_id and s.class_id=c.id where s.school_id=p_school and s.id=owner),
      'revision',rev);
  end if;

  return jsonb_build_object(
    'reversals','[]'::jsonb,
    'otherDues',coalesce((select sum(greatest(0,x.amount-coalesce(
      (select sum(p.amount) from public.school_fee_payments p where p.school_id=p_school and p.fee_id=x.id),0)))
      from public.school_fees x where x.school_id=p_school and x.student_id=owner and x.id<>record_id
        and x.month<(select month from public.school_fees where school_id=p_school and id=record_id)),0),
    'receipts',coalesce((select jsonb_agg(r.snapshot order by r.recorded_at,r.number)
      from public.school_payment_receipts r where r.school_id=p_school and r.fee_id=record_id),'[]'));
end $$;

-- Fee setup is School Admin only, and the admin student list carries it.
create or replace function public.school_query_records(p_school text, p_role text, p_person text, p_kind text,
  p_params jsonb default '{}', p_children text[] default '{}')
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare result jsonb;
begin
  if p_role = 'Parent' then return public.school_parent_records(p_school, p_children, p_kind, p_params); end if;
  result := public.school_query_staff_records(p_school, p_role, p_person, p_kind, p_params);
  if p_role <> 'Management' and p_kind = 'student' then
    return jsonb_set(result,'{record}',(result->'record') - 'monthlyFee');
  elsif p_kind = 'fees' then
    return jsonb_set(result,'{items}',(select coalesce(jsonb_agg(item ||
      jsonb_build_object('dueDate',(select due_date from public.school_fees
        where school_id=p_school and id=item->>'id')) order by n),'[]'::jsonb)
      from jsonb_array_elements(result->'items') with ordinality a(item,n)));
  end if;
  if p_role = 'Management' and p_kind = 'students' then
    return jsonb_set(result,'{items}',(select coalesce(jsonb_agg(item ||
      jsonb_build_object('monthlyFee',(select monthly_fee from public.school_students
        where school_id=p_school and id=item->>'id')) order by n),'[]'::jsonb)
      from jsonb_array_elements(result->'items') with ordinality a(item,n)));
  end if;
  return result;
end $$;

revoke all on function public.school_fee_due_date(),
  public.school_reverse_payment(text,text,uuid,bigint,jsonb),
  public.school_generate_vouchers(text,text,uuid,text) from public,anon,authenticated;
grant execute on function public.school_reverse_payment(text,text,uuid,bigint,jsonb),
  public.school_generate_vouchers(text,text,uuid,text) to service_role;

commit;
