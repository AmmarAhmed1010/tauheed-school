-- A parent can be provisioned before a child is admitted. Access remains
-- limited to the active children explicitly linked to the account.
alter table public.school_accounts drop constraint if exists school_accounts_link_check;
alter table public.school_accounts add constraint school_accounts_link_check
  check (role <> 'Teacher' or person_id is not null);

create or replace function public.school_set_parent_children(p_user uuid, p_students text[]) returns void
language plpgsql set search_path = public, pg_temp as $$
begin
  perform 1 from public.school_accounts where user_id = p_user and role = 'Parent' for update;
  if not found then raise exception 'Parent account not found'; end if;
  if p_students is null or cardinality(p_students) > 100 or
    exists (select 1 from unnest(p_students) s(id) where id is null or not exists
      (select 1 from public.school_students t where t.school_id = 'main' and t.id = s.id and t.status = 'Active'))
    then raise exception 'Choose active students'; end if;
  delete from public.parent_children where user_id = p_user;
  insert into public.parent_children(user_id, student_id)
    select p_user, id from (select distinct unnest(p_students) id) s;
  update public.school_accounts set student_ids = array(select distinct unnest(p_students)) where user_id = p_user;
end $$;

-- Initialize the internal school reference for an empty main workspace.
-- Existing school records and their relationships are preserved.
with inserted as (
  insert into public.school_branches(school_id, id, sort_index, name, address, active)
    select id, 'tauheed-school', 0, 'Tauheed School', '', true
    from public.school_workspaces
    where id = 'main' and not exists
      (select 1 from public.school_branches where school_id = 'main')
    on conflict do nothing returning school_id
), bumped as (
  update public.school_workspaces w set revision = w.revision + 1, updated_at = now()
    from inserted i where w.id = i.school_id returning w.id, w.revision
)
insert into public.school_audit_events(school_id, revision, action)
  select id, revision, 'school.initialize' from bumped;
