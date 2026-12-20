-- Server-only compatibility layer between the application and relational tables.
-- All writes run in one transaction and use the workspace revision as a lock.
create function public.school_column_name(k text) returns text
language sql immutable strict set search_path = public, pg_temp as $$
  select case k
    when 'from' then 'from_date' when 'to' then 'to_date'
    when 'start' then 'start_time' when 'end' then 'end_time'
    else lower(regexp_replace(k, '([A-Z])', '_\1', 'g')) end
$$;
create function public.school_json_name(k text) returns text
language sql immutable strict set search_path = public, pg_temp as $$
  select case k
    when 'from_date' then 'from' when 'to_date' then 'to'
    when 'start_time' then 'start' when 'end_time' then 'end'
    else (select split_part(k, '_', 1) || coalesce(string_agg(
      upper(left(part,1)) || substr(part,2), '' order by n), '')
      from unnest(string_to_array(k, '_')) with ordinality a(part,n) where n > 1) end
$$;

create function public.school_encode_row(p_row jsonb, p_columns text[], p_school text, p_index integer)
returns jsonb language sql immutable set search_path = public, pg_temp as $$
  with fields as (
    select key, value, public.school_column_name(key) as col from jsonb_each(p_row)
  )
  select coalesce(jsonb_object_agg(col,
    case when value = '""'::jsonb and (col like '%\_id' escape '\' or
      col = any(array['date','opened_on','from_date','to_date','decided_on','issued','due','returned','submitted_on','graded_on']))
      then 'null'::jsonb else value end
  ) filter (where col = any(p_columns)), '{}'::jsonb)
  || jsonb_build_object('school_id', p_school, 'sort_index', p_index, 'extra',
    coalesce(jsonb_object_agg(key, value) filter (where not col = any(p_columns)
      or (value = '""'::jsonb and (col like '%\_id' escape '\' or
        col = any(array['date','opened_on','from_date','to_date','decided_on','issued','due','returned','submitted_on','graded_on'])))), '{}'::jsonb))
  from fields
$$;

create function public.school_decode_row(p_row jsonb) returns jsonb
language sql immutable set search_path = public, pg_temp as $$
  select coalesce(p_row->'extra', '{}'::jsonb) ||
    coalesce(jsonb_object_agg(public.school_json_name(key), value)
      filter (where value <> 'null'::jsonb), '{}'::jsonb)
  from jsonb_each(p_row - array['school_id','sort_index','extra'])
$$;

