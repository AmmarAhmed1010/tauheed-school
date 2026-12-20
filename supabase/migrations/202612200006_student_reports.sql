-- Student reports are stored separately from workspace snapshots so teachers can
-- save their own sections independently.
begin;

create table public.school_subject_remarks (
  school_id text not null references public.school_workspaces(id),
  student_id text not null,
  subject_id text not null,
  teacher_id text not null,
  rating text not null check (rating in ('Excellent','Very good','Good','Satisfactory','Needs improvement')),
  comment text not null default '' check (length(comment) <= 2000),
  version bigint not null check (version > 0),
  updated_at timestamptz not null default now(),
  primary key (school_id, student_id, subject_id),
  foreign key (school_id, student_id) references public.school_students(school_id,id) deferrable initially deferred,
  foreign key (school_id, subject_id) references public.school_subjects(school_id,id) deferrable initially deferred,
  foreign key (school_id, teacher_id) references public.school_teachers(school_id,id) deferrable initially deferred
);

create table public.school_class_remarks (
  school_id text not null references public.school_workspaces(id),
  student_id text not null,
  class_id text not null,
  teacher_id text not null,
  ratings jsonb not null default '{}' check (jsonb_typeof(ratings) = 'object'),
  comment text not null default '' check (length(comment) <= 2000),
  version bigint not null check (version > 0),
  updated_at timestamptz not null default now(),
  primary key (school_id, student_id, class_id),
  foreign key (school_id, student_id) references public.school_students(school_id,id) deferrable initially deferred,
  foreign key (school_id, class_id) references public.school_classes(school_id,id) deferrable initially deferred,
  foreign key (school_id, teacher_id) references public.school_teachers(school_id,id) deferrable initially deferred
);

alter table public.school_subject_remarks enable row level security;
alter table public.school_class_remarks enable row level security;
revoke all on public.school_subject_remarks, public.school_class_remarks from public, anon, authenticated;
grant all on public.school_subject_remarks, public.school_class_remarks to service_role;

create function public.school_student_report(p_school text, p_role text, p_person text, p_student text)
returns jsonb language plpgsql stable set search_path = public, pg_temp as $$
declare
  student public.school_students%rowtype;
  classroom public.school_classes%rowtype;
  result jsonb;
begin
  if p_role not in ('Management','Teacher') then raise exception 'Report access required'; end if;
  select * into student from public.school_students where school_id=p_school and id=p_student;
  if not found or not public.school_visible_class(p_school,p_role,p_person,student.class_id) then
    raise exception 'Student report not found';
  end if;
  select * into classroom from public.school_classes where school_id=p_school and id=student.class_id;
  select jsonb_build_object(
    'studentId',student.id,'studentName',student.name,'classId',classroom.id,'className',classroom.name,'roll',student.roll,
    'subjects',coalesce((select jsonb_agg(jsonb_build_object(
      'subjectId',s.id,'name',s.name,'teacherName',t.name,'rating',r.rating,'comment',coalesce(r.comment,''),
      'version',coalesce(r.version,0),'updatedAt',r.updated_at,
      'canEdit',p_role='Teacher' and p_person=s.teacher_id and student.status='Active') order by s.name,s.id)
      from public.school_subjects s left join public.school_teachers t on t.school_id=s.school_id and t.id=s.teacher_id
      left join public.school_subject_remarks r on r.school_id=s.school_id and r.subject_id=s.id and r.student_id=student.id
      where s.school_id=p_school and s.class_id=classroom.id),'[]'::jsonb),
    'classRemark',jsonb_build_object(
      'teacherName',(select name from public.school_teachers where school_id=p_school and id=classroom.teacher_id),
      'ratings',coalesce((select ratings from public.school_class_remarks where school_id=p_school and student_id=student.id and class_id=classroom.id),'{}'::jsonb),
      'comment',coalesce((select comment from public.school_class_remarks where school_id=p_school and student_id=student.id and class_id=classroom.id),''),
      'version',coalesce((select version from public.school_class_remarks where school_id=p_school and student_id=student.id and class_id=classroom.id),0),
      'updatedAt',(select updated_at from public.school_class_remarks where school_id=p_school and student_id=student.id and class_id=classroom.id),
      'canEdit',p_role='Teacher' and p_person=classroom.teacher_id and student.status='Active'),
    'attendance',(select jsonb_build_object(
      'present',count(*) filter (where m.status='Present'),'late',count(*) filter (where m.status='Late'),
      'absent',count(*) filter (where m.status='Absent'),'excused',count(*) filter (where m.status='Excused'))
      from public.school_attendance_marks m join public.school_attendance_registers a on a.school_id=m.school_id and a.id=m.register_id
      where m.school_id=p_school and m.student_id=student.id and a.class_id=classroom.id
        and m.status in ('Present','Late','Absent','Excused'))
  ) into result;
  return result;
