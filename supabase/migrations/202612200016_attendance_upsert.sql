-- Saving a register twice notified every absent child's family twice.
--
-- attendance.save deleted every mark for the class and inserted them again, so
-- a second save looked like a fresh set of insertions and the push trigger had
-- nothing to compare against. A teacher who saves, spots one wrong mark and
-- saves again sent a second notification to the parents of every absent child
-- in the class. Migration 015 fixed this for updates; this is the same fault
-- reached through the other door.
--
-- The marks are now upserted, so a re-save is an update and the trigger can see
-- what actually changed. Marks no longer submitted are still removed, and marks
-- belonging to students who have left the active roster are still kept.
--
-- The function is patched rather than retyped: it is long, it is shared with
-- every other write, and copying it by hand to change six lines is how a
-- transcription error gets in. The search text is assembled line by line so
-- that the line endings of this file cannot decide whether it matches, and the
-- migration fails loudly if it does not.
begin;

do $patch$
declare source text; patched text; wanted text; replacement text;
begin
  select pg_get_functiondef(p.oid) into source from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'school_write_records_previous';
  if source is null then raise exception 'school_write_records_previous is missing'; end if;

  wanted := concat_ws(chr(10),
    '    -- Keep historical marks for students who have left the active roster.',
    '    delete from public.school_attendance_marks m where m.school_id=p_school and m.register_id=saved_register',
    '      and exists(select 1 from public.school_students s where s.school_id=p_school and s.id=m.student_id and s.class_id=cls and s.status=''Active'');',
    '    for item in select m.key,m.value from jsonb_each_text(p_input->''marks'') m loop',
    '      insert into public.school_attendance_marks(school_id,id,sort_index,register_id,student_id,status)',
    '        values(p_school,jsonb_build_array(saved_register,item.key)::text,0,saved_register,item.key,item.value);',
    '    end loop;');

  replacement := concat_ws(chr(10),
    '    -- Keep historical marks for students who have left the active roster,',
    '    -- and drop only those whose mark is no longer being submitted.',
    '    delete from public.school_attendance_marks m where m.school_id=p_school and m.register_id=saved_register',
    '      and not exists(select 1 from jsonb_each_text(p_input->''marks'') k where k.key=m.student_id)',
    '      and exists(select 1 from public.school_students s where s.school_id=p_school and s.id=m.student_id and s.class_id=cls and s.status=''Active'');',
    '    -- Upserted rather than deleted and re-inserted, so that saving the same',
    '    -- register again is an update the push trigger can compare, instead of a',
    '    -- fresh insertion that notifies every absent family a second time.',
    '    for item in select m.key,m.value from jsonb_each_text(p_input->''marks'') m loop',
    '      insert into public.school_attendance_marks(school_id,id,sort_index,register_id,student_id,status)',
    '        values(p_school,jsonb_build_array(saved_register,item.key)::text,0,saved_register,item.key,item.value)',
    '        on conflict (school_id,register_id,student_id) do update set status=excluded.status;',
    '    end loop;');

  patched := replace(source, wanted, replacement);
  if patched = source then
    raise exception 'the attendance mark write was not found in its expected shape';
  end if;
  execute patched;
end $patch$;

commit;
