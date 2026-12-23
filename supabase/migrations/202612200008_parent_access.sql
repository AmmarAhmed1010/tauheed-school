begin;

-- Parents previously had no access to the on-demand record service and were
-- served only by the legacy workspace snapshot. This migration adds a scoped
-- entry point so parent reads are filtered on the server, by linked child, in
-- the same way staff reads are filtered by class.

-- Mirrors school_visible_class. A parent may see only an active linked child.
create function public.school_visible_student(p_school text, p_role text, p_person text,
  p_children text[], p_student text) returns boolean
language sql stable set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.school_students s
    join public.school_classes c on c.school_id = s.school_id and c.id = s.class_id
    where s.school_id = p_school and s.id = p_student
      and case when p_role = 'Parent'
        then s.id = any(p_children) and s.status = 'Active'
        else public.school_visible_class(p_school, p_role, p_person, c.id) end)
$$;

-- Parent-scoped queries. Every branch resolves the target student through
-- school_visible_student first and reports a missing record identically to an
-- unlinked one, so a parent cannot probe for students in other families.
create function public.school_parent_records(p_school text, p_children text[], p_kind text, p_params jsonb default '{}')
returns jsonb language plpgsql stable set search_path = public, pg_temp as $$
declare rev bigint; record_id text := coalesce(p_params->>'id',''); target_class text; row_json jsonb;
begin
  -- Kinds first, so a staff-only listing reads as denied rather than as a
  -- missing link, and an unlinked parent cannot tell the two apart.
  if p_kind not in ('student') then raise exception 'Access denied'; end if;
  if p_children is null or cardinality(p_children) = 0 then raise exception 'No linked children'; end if;
  select revision into rev from public.school_workspaces where id = p_school;
  if not found then raise exception 'School workspace is unavailable'; end if;

  if p_kind = 'student' then
    if not public.school_visible_student(p_school, 'Parent', null, p_children, record_id)
      then raise exception 'Student not found'; end if;
    select s.class_id, public.school_decode_row(to_jsonb(s)) into target_class, row_json
      from public.school_students s where s.school_id = p_school and s.id = record_id;
    -- Internal notes and the school contact address stay with staff.
    row_json := row_json - 'email' - 'note';
    return jsonb_build_object('record', row_json,
      'class', (select public.school_decode_row(to_jsonb(c)) from public.school_classes c
        where c.school_id = p_school and c.id = target_class),
      'revision', rev);
  end if;
  raise exception 'Access denied';
end $$;

-- The staff function keeps its behaviour unchanged under a new name, and a
-- dispatcher routes by role. Renaming avoids an ambiguous overload.
alter function public.school_query_records(text,text,text,text,jsonb) rename to school_query_staff_records;
revoke all on function public.school_query_staff_records(text,text,text,text,jsonb) from public,anon,authenticated,service_role;

create function public.school_query_records(p_school text, p_role text, p_person text, p_kind text,
  p_params jsonb default '{}', p_children text[] default '{}')
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if p_role = 'Parent' then return public.school_parent_records(p_school, p_children, p_kind, p_params); end if;
  return public.school_query_staff_records(p_school, p_role, p_person, p_kind, p_params);
end $$;

revoke all on function public.school_visible_student(text,text,text,text[],text),
  public.school_parent_records(text,text[],text,jsonb),
  public.school_query_records(text,text,text,text,jsonb,text[]) from public,anon,authenticated;
grant execute on function public.school_visible_student(text,text,text,text[],text),
  public.school_parent_records(text,text[],text,jsonb),
  public.school_query_records(text,text,text,text,jsonb,text[]) to service_role;

commit;