end $$;

create function public.school_save_student_report(p_school text, p_role text, p_person text, p_actor uuid,
  p_version bigint, p_input jsonb) returns jsonb language plpgsql set search_path = public, pg_temp as $$
declare
  student public.school_students%rowtype;
  classroom public.school_classes%rowtype;
  subject public.school_subjects%rowtype;
  section text := p_input->>'section';
  note text := trim(coalesce(p_input->>'comment',''));
  rating text := p_input->>'rating';
  values_json jsonb := coalesce(p_input->'ratings','{}'::jsonb);
  current_version bigint;
  rev bigint;
begin
  if p_role <> 'Teacher' or not exists(select 1 from public.school_teachers where school_id=p_school and id=p_person and status <> 'Inactive') then
    raise exception 'Active teacher access required';
  end if;
  -- Serialize saves with all other school writes, while checking the version
  -- of the individual section to allow different teachers to save independently.
  select revision into rev from public.school_workspaces where id=p_school for update;
  if not found then raise exception 'School workspace is unavailable'; end if;
  select * into student from public.school_students where school_id=p_school and id=p_input->>'studentId' and status='Active';
  if not found or not public.school_visible_class(p_school,p_role,p_person,student.class_id) then raise exception 'Student report not found'; end if;
  select * into classroom from public.school_classes where school_id=p_school and id=student.class_id;
  if length(note)>2000 then raise exception 'Comment is too long'; end if;
  if section='subject' then
    select * into subject from public.school_subjects where school_id=p_school and id=p_input->>'subjectId' and class_id=classroom.id and teacher_id=p_person;
    if not found then raise exception 'Only the assigned subject teacher can update this remark'; end if;
    if rating is null or rating not in ('Excellent','Very good','Good','Satisfactory','Needs improvement') then raise exception 'Choose a valid rating'; end if;
    select version into current_version from public.school_subject_remarks where school_id=p_school and student_id=student.id and subject_id=subject.id;
    current_version := coalesce(current_version,0);
    if p_version is distinct from current_version then return jsonb_build_object('conflict',true,'revision',current_version); end if;
    insert into public.school_subject_remarks(school_id,student_id,subject_id,teacher_id,rating,comment,version)
      values(p_school,student.id,subject.id,p_person,rating,note,current_version+1)
      on conflict (school_id,student_id,subject_id) do update set teacher_id=excluded.teacher_id,rating=excluded.rating,
        comment=excluded.comment,version=excluded.version,updated_at=now();
  elsif section='class' then
    if classroom.teacher_id is distinct from p_person then raise exception 'Only the class teacher can update class remarks'; end if;
    if jsonb_typeof(values_json) is distinct from 'object' then raise exception 'Check the class ratings'; end if;
    if exists(select 1 from jsonb_each(values_json) x where x.key not in ('cleanliness','homework','punctuality','behavior','participation')
      or jsonb_typeof(x.value)<>'string' or x.value #>> '{}' not in ('Excellent','Very good','Good','Satisfactory','Needs improvement'))
      or (values_json='{}'::jsonb and note='') then raise exception 'Choose valid class ratings or enter a comment'; end if;
    select version into current_version from public.school_class_remarks where school_id=p_school and student_id=student.id and class_id=classroom.id;
    current_version := coalesce(current_version,0);
    if p_version is distinct from current_version then return jsonb_build_object('conflict',true,'revision',current_version); end if;
    insert into public.school_class_remarks(school_id,student_id,class_id,teacher_id,ratings,comment,version)
      values(p_school,student.id,classroom.id,p_person,values_json,note,current_version+1)
      on conflict (school_id,student_id,class_id) do update set teacher_id=excluded.teacher_id,ratings=excluded.ratings,
        comment=excluded.comment,version=excluded.version,updated_at=now();
  else raise exception 'Choose a valid report section'; end if;
  update public.school_workspaces set revision=revision+1,updated_at=now() where id=p_school returning revision into rev;
  insert into public.school_audit_events(school_id,revision,actor_id,action) values(p_school,rev,p_actor,'report.save');
  return jsonb_build_object('revision',current_version+1,'id',student.id,'created',0);
end $$;

revoke all on function public.school_student_report(text,text,text,text) from public,anon,authenticated;
revoke all on function public.school_save_student_report(text,text,text,uuid,bigint,jsonb) from public,anon,authenticated;
grant execute on function public.school_student_report(text,text,text,text) to service_role;
grant execute on function public.school_save_student_report(text,text,text,uuid,bigint,jsonb) to service_role;
commit;
