-- Two faults found by testing the live site end to end.
--
-- 1. Re-notification. The update trigger saw only the new rows, so it could not
--    tell a changed mark from an unchanged one. The snapshot path rewrites whole
--    relations on every save, which makes every mark an update, so filing a
--    leave request re-notified a parent for every register in the school. The
--    nightly drain used to hide the cost; sending at once does not. The trigger
--    now compares against the old rows and queues only where a mark actually
--    became Absent or Late.
--
--    The audience was also the whole register, so correcting one child's mark
--    notified the parents of every absent child in it. It is now the one
--    student, which is what the message says anyway.
--
-- 2. Leave decisions never reached anybody. The trigger looked for a teacher
--    whose person_id equalled `person`, but `person` holds a display name and
--    the filer's id is in requester_id, so the lookup always failed and the
--    push was silently dropped. Leave is filed by a parent for a child, not by
--    a teacher, so it now answers the account that filed it: the teacher for a
--    teacher's own request, and the child's parents otherwise, students having
--    no logins of their own.
begin;

-- Recipients: one student rather than a whole register. The mark is re-checked
-- at send time, so a mark corrected back to Present before the message goes out
-- reaches nobody.
create or replace function public.school_push_recipients(p_school text, p_audience jsonb)
returns table(user_id uuid) language sql stable set search_path = public, pg_temp as $$
  select distinct c.user_id from public.parent_children c
    join public.school_attendance_marks m
      on m.school_id = p_school and m.student_id = c.student_id
    where p_audience->>'kind' = 'attendance'
      and c.student_id = p_audience->>'studentId'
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

create or replace function public.school_push_on_attendance() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public.school_queue_push(m.school_id,
    jsonb_build_object('kind','attendance','registerId',m.register_id,'studentId',m.student_id),
    'Attendance recorded',
    'Your child was marked absent or late today. Open the app for the register.',
    jsonb_build_object('tab','Attendance'))
  from (select distinct school_id, register_id, student_id from marked
        where status in ('Absent','Late')) m;
  return null;
end $$;

-- An update only counts when the mark changed into Absent or Late.
create function public.school_push_on_attendance_change() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public.school_queue_push(m.school_id,
    jsonb_build_object('kind','attendance','registerId',m.register_id,'studentId',m.student_id),
    'Attendance recorded',
    'Your child was marked absent or late today. Open the app for the register.',
    jsonb_build_object('tab','Attendance'))
  from (select distinct n.school_id, n.register_id, n.student_id from marked n
          join prior o on o.school_id = n.school_id and o.id = n.id
         where n.status in ('Absent','Late') and o.status is distinct from n.status) m;
  return null;
end $$;

drop trigger if exists school_push_attendance_update on public.school_attendance_marks;
create trigger school_push_attendance_update after update on public.school_attendance_marks
  referencing old table as prior new table as marked for each statement
  execute function public.school_push_on_attendance_change();

create or replace function public.school_push_on_request() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare recipient uuid;
begin
  if new.status not in ('Approved','Rejected') or (tg_op = 'UPDATE' and old.status = new.status)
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
      jsonb_build_object('kind','account','userId',recipient,'requestId',new.id),
      coalesce(nullif(trim(new.name),''),'Request') || ' ' || lower(new.status),
      'Your request from ' || to_char(new.from_date,'DD Mon') || ' has been '
        || lower(new.status) || '.',
      jsonb_build_object('tab','Leave requests'));
  end loop;
  return null;
end $$;

revoke all on function public.school_push_on_attendance_change() from public, anon, authenticated;

commit;
