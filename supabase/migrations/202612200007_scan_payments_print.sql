begin;

-- A shared sequence supplies compact, collision-free identifiers. Record IDs stay unchanged.
create sequence public.school_scan_sequence;
create sequence public.school_receipt_sequence;
grant usage on sequence public.school_scan_sequence to service_role;
create function public.school_compact_number(n bigint) returns text
language plpgsql immutable strict as $$
declare result text := ''; alphabet text := '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
begin
  if n < 1 then raise exception 'Invalid sequence'; end if;
  while n > 0 loop
    result := substr(alphabet,(n % 36)::integer+1,1) || result;
    n := n / 36;
  end loop;
  return lpad(result,greatest(8,length(result)),'0');
end $$;
alter table public.school_students add column scan_code text;
alter table public.school_fees add column scan_code text;
update public.school_students set scan_code = 'S' || public.school_compact_number(nextval('public.school_scan_sequence'));
update public.school_fees set scan_code = 'V' || public.school_compact_number(nextval('public.school_scan_sequence'));
alter table public.school_students alter column scan_code set not null,
  add constraint school_student_scan_unique unique(scan_code), add check(scan_code ~ '^S[0-9A-Z]{8,13}$');
alter table public.school_fees alter column scan_code set not null,
  add constraint school_fee_scan_unique unique(scan_code), add check(scan_code ~ '^V[0-9A-Z]{8,13}$');
create function public.school_assign_scan() returns trigger language plpgsql
set search_path = public, pg_temp as $$
begin
  if tg_op='UPDATE' then
    if new.scan_code is distinct from old.scan_code then raise exception 'Scan identifiers cannot change'; end if;
  else
    new.scan_code := case when tg_table_name='school_students' then 'S' else 'V' end ||
      public.school_compact_number(nextval('public.school_scan_sequence'));
  end if;
  return new;
end $$;
create trigger school_student_scan before insert or update on public.school_students
  for each row execute function public.school_assign_scan();
create trigger school_fee_scan before insert or update on public.school_fees
  for each row execute function public.school_assign_scan();

-- Legacy workspace saves synchronize whole rows. Keep generated scan codes
-- outside their update list so existing cards remain valid on every save.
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
      and a.attname not in ('school_id','sort_index','extra','id','scan_code');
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

-- Workspace snapshots must never bypass the voucher payment transaction.
create or replace function public.school_commit_workspace(p_school text,p_revision bigint,p_data jsonb,p_actor uuid)
returns jsonb language plpgsql set search_path=public,pg_temp as $$
declare current_revision bigint; current_data jsonb;
begin
  select revision into current_revision from public.school_workspaces where id=p_school for update;
  if not found then raise exception 'School workspace does not exist'; end if;
  if current_revision is distinct from p_revision then return jsonb_build_object('conflict',true); end if;
  current_data := public.school_read_workspace(p_school)->'data';
  if p_data->'fees' is distinct from current_data->'fees' then
    raise exception 'Use the fee collection workflow to change vouchers and payments';
  end if;
  perform public.school_store_relations(p_school,p_data);
  update public.school_workspaces set revision=current_revision+1,updated_at=now() where id=p_school;
  insert into public.school_audit_events(school_id,revision,actor_id,action)
    values(p_school,current_revision+1,p_actor,'workspace_saved');
  return public.school_read_workspace(p_school);
end $$;

create table public.school_payment_receipts (
  school_id text not null,
  payment_id text not null,
  fee_id text not null,
  number text not null unique,
  recorded_at timestamptz not null,
  actor_id uuid,
  snapshot jsonb not null,
  primary key(school_id,payment_id),
  foreign key(school_id,payment_id) references public.school_fee_payments(school_id,id),
  foreign key(school_id,fee_id) references public.school_fees(school_id,id)
);
create table public.school_student_photos (
  school_id text not null, student_id text not null,
  image bytea not null check(octet_length(image)<=1048576),
  updated_at timestamptz not null default now(),
  primary key(school_id,student_id),
  foreign key(school_id,student_id) references public.school_students(school_id,id) on delete cascade
);
alter table public.school_payment_receipts enable row level security;
alter table public.school_student_photos enable row level security;
revoke all on public.school_payment_receipts,public.school_student_photos from public,anon,authenticated;
grant all on public.school_payment_receipts,public.school_student_photos to service_role;

