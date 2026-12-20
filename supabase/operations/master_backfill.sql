-- Run once after backup, a write freeze, and the schema migrations.
-- Existing relational workspaces are never overwritten.
select public.school_backfill_legacy();
alter table public.school_accounts validate constraint school_accounts_teacher_ref;

-- Compare the preserved legacy snapshot to the new relational representation.
select id, revision as legacy_revision,
  (public.school_read_workspace(id)->>'revision')::bigint as master_revision,
  (data || jsonb_build_object('academic', coalesce(data->'academic','{}'::jsonb))) =
    public.school_read_workspace(id)->'data' as identical
from public.school_state where id in ('main','role-demo') order by id;
