-- Bounded queries and atomic commands. These functions are server-only.
begin;
create function public.school_visible_class(p_school text, p_role text, p_person text, p_class text)
returns boolean language sql stable set search_path = public, pg_temp as $$
  select exists (select 1 from public.school_classes c where c.school_id = p_school and c.id = p_class
    and (p_role in ('Management','IT') or (p_role = 'Teacher'
      and exists (select 1 from public.school_teachers t where t.school_id = p_school and t.id = p_person and t.status <> 'Inactive')
      and (c.teacher_id = p_person or exists (select 1 from public.school_subjects s
        where s.school_id = p_school and s.class_id = c.id and s.teacher_id = p_person)))))
$$;

create index if not exists school_register_lookup on public.school_attendance_registers(school_id,class_id,date);
create index if not exists school_fee_period_lookup on public.school_fees(school_id,month,student_id);
create index if not exists school_student_roll_lookup on public.school_students(school_id,class_id,lower(roll));

create function public.school_query_records(p_school text, p_role text, p_person text, p_kind text, p_params jsonb default '{}')
returns jsonb language plpgsql stable set search_path = public, pg_temp as $$
declare
  rev bigint; q text := trim(coalesce(p_params->>'q','')); campus text := coalesce(p_params->>'campus','');
  class_id_filter text := coalesce(p_params->>'classId',''); record_id text := coalesce(p_params->>'id','');
  period text := coalesce(p_params->>'month',''); state text := coalesce(p_params->>'status','');
  n integer := least(20,greatest(1,coalesce((p_params->>'limit')::integer,20)));
  skip integer := greatest(0,coalesce((p_params->>'offset')::integer,0));
  day date := coalesce((nullif(p_params->>'date',''))::date,(now() at time zone 'Asia/Karachi')::date);
  items jsonb := '[]'; result jsonb; row_json jsonb; target_class text; reg_id text;
