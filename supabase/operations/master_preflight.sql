-- Read-only checks. Run before applying the master migrations.
-- Results with affected > 0 need review before cutover.
with collections as (
  select s.id as workspace, c.path, c.items
  from public.school_state s
  cross join lateral (values
    ('branches', s.data->'branches'), ('teachers', s.data->'teachers'),
    ('classes', s.data->'classes'), ('students', s.data->'students'),
    ('subjects', s.data->'subjects'), ('registers', s.data->'registers'),
    ('fees', s.data->'fees'), ('expenses', s.data->'expenses'),
    ('books', s.data->'books'), ('loans', s.data->'loans'),
    ('requests', s.data->'requests'), ('notices', s.data->'notices'), ('events', s.data->'events'),
    ('homework', s.data#>'{academic,homework}'), ('submissions', s.data#>'{academic,submissions}'),
    ('exams', s.data#>'{academic,exams}'), ('marks', s.data#>'{academic,marks}'),
    ('lessons', s.data#>'{academic,lessons}')
  ) c(path, items) where s.id in ('main','role-demo')
), records as (
  select workspace, path, item from collections
  cross join lateral jsonb_array_elements(case when jsonb_typeof(items) = 'array' then items else '[]' end) item
), refs(source, field, target) as (values
  ('teachers','branchId','branches'), ('classes','branchId','branches'), ('classes','teacherId','teachers'),
  ('students','classId','classes'), ('subjects','classId','classes'), ('subjects','teacherId','teachers'),
  ('registers','classId','classes'), ('fees','studentId','students'), ('expenses','branchId','branches'),
  ('loans','bookId','books'), ('loans','studentId','students'), ('requests','branchId','branches'),
  ('requests','classId','classes'), ('homework','teacherId','teachers'), ('homework','classId','classes'),
  ('submissions','homeworkId','homework'), ('submissions','studentId','students'),
  ('exams','teacherId','teachers'), ('exams','classId','classes'), ('exams','subjectId','subjects'),
  ('exams','createdBy','teachers'), ('marks','examId','exams'), ('marks','studentId','students'),
  ('lessons','classId','classes'), ('lessons','teacherId','teachers')
), issues as (
  select workspace, 'invalid collection: ' || path as issue, count(*) as affected from collections
    where items is not null and jsonb_typeof(items) <> 'array' group by workspace, path
  union all
  select workspace, 'duplicate id: ' || path, count(*) from (
    select workspace, path, item->>'id' from records where item ? 'id'
    group by workspace, path, item->>'id' having count(*) > 1
  ) d group by workspace, path
  union all
  select a.workspace, 'missing reference: ' || r.source || '.' || r.field, count(*)
  from records a join refs r on r.source = a.path
  where nullif(a.item->>r.field, '') is not null and not exists (
    select 1 from records b where b.workspace = a.workspace and b.path = r.target and b.item->>'id' = a.item->>r.field
  ) group by a.workspace, r.source, r.field
)
select * from issues order by workspace, issue;

select role, count(*) as accounts from public.school_accounts group by role order by role;
select count(*) as duplicate_teacher_links from (
  select person_id from public.school_accounts where role = 'Teacher' and person_id is not null
  group by person_id having count(*) > 1
) duplicates;
select count(*) as missing_teacher_records from public.school_accounts a
where a.role = 'Teacher' and not exists (
  select 1 from public.school_state s
  cross join lateral jsonb_array_elements(coalesce(s.data->'teachers','[]')) t
  where s.id = 'main' and t->>'id' = a.person_id
);
