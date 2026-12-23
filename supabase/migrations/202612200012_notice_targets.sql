-- Notice targeting.
--
-- A notice could only be addressed to one of four broadcast audiences. The spec
-- asks for "all families, teachers, or a selected relevant group", so a notice
-- now carries a set of targets: any mix of broadcasts and named classes,
-- students and teachers.
--
-- The notice itself stays in the workspace snapshot, which is what the admin
-- notice board writes. Targets live in their own table behind the records API,
-- so a legacy save cannot disturb them and resolution happens in one place.
begin;

create table public.school_notice_targets (
  school_id text not null references public.school_workspaces(id),
  notice_id text not null,
  kind text not null check (kind in
    ('whole_school','all_families','all_students','all_staff','class','student','teacher')),
  ref_id text not null default '',
  primary key (school_id, notice_id, kind, ref_id),
  foreign key (school_id, notice_id) references public.school_notices(school_id,id)
    on delete cascade deferrable initially deferred,
  -- A broadcast names nobody; a targeted row must name someone.
  check ((kind in ('class','student','teacher')) = (ref_id <> ''))
);
create index on public.school_notice_targets(school_id, kind, ref_id);

alter table public.school_notice_targets enable row level security;
revoke all on public.school_notice_targets from public, anon, authenticated;
grant all on public.school_notice_targets to service_role;

-- Every existing notice keeps working: its audience becomes one broadcast target.
insert into public.school_notice_targets(school_id, notice_id, kind, ref_id)
  select school_id, id,
    case audience
      when 'All families' then 'all_families'
      when 'All students' then 'all_students'
      when 'All staff' then 'all_staff'
      else 'whole_school' end,
    ''
  from public.school_notices
  on conflict do nothing;

-- Which notices a role may read, and for a parent, which of their children a
-- notice is about. Students have no logins, so a notice for all students reaches
-- their families.
create function public.school_notice_feed(p_school text, p_role text, p_person text,
  p_children text[], p_limit integer default 50) returns jsonb
language plpgsql stable set search_path = public, pg_temp as $$
declare rows_limit integer := least(greatest(coalesce(p_limit,50),1),200);
begin
  if p_role not in ('Management','Teacher','Parent','IT') then raise exception 'School access required'; end if;
  -- IT has no notice board at all.
  if p_role = 'IT' then return jsonb_build_object('items','[]'::jsonb); end if;
  if p_role = 'Teacher' and not exists(select 1 from public.school_teachers
    where school_id=p_school and id=p_person and status<>'Inactive')
    then raise exception 'Active teacher access required'; end if;
  return jsonb_build_object('items',coalesce((
    select jsonb_agg(jsonb_build_object('id',n.id,'title',left(n.title,160),
      'content',left(coalesce(n.content,''),180),'date',n.date,'audience',coalesce(n.audience,''),
      -- Which of this parent's children the notice is about, so the portal can
      -- show it on that child's record rather than in the family-wide list.
      'studentIds',case when p_role='Parent' then coalesce((
        select jsonb_agg(distinct s.id) from public.school_students s
        join public.school_classes c on c.school_id=s.school_id and c.id=s.class_id
        where s.school_id=p_school and s.id=any(p_children)
          and exists(select 1 from public.school_notice_targets t
            where t.school_id=p_school and t.notice_id=n.id
              and ((t.kind='student' and t.ref_id=s.id) or (t.kind='class' and t.ref_id=c.id)))),
        '[]'::jsonb) else '[]'::jsonb end)
      order by n.date desc, n.sort_index asc)
    from (
      select * from public.school_notices n
      where n.school_id=p_school and n.status='Published' and n.date <= (now() at time zone 'Asia/Karachi')::date
        and (p_role='Management' or public.school_notice_targeted(p_school,p_role,p_person,p_children,n.id))
      order by n.date desc, n.sort_index asc
      limit rows_limit) n),'[]'::jsonb));
end $$;

-- The targeting rule itself, used by the feed and by any other reader.
create function public.school_notice_targeted(p_school text, p_role text, p_person text,
  p_children text[], p_notice text) returns boolean
language sql stable set search_path = public, pg_temp as $$
  select p_role = 'Management' or exists (
    select 1 from public.school_notice_targets t
    where t.school_id = p_school and t.notice_id = p_notice and (
      t.kind = 'whole_school'
      or (t.kind = 'all_staff' and p_role = 'Teacher')
      -- Students have no logins, so a student broadcast reaches families.
      or (t.kind in ('all_families','all_students') and p_role = 'Parent')
      or (t.kind = 'teacher' and p_role = 'Teacher' and t.ref_id = p_person)
      or (t.kind = 'class' and case when p_role = 'Parent'
        then exists (select 1 from public.school_students s
          where s.school_id = p_school and s.id = any(p_children) and s.class_id = t.ref_id)
        else public.school_visible_class(p_school, p_role, p_person, t.ref_id) end)
      or (t.kind = 'student'
        and public.school_visible_student(p_school, p_role, p_person, p_children, t.ref_id))))