begin
  if p_role not in ('Management','IT','Teacher') then raise exception 'Access denied'; end if;
  if p_role = 'Teacher' and not exists(select 1 from public.school_teachers where school_id=p_school and id=p_person and status <> 'Inactive')
    then raise exception 'Active teacher access required'; end if;
  select revision into rev from public.school_workspaces where id=p_school;
  if not found then raise exception 'School workspace is unavailable'; end if;
  if length(q)>120 or skip>1000000 then raise exception 'Invalid search'; end if;

  if p_kind = 'bootstrap' then
    select jsonb_build_object('revision',rev,'branches',coalesce((select jsonb_agg(public.school_decode_row(to_jsonb(b)) order by b.name,b.id)
      from public.school_branches b where b.school_id=p_school and (p_role in ('Management','IT') or exists(
        select 1 from public.school_classes c where c.school_id=p_school and c.branch_id=b.id
          and public.school_visible_class(p_school,p_role,p_person,c.id)))),'[]'::jsonb),
      'personName',(select name from public.school_teachers where school_id=p_school and id=p_person),
      'summary',jsonb_build_object(
        'students',(select count(*) from public.school_students s join public.school_classes c on c.school_id=s.school_id and c.id=s.class_id
          where s.school_id=p_school and s.status='Active' and (campus='' or c.branch_id=campus) and public.school_visible_class(p_school,p_role,p_person,c.id)),
        'classes',(select count(*) from public.school_classes c where c.school_id=p_school and (campus='' or c.branch_id=campus) and public.school_visible_class(p_school,p_role,p_person,c.id)),
        'teachers',(select count(*) from public.school_teachers t where t.school_id=p_school and t.status <> 'Inactive' and (campus='' or t.branch_id=campus)
          and (p_role in ('Management','IT') or t.id=p_person)),
        'registers',(select count(distinct r.class_id) from public.school_attendance_registers r join public.school_classes c on c.school_id=r.school_id and c.id=r.class_id
          where r.school_id=p_school and r.date=day and (campus='' or c.branch_id=campus) and public.school_visible_class(p_school,p_role,p_person,c.id)),
        'pending',(select count(*) from public.school_requests r where r.school_id=p_school and r.status='Pending'
          and (campus='' or r.branch_id=campus) and (p_role in ('Management','IT') or (r.requester_role='Teacher' and r.requester_id=p_person))))) into result;
    return result;
  end if;

  if p_kind = 'fee-summary' then
    if p_role <> 'Management' then raise exception 'Fee management access required'; end if;
    select jsonb_build_object('issued',coalesce(sum(f.amount),0),'paid',coalesce(sum(p.paid),0),'balance',coalesce(sum(f.amount-p.paid),0),
      'vouchers',count(*)) into result from public.school_fees f
      join public.school_students s on s.school_id=f.school_id and s.id=f.student_id
      join public.school_classes c on c.school_id=s.school_id and c.id=s.class_id
      cross join lateral (select coalesce(sum(amount),0) paid from public.school_fee_payments where school_id=p_school and fee_id=f.id) p
      where f.school_id=p_school and (campus='' or c.branch_id=campus) and (period='' or f.month=period);
    return result || jsonb_build_object('revision',rev);
  end if;

  if p_kind in ('students','classes','fees','teachers') then
    if p_kind = 'fees' and p_role <> 'Management' then raise exception 'Fee management access required'; end if;
    if p_kind = 'teachers' and p_role <> 'Management' then raise exception 'School management access required'; end if;
    -- No unbounded empty search, even when the endpoint is called directly.
    if q='' and campus='' and class_id_filter='' and (p_kind<>'fees' or (period='' and state='')) then
      return jsonb_build_object('items','[]'::jsonb,'hasMore',false,'revision',rev);
    end if;
    if p_kind='students' then
      select coalesce(jsonb_agg(x.item),'[]') into items from (
        select jsonb_build_object('id',s.id,'name',s.name,'roll',s.roll,'classId',c.id,'className',c.name,'campusName',b.name,'status',s.status) item
        from public.school_students s join public.school_classes c on c.school_id=s.school_id and c.id=s.class_id
        join public.school_branches b on b.school_id=c.school_id and b.id=c.branch_id
        where s.school_id=p_school and public.school_visible_class(p_school,p_role,p_person,c.id)
          and (campus='' or c.branch_id=campus) and (class_id_filter='' or c.id=class_id_filter)
          and (state='' or s.status=state)
          and (q='' or position(lower(q) in lower(concat_ws(' ',s.id,s.name,s.roll,s.guardian,s.phone)))>0)
        order by lower(s.name),s.id limit n+1 offset skip
      ) x;
    elsif p_kind='classes' then
      select coalesce(jsonb_agg(x.item),'[]') into items from (
        select jsonb_build_object('id',c.id,'name',c.name,'branchId',c.branch_id,'campusName',b.name,'teacherName',t.name,
          'studentCount',(select count(*) from public.school_students s where s.school_id=p_school and s.class_id=c.id and s.status='Active')) item
        from public.school_classes c join public.school_branches b on b.school_id=c.school_id and b.id=c.branch_id
        left join public.school_teachers t on t.school_id=c.school_id and t.id=c.teacher_id
        where c.school_id=p_school and public.school_visible_class(p_school,p_role,p_person,c.id)
          and (campus='' or c.branch_id=campus)
          and (q='' or position(lower(q) in lower(concat_ws(' ',c.id,c.name,b.name,t.name)))>0)
        order by lower(c.name),c.id limit n+1 offset skip
      ) x;
    elsif p_kind='teachers' then
      select coalesce(jsonb_agg(x.item),'[]') into items from (
        select jsonb_build_object('id',t.id,'name',t.name,'branchId',t.branch_id,'status',t.status) item
        from public.school_teachers t where t.school_id=p_school and t.status <> 'Inactive'
          and (campus='' or t.branch_id=campus) and (q='' or position(lower(q) in lower(concat_ws(' ',t.name,t.id)))>0)
        order by lower(t.name),t.id limit n+1 offset skip
      ) x;
    else
      select coalesce(jsonb_agg(x.item),'[]') into items from (
        select jsonb_build_object('id',f.id,'studentId',s.id,'name',s.name,'roll',s.roll,'className',c.name,'month',f.month,'amount',f.amount,
          'paid',p.paid,'balance',f.amount-p.paid,'status',case when p.paid>=f.amount then 'Paid' when p.paid>0 then 'Part paid' else 'Unpaid' end) item
        from public.school_fees f join public.school_students s on s.school_id=f.school_id and s.id=f.student_id
        join public.school_classes c on c.school_id=s.school_id and c.id=s.class_id
        cross join lateral (select coalesce(sum(amount),0) paid from public.school_fee_payments where school_id=p_school and fee_id=f.id) p
        where f.school_id=p_school and (campus='' or c.branch_id=campus) and (class_id_filter='' or c.id=class_id_filter) and (period='' or f.month=period)
          and (state='' or state=case when p.paid>=f.amount then 'Paid' when p.paid>0 then 'Part paid' else 'Unpaid' end)
          and (q='' or position(lower(q) in lower(concat_ws(' ',f.id,s.id,s.name,s.roll)))>0)
        order by f.month desc,lower(s.name),f.id limit n+1 offset skip
      ) x;
    end if;
    return jsonb_build_object('items',(select coalesce(jsonb_agg(value order by ordinality),'[]') from jsonb_array_elements(items) with ordinality where ordinality<=n),
      'hasMore',jsonb_array_length(items)>n,'revision',rev);
  end if;

  if p_kind='student' then
    select s.class_id,public.school_decode_row(to_jsonb(s)) into target_class,row_json from public.school_students s where s.school_id=p_school and s.id=record_id;
    if row_json is null or not public.school_visible_class(p_school,p_role,p_person,target_class) then raise exception 'Student not found'; end if;
    if p_role <> 'Management' then row_json := row_json - 'email' - 'note'; end if;
    return jsonb_build_object('record',row_json,'class',(select public.school_decode_row(to_jsonb(c)) from public.school_classes c where c.school_id=p_school and c.id=target_class),'revision',rev);
  elsif p_kind='fee' then
    if p_role <> 'Management' then raise exception 'Fee management access required'; end if;
    select public.school_decode_row(to_jsonb(f)) || jsonb_build_object('payments',coalesce((select jsonb_agg(public.school_decode_row(to_jsonb(p)) - 'feeId' order by sort_index,id)
      from public.school_fee_payments p where p.school_id=p_school and p.fee_id=f.id),'[]'::jsonb)),f.student_id into row_json,record_id
      from public.school_fees f where f.school_id=p_school and f.id=record_id;
    if row_json is null then raise exception 'Fee voucher not found'; end if;
    return jsonb_build_object('record',row_json,'student',(select public.school_decode_row(to_jsonb(s)) from public.school_students s where s.school_id=p_school and s.id=record_id),
      'className',(select c.name from public.school_classes c join public.school_students s on s.school_id=c.school_id and s.class_id=c.id where s.school_id=p_school and s.id=record_id),'revision',rev);
  elsif p_kind in ('class','class-subjects','class-timetable','class-students','attendance') then
    target_class := case when p_kind='attendance' then class_id_filter else record_id end;
    if not public.school_visible_class(p_school,p_role,p_person,target_class) then raise exception 'Class not found'; end if;
    if p_kind='class' then
      select public.school_decode_row(to_jsonb(c)) into row_json from public.school_classes c where c.school_id=p_school and c.id=target_class;
      return jsonb_build_object('record',row_json,'studentCount',(select count(*) from public.school_students where school_id=p_school and class_id=target_class and status='Active'),
        'teacherName',(select t.name from public.school_teachers t where t.school_id=p_school and t.id=row_json->>'teacherId'),'revision',rev);
    elsif p_kind='class-students' then
      select coalesce(jsonb_agg(x.item),'[]') into items from (select jsonb_build_object('id',s.id,'name',s.name,'roll',s.roll,'status',s.status) item
        from public.school_students s where s.school_id=p_school and s.class_id=target_class
        and (q='' or position(lower(q) in lower(concat_ws(' ',s.name,s.roll,s.id)))>0)
        order by case when s.roll ~ '^[0-9]+$' then s.roll::numeric end nulls last,lower(s.roll),s.id limit n+1 offset skip) x;
      return jsonb_build_object('items',(select coalesce(jsonb_agg(value order by ordinality),'[]') from jsonb_array_elements(items) with ordinality where ordinality<=n),
        'hasMore',jsonb_array_length(items)>n,'revision',rev);
    elsif p_kind='class-subjects' then
      select coalesce(jsonb_agg(public.school_decode_row(to_jsonb(s)) || jsonb_build_object('teacherName',t.name) order by s.name,s.id),'[]') into items
        from public.school_subjects s left join public.school_teachers t on t.school_id=s.school_id and t.id=s.teacher_id where s.school_id=p_school and s.class_id=target_class;
    elsif p_kind='class-timetable' then
      select coalesce(jsonb_agg(public.school_decode_row(to_jsonb(l)) || jsonb_build_object('teacherName',t.name) order by l.weekday,l.start_time,l.id),'[]') into items
        from public.school_lessons l left join public.school_teachers t on t.school_id=l.school_id and t.id=l.teacher_id where l.school_id=p_school and l.class_id=target_class;
    else
      select id into reg_id from public.school_attendance_registers where school_id=p_school and class_id=target_class and date=day order by id limit 1;
      return jsonb_build_object('students',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'name',s.name,'roll',s.roll) order by case when s.roll ~ '^[0-9]+$' then s.roll::numeric end nulls last,lower(s.roll),s.id)
        from public.school_students s where s.school_id=p_school and s.class_id=target_class and s.status='Active'),'[]'::jsonb),
        'marks',coalesce((select jsonb_object_agg(m.student_id,m.status) from public.school_attendance_marks m
          join public.school_students s on s.school_id=m.school_id and s.id=m.student_id
          where m.school_id=p_school and m.register_id=reg_id and s.class_id=target_class and s.status='Active'),'{}'::jsonb),
        'saved',reg_id is not null,'classId',target_class,'date',day,'revision',rev);
    end if;
    return jsonb_build_object('items',items,'revision',rev);
  end if;
  raise exception 'Unknown record query';