-- Flatten the three nested collections and assign stable composite IDs to marks.
create function public.school_relation_rows(p_data jsonb, p_table text, p_path text[])
returns jsonb language plpgsql immutable set search_path = public, pg_temp as $$
declare result jsonb; source jsonb;
begin
  if p_table = 'school_attendance_marks' then
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', jsonb_build_array(r->>'id', m.key)::text, 'registerId', r->>'id',
      'studentId', m.key, 'status', m.value) order by n, m.key), '[]'::jsonb)
      into result from jsonb_array_elements(coalesce(p_data->'registers','[]')) with ordinality a(r,n)
      cross join lateral jsonb_each(coalesce(r->'marks','{}')) m;
  elsif p_table = 'school_fee_payments' then
    select coalesce(jsonb_agg(p || jsonb_build_object('feeId', f->>'id') order by n, m), '[]'::jsonb)
      into result from jsonb_array_elements(coalesce(p_data->'fees','[]')) with ordinality a(f,n)
      cross join lateral jsonb_array_elements(coalesce(f->'payments','[]')) with ordinality b(p,m);
  elsif p_table = 'school_exam_marks' then
    select coalesce(jsonb_agg(r || jsonb_build_object('id', jsonb_build_array(r->>'examId',r->>'studentId')::text)
      order by n), '[]'::jsonb) into result
      from jsonb_array_elements(coalesce(p_data#>'{academic,marks}','[]')) with ordinality a(r,n);
  else
    source := coalesce(p_data#>p_path, '[]'::jsonb);
    if jsonb_typeof(source) <> 'array' then raise exception 'Invalid collection %', p_table; end if;
    if p_table = 'school_attendance_registers' then
      select coalesce(jsonb_agg(r - 'marks' order by n), '[]'::jsonb) into result
        from jsonb_array_elements(source) with ordinality a(r,n);
    elsif p_table = 'school_fees' then
      select coalesce(jsonb_agg(r - 'payments' order by n), '[]'::jsonb) into result
        from jsonb_array_elements(source) with ordinality a(r,n);
    else result := source;
    end if;
  end if;
  return result;
end $$;

create function public.school_sync_relation(p_school text, p_table text, p_rows jsonb)
returns void language plpgsql set search_path = public, pg_temp as $$
declare cols text[]; updates text; encoded jsonb;
begin
  if not exists (select 1 from public.school_relation_catalog() c where c.table_name = p_table)
    then raise exception 'Unknown school relation'; end if;
  if jsonb_typeof(p_rows) <> 'array' then raise exception 'Expected an array'; end if;
  select array_agg(a.attname::text order by a.attnum),
    string_agg(format('%I = excluded.%I', a.attname, a.attname), ', ' order by a.attnum)
    into cols, updates from pg_attribute a
    where a.attrelid = format('public.%I', p_table)::regclass and a.attnum > 0
      and not a.attisdropped and a.attname not in ('school_id','sort_index','extra','id');
  cols := array_append(cols, 'id');
  updates := 'sort_index = excluded.sort_index, extra = excluded.extra' ||
    case when updates is null then '' else ', ' || updates end;
  select coalesce(jsonb_agg(public.school_encode_row(r, cols, p_school, (n-1)::integer) order by n), '[]'::jsonb)
    into encoded from jsonb_array_elements(p_rows) with ordinality a(r,n);
  -- Delete removed IDs first. Foreign keys are deferred until transaction end.
  execute format('delete from public.%I t where school_id = $1 and id not in
    (select x->>''id'' from jsonb_array_elements($2) x)', p_table) using p_school, encoded;
  execute format('insert into public.%I as t select * from jsonb_populate_recordset(null::public.%I, $1)
    on conflict (school_id,id) do update set %s where to_jsonb(t) is distinct from to_jsonb(excluded)',
    p_table, p_table, updates) using encoded;
end $$;

create function public.school_store_relations(p_school text, p_data jsonb)
returns void language plpgsql set search_path = public, pg_temp as $$
declare r record;
begin
  if p_data->>'version' is distinct from '1' or jsonb_typeof(p_data->'academic') is distinct from 'object'
    then raise exception 'Invalid school snapshot'; end if;
  for r in select * from public.school_relation_catalog() loop
    perform public.school_sync_relation(p_school, r.table_name,
      public.school_relation_rows(p_data, r.table_name, r.data_path));
  end loop;
  update public.school_workspaces set metadata =
    (p_data - array['branches','teachers','classes','students','subjects','registers','fees','expenses',
      'books','loans','requests','notices','events','academic'])
    || jsonb_build_object('academic', coalesce(p_data->'academic','{}') -
      array['homework','submissions','exams','marks','lessons'])
    where id = p_school;
end $$;

create function public.school_attach_children(p_parents jsonb, p_children jsonb, p_fk text,
  p_field text, p_object boolean) returns jsonb
language sql immutable set search_path = public, pg_temp as $$
  with grouped as (
    select c->>p_fk as parent_id,
      case when p_object then jsonb_object_agg(c->>'studentId', c->'status')
        filter (where c->>'studentId' is not null)
        else jsonb_agg(c - p_fk order by n) end as children
    from jsonb_array_elements(p_children) with ordinality a(c,n) group by c->>p_fk
  )
  select coalesce(jsonb_agg(p || jsonb_build_object(p_field, coalesce(g.children,
    case when p_object then '{}'::jsonb else '[]'::jsonb end)) order by n), '[]'::jsonb)
  from jsonb_array_elements(p_parents) with ordinality a(p,n)
  left join grouped g on g.parent_id = p->>'id'
$$;

create function public.school_read_workspace(p_school text) returns jsonb
language plpgsql stable set search_path = public, pg_temp as $$
declare w public.school_workspaces%rowtype; r record; rows jsonb; all_rows jsonb := '{}'; result jsonb;
begin
  select * into w from public.school_workspaces where id = p_school;
  if not found then return null; end if;
  for r in select * from public.school_relation_catalog() loop
    execute format('select coalesce(jsonb_agg(public.school_decode_row(to_jsonb(t))
      order by sort_index,id), ''[]''::jsonb) from public.%I t where school_id = $1', r.table_name)
      into rows using p_school;
    all_rows := all_rows || jsonb_build_object(r.table_name, rows);
  end loop;
  all_rows := jsonb_set(all_rows, '{school_attendance_registers}', public.school_attach_children(
    all_rows->'school_attendance_registers', all_rows->'school_attendance_marks', 'registerId','marks', true));
  all_rows := jsonb_set(all_rows, '{school_fees}', public.school_attach_children(
    all_rows->'school_fees', all_rows->'school_fee_payments', 'feeId','payments', false));
  select coalesce(jsonb_agg(x - 'id' order by n), '[]'::jsonb) into rows
    from jsonb_array_elements(all_rows->'school_exam_marks') with ordinality a(x,n);
  all_rows := jsonb_set(all_rows, '{school_exam_marks}', rows);
  result := w.metadata;
  for r in select * from public.school_relation_catalog() where data_path is not null loop
    result := jsonb_set(result, r.data_path, all_rows->r.table_name, true);
  end loop;
  return jsonb_build_object('revision', w.revision, 'data', result);
end $$;

create function public.school_commit_workspace(p_school text, p_revision bigint, p_data jsonb, p_actor uuid)
returns jsonb language plpgsql set search_path = public, pg_temp as $$
declare current_revision bigint;
begin
  select revision into current_revision from public.school_workspaces where id = p_school for update;
  if not found then raise exception 'School workspace does not exist'; end if;
  if current_revision is distinct from p_revision then return jsonb_build_object('conflict', true); end if;
  perform public.school_store_relations(p_school, p_data);
  update public.school_workspaces set revision = current_revision + 1, updated_at = now() where id = p_school;
  insert into public.school_audit_events(school_id, revision, actor_id, action)
    values (p_school, current_revision + 1, p_actor, 'workspace_saved');
  return public.school_read_workspace(p_school);
end $$;

-- Explicit backfill. Never replaces an existing relational workspace.
create function public.school_backfill_legacy() returns jsonb
language plpgsql set search_path = public, pg_temp as $$
declare r record; copied text[] := '{}';
begin
  lock table public.school_state in share mode;
  for r in select * from public.school_state where id in ('main','role-demo') order by id loop
    if exists (select 1 from public.school_workspaces where id = r.id) then continue; end if;
    insert into public.school_workspaces(id, revision) values (r.id, r.revision);
    perform public.school_store_relations(r.id, r.data || jsonb_build_object(
      'academic', coalesce(r.data->'academic','{}'::jsonb)));
    insert into public.school_audit_events(school_id, revision, action)
      values (r.id, r.revision, 'legacy_backfill');
    copied := array_append(copied, r.id);
  end loop;
  if not exists (select 1 from public.school_workspaces where id = 'main') then
    insert into public.school_workspaces(id, metadata) values ('main', '{"version":1,"academic":{}}');
  end if;
  if 'main' = any(copied) then
    insert into public.parent_children(user_id, student_id)
      select a.user_id, child from public.school_accounts a
      cross join lateral unnest(a.student_ids) child
      where a.role = 'Parent'
      on conflict do nothing;
  end if;
  return jsonb_build_object('copied', to_jsonb(copied));
end $$;

create function public.school_validate_parent_link() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if not exists (select 1 from public.school_accounts where user_id = new.user_id and role = 'Parent')
    then raise exception 'Only Parent accounts can be linked to children'; end if;
  return new;
end $$;
create trigger school_parent_link_role before insert or update on public.parent_children
  for each row execute function public.school_validate_parent_link();

create function public.school_protect_parent_role() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if new.role <> 'Parent' and exists (select 1 from public.parent_children where user_id = old.user_id)
    then raise exception 'Remove parent links before changing role'; end if;
  return new;
end $$;
create trigger school_parent_role_change before update of role on public.school_accounts
  for each row execute function public.school_protect_parent_role();

-- Bootstrap a new workspace only when no legacy workspace needs backfilling.
create function public.school_initialize_workspace(p_school text, p_data jsonb) returns void
language plpgsql set search_path = public, pg_temp as $$
begin
  if p_school not in ('main','role-demo') then raise exception 'Unknown workspace'; end if;
  if exists (select 1 from public.school_workspaces where id = p_school) then return; end if;
  if exists (select 1 from public.school_state where id = p_school)
    then raise exception 'Backfill the legacy workspace first'; end if;
  insert into public.school_workspaces(id) values (p_school) on conflict do nothing;
  if found then
    perform public.school_store_relations(p_school, p_data);
    insert into public.school_audit_events(school_id, revision, action) values (p_school, 0, 'initialized');
  end if;
end $$;

create function public.school_set_parent_children(p_user uuid, p_students text[]) returns void
language plpgsql set search_path = public, pg_temp as $$
begin
  perform 1 from public.school_accounts where user_id = p_user and role = 'Parent' for update;
  if not found then raise exception 'Parent account not found'; end if;
  if coalesce(cardinality(p_students),0) < 1 or cardinality(p_students) > 100 or
    exists (select 1 from unnest(p_students) s(id) where id is null or not exists
      (select 1 from public.school_students t where t.school_id = 'main' and t.id = s.id and t.status = 'Active'))
    then raise exception 'Choose active students'; end if;
  delete from public.parent_children where user_id = p_user;
  insert into public.parent_children(user_id, student_id)
    select p_user, id from (select distinct unnest(p_students) id) s;
  -- Compatibility mirror for the previous application version.
  update public.school_accounts set student_ids = array(select distinct unnest(p_students)) where user_id = p_user;
end $$;

create function public.school_find_teacher(p_email text) returns text
language sql stable set search_path = public, pg_temp as $$
  select case when count(*) = 1 then min(id) else null end from public.school_teachers
  where school_id = 'main' and status <> 'Inactive' and lower(trim(email)) = lower(trim(p_email))
$$;

-- Functions are callable only by the trusted backend.
do $secure$
declare f record;
begin
  for f in select p.oid::regprocedure as signature from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname = any(array[
      'school_column_name','school_json_name','school_encode_row','school_decode_row','school_relation_rows',
      'school_sync_relation','school_store_relations','school_attach_children','school_read_workspace',
      'school_commit_workspace','school_backfill_legacy','school_initialize_workspace','school_set_parent_children',
      'school_find_teacher','school_validate_parent_link','school_protect_parent_role'])
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f.signature);
    execute format('grant execute on function %s to service_role', f.signature);
  end loop;
end $secure$;
