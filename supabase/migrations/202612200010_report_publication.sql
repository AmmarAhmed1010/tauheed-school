-- Parent-teacher meeting reports.
--
-- Teachers keep editing live remarks exactly as before. Publishing freezes the
-- current remarks and attendance into a snapshot, the same approach already used
-- for payment receipts, so a parent always reads what was shown at the meeting
-- and never a half-finished draft. Re-publishing a term refreshes its snapshot.
--
-- A term is written YYYY-Tn, n being 1 to 3, so terms sort by text.
begin;

create table public.school_report_publications (
  school_id text not null references public.school_workspaces(id),
  student_id text not null,
  term text not null check (term ~ '^\d{4}-T[1-3]$'),
  published_at timestamptz not null default now(),
  actor_id uuid,
  publisher_name text not null default '',
  snapshot jsonb not null,
  primary key (school_id, student_id, term),
  foreign key (school_id, student_id) references public.school_students(school_id,id) deferrable initially deferred
);
create index on public.school_report_publications(school_id, student_id, term desc);

alter table public.school_report_publications enable row level security;
revoke all on public.school_report_publications from public, anon, authenticated;
grant all on public.school_report_publications to service_role;

-- The frozen report. School Admin authority is used to read it because the
-- publisher has already been checked; the editing flags are dropped because a
-- snapshot is never editable.
create function public.school_report_snapshot(p_school text, p_student text)
returns jsonb language sql stable set search_path = public, pg_temp as $$
  with base as (select public.school_student_report(p_school,'Management',null,p_student) as r)
  select jsonb_set(
    jsonb_set(r, '{subjects}', coalesce((select jsonb_agg(x - 'canEdit' order by n)
      from jsonb_array_elements(r->'subjects') with ordinality a(x,n)), '[]'::jsonb)),
    '{classRemark}', (r->'classRemark') - 'canEdit')
  from base;
$$;

-- School Admin, or the class teacher of this class. A subject teacher writes
-- their own remarks but never publishes.
create function public.school_publish_reports(p_school text, p_role text, p_person text,
  p_actor uuid, p_input jsonb) returns jsonb
language plpgsql set search_path = public, pg_temp as $$
declare classroom public.school_classes%rowtype; which text := p_input->>'term';
  who text; made integer := 0; rev bigint;
begin
  if which !~ '^\d{4}-T[1-3]$' then raise exception 'Choose a valid term'; end if;
  -- Serialize with every other school write.
  select revision into rev from public.school_workspaces where id=p_school for update;
  if not found then raise exception 'School workspace is unavailable'; end if;
  select * into classroom from public.school_classes where school_id=p_school and id=p_input->>'classId';
  if not found then raise exception 'Class not found'; end if;
  if p_role='Teacher' then
    if classroom.teacher_id is distinct from p_person
      or not exists(select 1 from public.school_teachers
        where school_id=p_school and id=p_person and status<>'Inactive')
      then raise exception 'Only the class teacher or School Admin can publish reports'; end if;
    select name into who from public.school_teachers where school_id=p_school and id=p_person;
  elsif p_role='Management' then who := 'School Admin';
  else raise exception 'Only the class teacher or School Admin can publish reports';
  end if;
  -- Publishing again for the same term refreshes the snapshot, so a correction
  -- made after the meeting can be re-issued.
  insert into public.school_report_publications(school_id,student_id,term,actor_id,publisher_name,snapshot)
    select p_school,s.id,which,p_actor,coalesce(who,''),public.school_report_snapshot(p_school,s.id)
      from public.school_students s
      where s.school_id=p_school and s.class_id=classroom.id and s.status='Active'
    on conflict (school_id,student_id,term) do update
      set snapshot=excluded.snapshot, published_at=now(),
        actor_id=excluded.actor_id, publisher_name=excluded.publisher_name;
  get diagnostics made = row_count;
  update public.school_workspaces set revision=revision+1,updated_at=now() where id=p_school
    returning revision into rev;
  insert into public.school_audit_events(school_id,revision,actor_id,action)
    values(p_school,rev,p_actor,'report.publish');
  return jsonb_build_object('revision',rev,'id',classroom.id,'created',made);
end $$;

-- Published reports, for staff and for a linked parent alike. The scope check is
-- shared so a parent and a teacher can never see a student the other may not.
create function public.school_published_reports(p_school text, p_role text, p_person text,
  p_children text[], p_kind text, p_params jsonb) returns jsonb
language plpgsql stable set search_path = public, pg_temp as $$
declare target text := p_params->>'id'; which text := p_params->>'term'; result jsonb;
begin
  if p_role not in ('Management','Teacher','Parent') then raise exception 'Report access required'; end if;
  if coalesce(target,'')='' or not public.school_visible_student(p_school,p_role,p_person,p_children,target)
    then raise exception 'Student report not found'; end if;
  if p_kind='report-publications' then
    return jsonb_build_object(
      'items',coalesce((select jsonb_agg(jsonb_build_object('term',p.term,
        'publishedAt',p.published_at,'publisherName',p.publisher_name) order by p.term desc)
        from public.school_report_publications p
        where p.school_id=p_school and p.student_id=target),'[]'::jsonb),
      'canPublish',p_role='Management' or (p_role='Teacher' and exists(
        select 1 from public.school_students s join public.school_classes c
          on c.school_id=s.school_id and c.id=s.class_id
        where s.school_id=p_school and s.id=target and c.teacher_id=p_person)),
      'classId',(select class_id from public.school_students where school_id=p_school and id=target));
  end if;
  if p_kind<>'published-report' then raise exception 'Unknown record query'; end if;
  -- No term named means the most recent one, which is what a parent wants.
  select jsonb_build_object('term',p.term,'publishedAt',p.published_at,
    'publisherName',p.publisher_name,'record',p.snapshot) into result
    from public.school_report_publications p
    where p.school_id=p_school and p.student_id=target
      and (coalesce(which,'')='' or p.term=which)
    order by p.term desc limit 1;
  if result is null then raise exception 'No published report for this term'; end if;
  return result;
end $$;

-- Copied from 202612200009, with published reports routed ahead of the rest.
create or replace function public.school_query_records(p_school text, p_role text, p_person text, p_kind text,
  p_params jsonb default '{}', p_children text[] default '{}')
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare result jsonb;
begin
  -- Published reports carry their own shared scope check for every role.
  if p_kind in ('report-publications','published-report') then
    return public.school_published_reports(p_school,p_role,p_person,p_children,p_kind,p_params);
  end if;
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

revoke all on function public.school_report_snapshot(text,text),
  public.school_publish_reports(text,text,text,uuid,jsonb),
  public.school_published_reports(text,text,text,text[],text,jsonb) from public,anon,authenticated;
grant execute on function public.school_report_snapshot(text,text),
  public.school_publish_reports(text,text,text,uuid,jsonb),
  public.school_published_reports(text,text,text,text[],text,jsonb) to service_role;

commit;