end $$;

create function public.school_write_records(p_school text, p_role text, p_person text, p_actor uuid, p_revision bigint, p_action text, p_input jsonb)
returns jsonb language plpgsql set search_path = public, pg_temp as $$
declare
  rev bigint; target text := coalesce(p_input->>'id',''); cls text := coalesce(p_input->>'classId',''); campus text := coalesce(p_input->>'branchId','');
  nm text := trim(coalesce(p_input->>'name','')); roll_number text := trim(coalesce(p_input->>'roll',''));
  email_address text := lower(trim(coalesce(p_input->>'email',''))); teacher text := coalesce(p_input->>'teacherId','');
  period text := coalesce(p_input->>'month',''); value numeric; day date; saved_register text; item record; status_value text;
  request_id text := coalesce(p_input->>'requestId',''); existing jsonb; count_rows integer := 0; result jsonb;
begin
  if p_role not in ('Management','IT','Teacher') then raise exception 'Access denied'; end if;
  if p_action <> 'attendance.save' and p_role <> 'Management' then raise exception 'School management access required'; end if;
  select revision into rev from public.school_workspaces where id=p_school for update;
  if not found then raise exception 'School workspace is unavailable'; end if;
  -- Replaying an acknowledged payment must never add a second payment.
  if p_action='fee.pay' and request_id<>'' then
    select to_jsonb(p) into existing from public.school_fee_payments p where school_id=p_school and id=request_id;
    if existing is not null then
      if existing->>'fee_id'<>target or (existing->>'amount')::numeric<>(p_input->>'amount')::numeric
        or existing->>'date'<>p_input->>'date' or existing->>'reference'<>trim(p_input->>'reference') then raise exception 'Payment request does not match'; end if;
      return jsonb_build_object('revision',rev,'id',target,'replayed',true);
    end if;
  end if;
  if p_revision is distinct from rev then return jsonb_build_object('conflict',true,'revision',rev); end if;

  if p_action in ('student.create','student.update') then
    if p_action='student.create' then target:=''; end if;
    status_value := coalesce(p_input->>'status','Active');
    if nm='' or roll_number='' or trim(coalesce(p_input->>'guardian',''))='' or trim(coalesce(p_input->>'phone',''))='' then raise exception 'Enter the student name, roll number and guardian contact details'; end if;
    if status_value not in ('Active','Inactive') then raise exception 'Choose a valid student status'; end if;
    if not exists(select 1 from public.school_classes c join public.school_branches b on b.school_id=c.school_id and b.id=c.branch_id
      where c.school_id=p_school and c.id=cls and b.active) then raise exception 'Choose a class in an active campus'; end if;
    if p_action='student.update' and not exists(select 1 from public.school_students where school_id=p_school and id=target) then raise exception 'Student not found'; end if;
    if exists(select 1 from public.school_students where school_id=p_school and class_id=cls and lower(trim(roll))=lower(roll_number) and id<>target) then raise exception 'That roll number already exists in this class'; end if;
    if email_address<>'' and (email_address !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' or
      exists(select 1 from public.school_students where school_id=p_school and lower(trim(email))=email_address and id<>target) or
      exists(select 1 from public.school_teachers where school_id=p_school and lower(trim(email))=email_address)) then raise exception 'Enter a valid, unused school email'; end if;
    if p_action='student.create' then
      target := gen_random_uuid()::text;
      insert into public.school_students(school_id,id,sort_index,name,class_id,roll,guardian,phone,status,note,email,father_name)
        values(p_school,target,0,nm,cls,roll_number,trim(p_input->>'guardian'),trim(p_input->>'phone'),status_value,coalesce(p_input->>'note',''),email_address,coalesce(p_input->>'fatherName',''));
    else
      update public.school_students set name=nm,class_id=cls,roll=roll_number,guardian=trim(p_input->>'guardian'),phone=trim(p_input->>'phone'),
        status=status_value,note=coalesce(p_input->>'note',''),email=email_address,father_name=coalesce(p_input->>'fatherName',father_name)
        where school_id=p_school and id=target;
    end if;
  elsif p_action in ('class.create','class.update') then
    if p_action='class.create' then target:=''; end if;
    if nm='' or not exists(select 1 from public.school_branches where school_id=p_school and id=campus and active) then raise exception 'Enter a class name and choose an active campus'; end if;
    if p_action='class.update' and not exists(select 1 from public.school_classes where school_id=p_school and id=target) then raise exception 'Class not found'; end if;
    if exists(select 1 from public.school_classes where school_id=p_school and branch_id=campus and lower(trim(name))=lower(nm) and id<>target) then raise exception 'This class already exists in that campus'; end if;
    if teacher<>'' and not exists(select 1 from public.school_teachers where school_id=p_school and id=teacher and branch_id=campus and status<>'Inactive') then raise exception 'Choose a teacher from the same campus'; end if;
    if p_action='class.create' then
      target:=gen_random_uuid()::text;
      insert into public.school_classes(school_id,id,sort_index,name,branch_id,teacher_id) values(p_school,target,0,nm,campus,nullif(teacher,''));
    else
      if exists(select 1 from public.school_classes where school_id=p_school and id=target and branch_id<>campus) then raise exception 'A class cannot be moved to another campus'; end if;
      update public.school_classes set name=nm,teacher_id=nullif(teacher,'') where school_id=p_school and id=target;
    end if;
  elsif p_action='subject.save' then
    if nm='' or not exists(select 1 from public.school_classes c join public.school_branches b on b.school_id=c.school_id and b.id=c.branch_id where c.school_id=p_school and c.id=cls and b.active)
      then raise exception 'Enter a subject name and choose an active class'; end if;
    if not exists(select 1 from public.school_teachers t join public.school_classes c on c.school_id=t.school_id and c.branch_id=t.branch_id
      where c.school_id=p_school and c.id=cls and t.id=teacher and t.status<>'Inactive') then raise exception 'Choose a teacher from the same campus'; end if;
    if exists(select 1 from public.school_subjects where school_id=p_school and class_id=cls and lower(trim(name))=lower(nm) and id<>target) then raise exception 'This subject is already assigned to the class'; end if;
    if target='' then target:=gen_random_uuid()::text;
      insert into public.school_subjects(school_id,id,sort_index,name,class_id,teacher_id,books) values(p_school,target,0,nm,cls,teacher,coalesce(p_input->>'books',''));
    else
      if not exists(select 1 from public.school_subjects where school_id=p_school and id=target and class_id=cls) then raise exception 'Subject not found in this class'; end if;
      update public.school_subjects set name=nm,teacher_id=teacher,books=coalesce(p_input->>'books','') where school_id=p_school and id=target;
    end if;
  elsif p_action='fees.issue' then
    value := (p_input->>'amount')::numeric;
    if value is null or value='NaN'::numeric or value<=0 or value<>round(value,2) or period !~ '^\d{4}-(0[1-9]|1[0-2])$' then raise exception 'Enter a valid month and positive fee amount'; end if;
    if not exists(select 1 from public.school_classes c join public.school_branches b on b.school_id=c.school_id and b.id=c.branch_id where c.school_id=p_school and c.id=cls and b.active) then raise exception 'Choose a class in an active campus'; end if;
    if not exists(select 1 from public.school_students where school_id=p_school and class_id=cls and status='Active') then raise exception 'This class has no active students'; end if;
    insert into public.school_fees(school_id,id,sort_index,student_id,month,amount)
      select p_school,gen_random_uuid()::text,0,s.id,period,value from public.school_students s where s.school_id=p_school and s.class_id=cls and s.status='Active'
      and not exists(select 1 from public.school_fees f where f.school_id=p_school and f.student_id=s.id and f.month=period);
    get diagnostics count_rows = row_count;
  elsif p_action='fee.pay' then
    value := (p_input->>'amount')::numeric; day := (p_input->>'date')::date;
    if request_id='' or value is null or value='NaN'::numeric or value<=0 or value<>round(value,2) or day is null or day>(now() at time zone 'Asia/Karachi')::date
      or trim(coalesce(p_input->>'reference',''))='' then raise exception 'Enter a positive payment, date and receipt reference'; end if;
    if not exists(select 1 from public.school_fees where school_id=p_school and id=target) then raise exception 'Fee voucher not found'; end if;
    if value>(select f.amount-coalesce((select sum(p.amount) from public.school_fee_payments p where p.school_id=p_school and p.fee_id=target),0) from public.school_fees f where f.school_id=p_school and f.id=target) then raise exception 'Payment exceeds the outstanding balance'; end if;
    insert into public.school_fee_payments(school_id,id,sort_index,fee_id,amount,date,reference)
      values(p_school,request_id,0,target,value,day,trim(p_input->>'reference'));
  elsif p_action='attendance.save' then
    day := (p_input->>'date')::date;
    if day is null or day>(now() at time zone 'Asia/Karachi')::date or not public.school_visible_class(p_school,p_role,p_person,cls) then raise exception 'Choose an allowed class and a valid date'; end if;
    if jsonb_typeof(p_input->'marks') is distinct from 'object' then raise exception 'Enter attendance marks'; end if;
    if not exists(select 1 from public.school_students where school_id=p_school and class_id=cls and status='Active') then raise exception 'This class has no active students'; end if;
    if exists(select 1 from public.school_students s where s.school_id=p_school and s.class_id=cls and s.status='Active'
      and coalesce(p_input->'marks'->>s.id,'') not in ('Present','Late','Absent','Excused')) or
      exists(select 1 from jsonb_object_keys(p_input->'marks') k where not exists(select 1 from public.school_students where school_id=p_school and class_id=cls and status='Active' and id=k))
      then raise exception 'Mark every active student in this class only'; end if;
    if not exists(select 1 from public.school_classes c join public.school_branches b on b.school_id=c.school_id and b.id=c.branch_id where c.school_id=p_school and c.id=cls and b.active) then raise exception 'This campus is inactive'; end if;
    select id into saved_register from public.school_attendance_registers where school_id=p_school and class_id=cls and date=day order by id limit 1;
    if saved_register is null then saved_register:=gen_random_uuid()::text;
      insert into public.school_attendance_registers(school_id,id,sort_index,class_id,date) values(p_school,saved_register,0,cls,day);
    end if;
    -- Keep historical marks for students who have left the active roster.
    delete from public.school_attendance_marks m where m.school_id=p_school and m.register_id=saved_register
      and exists(select 1 from public.school_students s where s.school_id=p_school and s.id=m.student_id and s.class_id=cls and s.status='Active');
    for item in select m.key,m.value from jsonb_each_text(p_input->'marks') m loop
      insert into public.school_attendance_marks(school_id,id,sort_index,register_id,student_id,status)
        values(p_school,jsonb_build_array(saved_register,item.key)::text,0,saved_register,item.key,item.value);
    end loop;
    target:=saved_register;
  else raise exception 'Unknown record command'; end if;
  update public.school_workspaces set revision=revision+1,updated_at=now() where id=p_school returning revision into rev;
  insert into public.school_audit_events(school_id,revision,actor_id,action) values(p_school,rev,p_actor,p_action);
  return jsonb_build_object('revision',rev,'id',target,'created',count_rows);
end $$;

revoke all on function public.school_visible_class(text,text,text,text) from public,anon,authenticated;
revoke all on function public.school_query_records(text,text,text,text,jsonb) from public,anon,authenticated;
revoke all on function public.school_write_records(text,text,text,uuid,bigint,text,jsonb) from public,anon,authenticated;
grant execute on function public.school_visible_class(text,text,text,text) to service_role;
grant execute on function public.school_query_records(text,text,text,text,jsonb) to service_role;
grant execute on function public.school_write_records(text,text,text,uuid,bigint,text,jsonb) to service_role;
commit;