create function public.school_make_receipt(p_school text,p_payment text,p_actor uuid,p_time timestamptz)
returns jsonb language plpgsql set search_path=public,pg_temp as $$
declare result jsonb; num text;
begin
  num := 'R' || public.school_compact_number(nextval('public.school_receipt_sequence'));
  select jsonb_build_object('number',num,'paymentId',p.id,'feeId',f.id,'voucher',f.scan_code,
    'studentName',s.name,'className',c.name,'roll',s.roll,'month',f.month,'amount',p.amount,
    'reference',coalesce(p.reference,''),'date',p.date,'recordedAt',p_time,'cashier',coalesce(p_actor::text,'Historical record'),
    'schoolAddress',b.address,'schoolPhone',b.phone,'schoolEmail',b.email,
    'balance',greatest(0,f.amount-(select coalesce(sum(x.amount),0) from public.school_fee_payments x where x.school_id=p_school and x.fee_id=f.id)),
    'otherDues',coalesce((select sum(greatest(0,ff.amount-coalesce((select sum(pp.amount) from public.school_fee_payments pp
      where pp.school_id=p_school and pp.fee_id=ff.id),0))) from public.school_fees ff
      where ff.school_id=p_school and ff.student_id=s.id and ff.id<>f.id),0))
    into result from public.school_fee_payments p join public.school_fees f on f.school_id=p.school_id and f.id=p.fee_id
    join public.school_students s on s.school_id=f.school_id and s.id=f.student_id
    join public.school_classes c on c.school_id=s.school_id and c.id=s.class_id
    left join public.school_branches b on b.school_id=c.school_id and b.id=c.branch_id
    where p.school_id=p_school and p.id=p_payment;
  if result is null then raise exception 'Payment not found'; end if;
  insert into public.school_payment_receipts(school_id,payment_id,fee_id,number,recorded_at,actor_id,snapshot)
    values(p_school,p_payment,result->>'feeId',num,p_time,p_actor,result);
  return result;
end $$;
-- Preserve historical payments, including partial payments, with a stable receipt each.
do $$ declare p record; begin
  for p in select school_id,id,date from public.school_fee_payments order by school_id,date,id loop
    perform public.school_make_receipt(p.school_id,p.id,null,p.date::timestamp at time zone 'Asia/Karachi');
  end loop;
end $$;

create function public.school_scan_lookup(p_school text,p_role text,p_person text,p_code text)
returns jsonb language plpgsql stable set search_path=public,pg_temp as $$
declare target text; cls text;
begin
  if p_code ~ '^S[0-9A-Z]{8,13}$' then
    select id,class_id into target,cls from public.school_students where school_id=p_school and scan_code=p_code;
    if target is null or not public.school_visible_class(p_school,p_role,p_person,cls) then raise exception 'Code not found or access denied'; end if;
    return jsonb_build_object('kind','student','id',target);
  elsif p_code ~ '^V[0-9A-Z]{8,13}$' then
    if p_role<>'Management' then raise exception 'Voucher access required'; end if;
    select id into target from public.school_fees where school_id=p_school and scan_code=p_code;
    if target is null then raise exception 'Code not found or access denied'; end if;
    return jsonb_build_object('kind','fee','id',target);
  end if;
  raise exception 'Invalid scan code';
end $$;

create function public.school_fee_collection(p_school text,p_role text,p_fee text)
returns jsonb language plpgsql stable set search_path=public,pg_temp as $$
declare f public.school_fees%rowtype; result jsonb;
begin
  if p_role<>'Management' then raise exception 'Voucher access required'; end if;
  select * into f from public.school_fees where school_id=p_school and id=p_fee;
  if not found then raise exception 'Voucher not found'; end if;
  select jsonb_build_object('otherDues',coalesce((select sum(greatest(0,x.amount-coalesce(
    (select sum(p.amount) from public.school_fee_payments p where p.school_id=p_school and p.fee_id=x.id),0)))
    from public.school_fees x where x.school_id=p_school and x.student_id=f.student_id and x.id<>f.id and x.month<f.month),0),
    'receipts',coalesce((select jsonb_agg(r.snapshot order by r.recorded_at,r.number)
      from public.school_payment_receipts r where r.school_id=p_school and r.fee_id=f.id),'[]')) into result;
  return result;
end $$;

create function public.school_student_fees(p_school text,p_role text,p_student text)
returns jsonb language plpgsql stable set search_path=public,pg_temp as $$
begin
  if p_role<>'Management' then raise exception 'Voucher access required'; end if;
  return (select coalesce(jsonb_agg(public.school_decode_row(to_jsonb(f)) ||
    jsonb_build_object('payments',coalesce((select jsonb_agg(public.school_decode_row(to_jsonb(p)) - 'feeId' order by p.date,p.id)
      from public.school_fee_payments p where p.school_id=p_school and p.fee_id=f.id),'[]')) order by f.month desc,f.id),'[]')
    from public.school_fees f where f.school_id=p_school and f.student_id=p_student);
