# Master school backend

The master schema stores school records in relational tables. The application
continues to use its existing workspace API through server-only PostgreSQL
functions. Supabase Auth supplies identities, and the Next.js server enforces
role and child access before returning records.

## Tables

| Area | Tables |
| --- | --- |
| Workspaces | `school_workspaces`, `school_audit_events` |
| Accounts and family | `school_accounts`, `parent_children`, `school_legacy_student_accounts` |
| School | `school_branches`, `school_teachers`, `school_classes`, `school_students`, `school_subjects` |
| Attendance | `school_attendance_registers`, `school_attendance_marks` |
| Finance | `school_fees`, `school_fee_payments`, `school_expenses` |
| Academics | `school_homework`, `school_homework_submissions`, `school_exams`, `school_exam_marks`, `school_lessons` |
| Student reports | `school_subject_remarks`, `school_class_remarks` |
| Library | `school_books`, `school_loans` |
| Operations | `school_requests`, `school_notices`, `school_events` |

Foreign keys keep records inside the same workspace. `parent_children` supports
multiple children per parent and multiple parents per child. It links Auth
accounts to active student records. Student accounts are archived and lose
school access in the parent-role migration. Existing Principal accounts become
School Admin accounts, stored as Management.

Tables and functions are restricted to the server's service role. Keep the
service key on the server. The API applies role-specific filtering and validates
teacher and parent writes. The audit table records workspace saves and actor IDs.
It does not record field-level changes.

## Cutover

1. Back up the Supabase database and Auth mappings. Test on a separate project
   first. Freeze writes to the old application during the cutover.
2. Run `supabase/operations/master_preflight.sql` in the SQL editor. Resolve
   reported missing references and duplicate IDs. Review duplicate teacher
   account links and the legacy data before proceeding.
3. Apply migrations in order through
   `202612200006_student_reports.sql`. The parent-role migration archives old
   student account mappings before removing their access. It promotes Principal
   mappings to Management.
4. Run `supabase/operations/master_backfill.sql`. It copies the main and
   historical workspaces without overwriting an existing relational workspace.
   Review the comparison results. Investigate any mismatch before deployment.
   Other legacy snapshots remain in `school_state`.
5. Deploy this application version and verify School Admin, IT, Teacher and
   Parent access. Test sibling switching, attendance, fee payments and published
   results. Resume writes after verification.

The single-school migration permits parent accounts without linked children and
initializes the internal school reference when the main workspace is empty.
Existing school references are preserved. If applying SQL manually in the
dashboard, reconcile migration history before pushing further migrations.

The old `school_state` rows remain available as a cutover snapshot. The new
application writes to the relational tables. Rolling back the application alone
after new writes would expose stale legacy data. Plan a coordinated restore or
reverse export before rollback.

## Checks

Run `npm run check:records` for bounded search, role scope, targeted writes and
preservation of unloaded records. Run `npm run check:master` for an isolated PostgreSQL-compatible migration and
round-trip test. It exercises a full fictional dataset, foreign keys, parent
links, revision conflicts, rollback and access grants. Run `npm run check` and
`npm run build` for application checks.

The compatibility API still reads and saves workspace snapshots for existing
mobile clients and other tools. The four on-demand web sections use bounded
database queries and atomic record commands instead; see
[the records guide](../docs/on-demand-records.md). Both paths use the same
workspace revision lock and audit history.

Student reports use separate, versioned records for each subject and class
teacher section. Teachers can update their assigned sections for active students.
School Admins can view reports. Attendance summarizes saved marks for the
student's current class across all recorded dates. Late marks count as attended,
and excused marks are excluded from the rate. Run `npm run check:reports` to
verify report permissions, attendance and concurrent edits.

Migration `202612200007_scan_payments_print.sql` adds stable scan identifiers,
payment receipts and private student photos. Verify the live deployment's
Supabase URL and take a fresh backup before applying it. The migration retains
historical payments and creates a receipt for each. See
[scan and print operations](../docs/scan-and-print.md).