$$;

-- The audience of one notice, for the builder. School Admin only.
create function public.school_notice_audience(p_school text, p_role text, p_notice text)
returns jsonb language plpgsql stable set search_path = public, pg_temp as $$
declare notice public.school_notices%rowtype;
begin
  if p_role is distinct from 'Management' then raise exception 'School management access required'; end if;
  select * into notice from public.school_notices where school_id=p_school and id=p_notice;
  if not found then raise exception 'Notice not found'; end if;
  return jsonb_build_object('noticeId',notice.id,'title',notice.title,'status',notice.status,
    'targets',coalesce((select jsonb_agg(jsonb_build_object('kind',t.kind,'refId',t.ref_id,
      'name',case t.kind
        when 'class' then (select name from public.school_classes where school_id=p_school and id=t.ref_id)
        when 'student' then (select name from public.school_students where school_id=p_school and id=t.ref_id)
        when 'teacher' then (select name from public.school_teachers where school_id=p_school and id=t.ref_id)
        else '' end) order by t.kind, t.ref_id)
      from public.school_notice_targets t
      where t.school_id=p_school and t.notice_id=notice.id),'[]'::jsonb));
end $$;

-- Replace a notice's audience in one step, so the builder never leaves a notice
-- with a half-saved set of targets.
create function public.school_set_notice_audience(p_school text, p_role text, p_actor uuid,
  p_input jsonb) returns jsonb language plpgsql set search_path = public, pg_temp as $$
declare notice public.school_notices%rowtype; target jsonb; kept integer := 0; rev bigint;
begin
  if p_role is distinct from 'Management' then raise exception 'School management access required'; end if;
  select revision into rev from public.school_workspaces where id=p_school for update;
  if not found then raise exception 'School workspace is unavailable'; end if;
  select * into notice from public.school_notices where school_id=p_school and id=p_input->>'noticeId';
  if not found then raise exception 'Notice not found'; end if;
  if jsonb_typeof(p_input->'targets') is distinct from 'array' then raise exception 'Choose an audience'; end if;
  if jsonb_array_length(p_input->'targets') = 0 then raise exception 'Choose at least one audience'; end if;
  if jsonb_array_length(p_input->'targets') > 200 then raise exception 'Too many audience entries'; end if;

  delete from public.school_notice_targets where school_id=p_school and notice_id=notice.id;
  for target in select * from jsonb_array_elements(p_input->'targets') loop
    if target->>'kind' in ('class','student','teacher') then
      if coalesce(target->>'refId','')='' then raise exception 'Choose who this notice is for'; end if;
      -- A named target must exist, so a notice can never point at a deleted record.
      if (target->>'kind'='class' and not exists(select 1 from public.school_classes
            where school_id=p_school and id=target->>'refId'))
        or (target->>'kind'='student' and not exists(select 1 from public.school_students
            where school_id=p_school and id=target->>'refId'))
        or (target->>'kind'='teacher' and not exists(select 1 from public.school_teachers
            where school_id=p_school and id=target->>'refId'))
        then raise exception 'Choose a current class, student or teacher'; end if;
      insert into public.school_notice_targets(school_id,notice_id,kind,ref_id)
        values(p_school,notice.id,target->>'kind',target->>'refId') on conflict do nothing;
    elsif target->>'kind' in ('whole_school','all_families','all_students','all_staff') then
      insert into public.school_notice_targets(school_id,notice_id,kind,ref_id)
        values(p_school,notice.id,target->>'kind','') on conflict do nothing;
    else raise exception 'Choose a valid audience';
    end if;
    kept := kept + 1;
  end loop;

  update public.school_workspaces set revision=revision+1,updated_at=now() where id=p_school
    returning revision into rev;
  insert into public.school_audit_events(school_id,revision,actor_id,action)
    values(p_school,rev,p_actor,'notice.audience');
  return jsonb_build_object('revision',rev,'id',notice.id,'created',kept);
end $$;

-- Copied from 202612200011, with the notice feed routed for every role.
create or replace function public.school_query_records(p_school text, p_role text, p_person text, p_kind text,
  p_params jsonb default '{}', p_children text[] default '{}')
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare result jsonb;
begin
  -- Published reports carry their own shared scope check for every role.
  if p_kind in ('notices','notifications') then
    return public.school_notice_feed(p_school,p_role,p_person,p_children,
      case when p_kind='notifications' then 3 else 50 end);
  end if;
  if p_kind = 'term-results' then
    return public.school_term_results_for(p_school,p_role,p_person,p_children,p_params->>'id');
  end if;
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

revoke all on function public.school_notice_feed(text,text,text,text[],integer),
  public.school_notice_targeted(text,text,text,text[],text),
  public.school_notice_audience(text,text,text),
  public.school_set_notice_audience(text,text,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.school_notice_feed(text,text,text,text[],integer),
  public.school_notice_targeted(text,text,text,text[],text),
  public.school_notice_audience(text,text,text),
  public.school_set_notice_audience(text,text,uuid,jsonb) to service_role;

commit;