end $$;

create function public.school_confirm_payment(p_school text,p_role text,p_actor uuid,p_revision bigint,p_input jsonb)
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
  if value<>due then raise exception 'Payment must equal the current outstanding balance'; end if;
  insert into public.school_fee_payments(school_id,id,sort_index,fee_id,amount,date,reference)
    values(p_school,req,0,target,value,day,ref);
  receipt := public.school_make_receipt(p_school,req,p_actor,now());
  receipt := jsonb_set(receipt,'{cashier}',to_jsonb(coalesce(nullif(left(trim(p_input->>'cashier'),120),''),p_actor::text)));
  update public.school_payment_receipts set snapshot=receipt where school_id=p_school and payment_id=req;
  update public.school_workspaces set revision=revision+1,updated_at=now() where id=p_school returning revision into rev;
  insert into public.school_audit_events(school_id,revision,actor_id,action) values(p_school,rev,p_actor,'fee.pay');
  return jsonb_build_object('revision',rev,'id',target,'created',1,'receipt',receipt);
end $$;

-- Route all payment writes through the full-payment transaction.
alter function public.school_write_records(text,text,text,uuid,bigint,text,jsonb) rename to school_write_records_previous;
revoke all on function public.school_write_records_previous(text,text,text,uuid,bigint,text,jsonb) from public,anon,authenticated,service_role;
create function public.school_write_records(p_school text,p_role text,p_person text,p_actor uuid,p_revision bigint,p_action text,p_input jsonb)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if p_action='fee.pay' then return public.school_confirm_payment(p_school,p_role,p_actor,p_revision,p_input); end if;
  return public.school_write_records_previous(p_school,p_role,p_person,p_actor,p_revision,p_action,p_input);
end $$;

create function public.school_photo(p_school text,p_role text,p_person text,p_student text,p_image text default null,
  p_remove boolean default false,p_version text default null,p_actor uuid default null)
returns jsonb language plpgsql set search_path=public,pg_temp as $$
declare cls text; data bytea; current_version timestamptz; rev bigint;
begin
  select class_id into cls from public.school_students where school_id=p_school and id=p_student;
  if cls is null or not public.school_visible_class(p_school,p_role,p_person,cls) then raise exception 'Student not found'; end if;
  if p_image is not null or p_remove then
    if p_role<>'Management' then raise exception 'School management access required'; end if;
    select revision into rev from public.school_workspaces where id=p_school for update;
    select updated_at into current_version from public.school_student_photos where school_id=p_school and student_id=p_student;
    if current_version is distinct from nullif(p_version,'')::timestamptz then
      raise exception 'Photo changed. Refresh the student record before saving';
    end if;
    if p_remove then delete from public.school_student_photos where school_id=p_school and student_id=p_student;
    else
      data := decode(p_image,'base64');
      if octet_length(data)>1048576 or substring(data from 1 for 3)<>decode('ffd8ff','hex') then raise exception 'Invalid photo'; end if;
      insert into public.school_student_photos(school_id,student_id,image) values(p_school,p_student,data)
        on conflict(school_id,student_id) do update set image=excluded.image,updated_at=now();
    end if;
    update public.school_workspaces set revision=revision+1,updated_at=now() where id=p_school returning revision into rev;
    insert into public.school_audit_events(school_id,revision,actor_id,action) values(p_school,rev,p_actor,'photo.save');
    return jsonb_build_object('saved',true);
  end if;
  return jsonb_build_object('image',(select encode(image,'base64') from public.school_student_photos where school_id=p_school and student_id=p_student),
    'version',(select updated_at from public.school_student_photos where school_id=p_school and student_id=p_student));
end $$;

revoke all on function public.school_scan_lookup(text,text,text,text), public.school_fee_collection(text,text,text), public.school_student_fees(text,text,text),
  public.school_confirm_payment(text,text,uuid,bigint,jsonb), public.school_make_receipt(text,text,uuid,timestamptz),
  public.school_write_records(text,text,text,uuid,bigint,text,jsonb), public.school_photo(text,text,text,text,text,boolean,text,uuid)
  from public,anon,authenticated;
grant execute on function public.school_scan_lookup(text,text,text,text), public.school_fee_collection(text,text,text), public.school_student_fees(text,text,text),
  public.school_write_records(text,text,text,uuid,bigint,text,jsonb), public.school_photo(text,text,text,text,text,boolean,text,uuid) to service_role;
commit;
