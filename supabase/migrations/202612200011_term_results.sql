-- Term results replace the exam and result card system.
--
-- School Admin enters marks per subject in Student details. Drafts stay inside
-- the school; publishing a term makes it visible to linked parents. Terms are
-- written YYYY-Tn, the same form as report publication.
--
-- The school_exams and school_exam_marks tables are real academic history and
-- are deliberately left in place. Writes to them stop in the next migration;
-- dropping them is a separate decision taken after reviewing production.
begin;

create table public.school_term_results (
  school_id text not null references public.school_workspaces(id),
  student_id text not null,
  term text not null check (term ~ '^\d{4}-T[1-3]$'),
  subject text not null check (length(subject) between 1 and 120),
  marks_earned numeric(6,2) not null check (marks_earned >= 0),
  total_marks numeric(6,2) not null check (total_marks > 0 and total_marks <= 9999),
  feedback text not null default '' check (length(feedback) <= 2000),
  status text not null check (status in ('Draft','Published')),
  version bigint not null check (version > 0),
  updated_at timestamptz not null default now(),
  primary key (school_id, student_id, term, subject),
  -- A score above the paper total is always a mistake.
  check (marks_earned <= total_marks),
  foreign key (school_id, student_id) references public.school_students(school_id,id) deferrable initially deferred
);
create index on public.school_term_results(school_id, student_id, term desc);

alter table public.school_term_results enable row level security;
revoke all on public.school_term_results from public, anon, authenticated;
grant all on public.school_term_results to service_role;

-- Marks for one student, grouped by term. A parent sees published terms only; a
-- draft never leaves the school.
create function public.school_term_results_for(p_school text, p_role text, p_person text,
  p_children text[], p_student text) returns jsonb
language plpgsql stable set search_path = public, pg_temp as $$
declare student public.school_students%rowtype; classroom public.school_classes%rowtype;
begin
  if p_role not in ('Management','Parent') then raise exception 'Result access required'; end if;
  if coalesce(p_student,'')='' or not public.school_visible_student(p_school,p_role,p_person,p_children,p_student)
    then raise exception 'Student results not found'; end if;
  select * into student from public.school_students where school_id=p_school and id=p_student;
  select * into classroom from public.school_classes where school_id=p_school and id=student.class_id;
  return jsonb_build_object(
    'studentId',student.id,'studentName',student.name,'roll',student.roll,
    'className',coalesce(classroom.name,''),
    'terms',coalesce((select jsonb_agg(t order by t->>'term' desc) from (
      select jsonb_build_object(
        'term',r.term,
        'status',case when bool_and(r.status='Published') then 'Published'
          when bool_or(r.status='Published') then 'Part published' else 'Draft' end,
        'marksEarned',sum(r.marks_earned),'totalMarks',sum(r.total_marks),
        'percentage',round(sum(r.marks_earned)*100/nullif(sum(r.total_marks),0),2),
        'subjects',jsonb_agg(jsonb_build_object('subject',r.subject,
          'marksEarned',r.marks_earned,'totalMarks',r.total_marks,
          'feedback',r.feedback,'status',r.status,'version',r.version) order by r.subject)) as t
      from public.school_term_results r
      where r.school_id=p_school and r.student_id=student.id
        and (p_role='Management' or r.status='Published')
      group by r.term) grouped),'[]'::jsonb));
end $$;

-- School Admin enters and publishes results. Teachers have no result workflow at
-- all, which is the point of replacing the exam system.
create function public.school_write_term_result(p_school text, p_role text, p_actor uuid,
  p_version bigint, p_action text, p_input jsonb) returns jsonb
language plpgsql set search_path = public, pg_temp as $$
declare student public.school_students%rowtype; which text := p_input->>'term';
  paper text := btrim(coalesce(p_input->>'subject','')); earned numeric; total numeric;
  note text := btrim(coalesce(p_input->>'feedback','')); current_version bigint; rev bigint; made integer := 0;
begin
  if p_role is distinct from 'Management' then raise exception 'School management access required'; end if;
  if which !~ '^\d{4}-T[1-3]$' then raise exception 'Choose a valid term'; end if;
  select revision into rev from public.school_workspaces where id=p_school for update;
  if not found then raise exception 'School workspace is unavailable'; end if;
  select * into student from public.school_students where school_id=p_school and id=p_input->>'studentId';
  if not found then raise exception 'Student results not found'; end if;

  if p_action='result.publish' then
    update public.school_term_results set status='Published',version=version+1,updated_at=now()
      where school_id=p_school and student_id=student.id and term=which and status='Draft';
    get diagnostics made = row_count;
    if made=0 and not exists(select 1 from public.school_term_results
      where school_id=p_school and student_id=student.id and term=which)
      then raise exception 'Enter at least one subject result before publishing'; end if;
  elsif p_action='result.delete' then
    delete from public.school_term_results
      where school_id=p_school and student_id=student.id and term=which and subject=paper;
    get diagnostics made = row_count;
    if made=0 then raise exception 'Student results not found'; end if;
  elsif p_action='result.save' then
    if paper='' or length(paper)>120 then raise exception 'Enter a subject name'; end if;
    earned := nullif(p_input->>'marksEarned','')::numeric;
    total := nullif(p_input->>'totalMarks','')::numeric;
    if total is null or total='NaN'::numeric or total<=0 or total>9999 or total<>round(total,2)
      then raise exception 'Enter valid total marks'; end if;
    if earned is null or earned='NaN'::numeric or earned<0 or earned<>round(earned,2)
      then raise exception 'Enter valid marks earned'; end if;
    if earned>total then raise exception 'Marks earned cannot exceed the total marks'; end if;
    if length(note)>2000 then raise exception 'Feedback is too long'; end if;
    select version into current_version from public.school_term_results
      where school_id=p_school and student_id=student.id and term=which and subject=paper;
    current_version := coalesce(current_version,0);
    if p_version is distinct from current_version
      then return jsonb_build_object('conflict',true,'revision',current_version); end if;
    -- A correction to an already published subject stays published, so parents
    -- see the fix without the term being republished.
    insert into public.school_term_results(school_id,student_id,term,subject,
        marks_earned,total_marks,feedback,status,version)
      values(p_school,student.id,which,paper,earned,total,note,'Draft',1)
      on conflict (school_id,student_id,term,subject) do update
        set marks_earned=excluded.marks_earned,total_marks=excluded.total_marks,
          feedback=excluded.feedback,version=public.school_term_results.version+1,updated_at=now();
    made := 1;
  else raise exception 'Unknown result action';
  end if;

  update public.school_workspaces set revision=revision+1,updated_at=now() where id=p_school
    returning revision into rev;
  insert into public.school_audit_events(school_id,revision,actor_id,action)
    values(p_school,rev,p_actor,p_action);
  return jsonb_build_object('revision',
    coalesce((select version from public.school_term_results
      where school_id=p_school and student_id=student.id and term=which and subject=paper),rev),
    'id',student.id,'created',made);
end $$;

-- Copied from 202612200010, with term results routed alongside published reports.
create or replace function public.school_query_records(p_school text, p_role text, p_person text, p_kind text,
  p_params jsonb default '{}', p_children text[] default '{}')
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare result jsonb;
begin
  -- Published reports carry their own shared scope check for every role.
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

revoke all on function public.school_term_results_for(text,text,text,text[],text),
  public.school_write_term_result(text,text,uuid,bigint,text,jsonb) from public,anon,authenticated;
grant execute on function public.school_term_results_for(text,text,text,text[],text),
  public.school_write_term_result(text,text,uuid,bigint,text,jsonb) to service_role;

commit;
