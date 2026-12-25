# Implementation plan

Scope agreed for the next build: parent login flow, student linking, IT role,
PTM reports, fees, teacher and class teacher roles, custom notifications and
attendance push, plus term results replacing the exam and result card system. This plan is a companion to [REQUIREMENTS.md](../REQUIREMENTS.md)
and records the decisions behind each phase.

## Decisions

| Area | Decision |
| --- | --- |
| Fee payments | Support partial payments and admin reversal with a reason |
| Fee pipeline | Full pipeline: per-student monthly fee, admission date, due dates, Overdue, automatic monthly generation |
| PTM reports | Parents read published reports only; remarks stay private until published |
| IT role | Web trimmed to exactly four tabs: Teacher, Student, Attendance, Approval Center |
| Teacher role | Spec tabs plus Student reports; Exams, Result cards, Reports, Books and Request management removed |
| Notices | Every classification: broadcast audiences, classes, individual students or parents, individual teachers, and per-child notices |
| Push | Expo push service, free to send, 600 notifications per second per project |
| Push recipients | Attendance alerts to parents; notices and approval decisions to teachers |
| Report publishing | School Admin and the class teacher may both publish |
| Push on Late | Both Absent and Late push to parents |
| Term results | Build as its own phase; retire the exam and result card system |
| Password reset | School Admin resets passwords; no self-service reset |
| Testing | Web application only; mobile is tested separately on a device |

## Architectural constraint

The application has two data paths. The on-demand path in
`lib/school-records-server.ts` serves bounded queries to staff. Its `identity()`
helper rejects Parent, so parents are served only by the legacy workspace
snapshot in `lib/school-hosted.ts`, filtered by `viewSchool()`.

Parent fees, published PTM reports, published term results and targeted notices
all need parents to read server-filtered records. Extending the on-demand path to
Parent is therefore a prerequisite for four phases and is done first.

## Phase 0 — Parent access to the records API — done

Migration `202612200008_parent_access.sql`.

Built as a dispatcher rather than a rewrite: the existing 200-line
`school_query_records` was renamed to `school_query_staff_records` and left
untouched, and a new `school_query_records` owns role routing. Staff query
behaviour is unchanged. Parent queries go to `school_parent_records`, which
checks the kind whitelist before the child scope so an unsupported kind and an
unlinked child give nothing away about each other.

- Add `school_visible_student(p_school, p_role, p_person, p_children, p_student)`
  mirroring the existing `school_visible_class`.
- Thread a child-id array through `school_query_records` and accept the Parent
  role in `identity()` with that scope applied to every branch.
- Reject any parent query whose target student is not linked, without revealing
  whether the record exists.

Exit check: a parent request for an unlinked child returns the same error as a
request for a missing child.

## Phase 1 — Fees — done

Migration `202612200009_fee_schedule.sql`. The largest phase and mostly SQL.

Reversal is a contra entry: a negative payment row against the same voucher, so
every existing `sum(amount)` balance stays correct with no change. This needed
the `check (amount > 0)` from migration 002 relaxed to `amount <> 0`; the
constraint name is resolved from the catalogue rather than assumed. Generation
was scheduled nightly here; migration 014 removed that. School Admin issues a
month's vouchers from "Generate missing vouchers" on Fees, at each student's own
monthly fee, and prints the class in one
go, so when to bill stays a decision rather than something done unasked.

`monthly_fee`, `admission_date` and `due_date` are in the `school_sync_relation`
exclusion list, so a whole-row save through the legacy snapshot can never blank
them. `monthlyFee` is stripped for Teacher, IT and Parent on both the records API
and the snapshot path.

1. `school_students`: add `monthly_fee numeric(14,2)` and `admission_date date`.
2. `school_fees`: add `due_date date`.
3. Admission form takes the monthly fee in PKR and the admission date, validated
   before saving. Changing the amount affects future vouchers only; existing
   vouchers and payments stay unchanged.
4. Partial payments: `school_confirm_payment` accepts any amount greater than
   zero and not above the outstanding balance, replacing the current rule that
   the payment must equal the balance exactly. Keep the existing replay
   idempotency and write one receipt per payment. Remove the hardcoded
   `amount: balance` in `components/RecordForms.tsx` and add an amount field.
5. Status derivation adds Overdue when a balance remains after the due date.
   Paid, Part Paid and Unpaid stay as they are.
6. Reversal: `school_reverse_payment(p_school, p_role, p_actor, p_payment, p_reason)`.
   The original payment row and its receipt are preserved; a reversal entry is
   added with the reason and actor; the balance recalculates; payment history
   shows both lines.
7. Automatic generation: an idempotent `school_generate_vouchers(p_school, p_month)`
   plus a protected route driven by Vercel Cron, with a manual run for admins.
   One voucher per active student per month, due on the 10th, Asia/Karachi.
   A student admitted after the 1st gets a full-fee voucher immediately, due ten
   days after admission.
8. A student joining on the 4th receives a full voucher due on the 14th.
9. Parent Fees tab shows vouchers, payment history and receipts, using Phase 0.

**Data risk — preflight written, constraint not added.**
`supabase/operations/fee_duplicate_preflight.sql` reports duplicates and changes
nothing. Run it against production and reconcile before any later migration adds
the constraint. There is no unique constraint on student and month today, and
`ClassPrintWorkspace` already warns about duplicate vouchers, so duplicates may
exist in production. Add a preflight that reports duplicates, reconcile them,
then add the constraint. Do not add the constraint blind.

## Phase 2 — PTM reports — done

Migration `202612200010_report_publication.sql`.

A term is written `YYYY-Tn`, n being 1 to 3, so terms sort by text; the UI shows
it as "Term 1 2026". Publishing works on a whole class at once, which is the
actual PTM workflow, and re-publishing a term replaces its frozen copy so a
correction made after the meeting can be re-issued. The snapshot is the existing
`school_student_report` payload with the editing flags dropped, so a parent's
report renders through the same `ReportPrint` layout as a teacher's.

Scope is shared: staff and parents both read published reports through
`school_published_reports`, which calls the Phase 0 `school_visible_student`, so
a teacher and a parent can never see a student the other may not. IT is refused
outright. `report.publish` routes straight to its own procedure from the records
server rather than through `school_write_records`, which keeps the write
dispatcher from growing another layer.

Reports are currently one evolving version per student with no publish gate.
Rather than version the live remarks by term, publish writes a frozen snapshot,
the same approach already used for payment receipts:

- `school_report_publications(school_id, student_id, term, published_at, actor_id, snapshot jsonb)`.
- Teachers keep editing live remarks as they do now.
- School Admin publishes a term, freezing the current remarks and attendance.
- Parents read the latest published snapshot only, never the live draft.
- Parent Report tab with print and PDF download.

The existing whole-class bulk print in `ClassPrintWorkspace` keeps working
against live data for staff use at the meeting itself.

School Admin and the class teacher may both publish a term. Subject teachers
write their own remarks but cannot publish.

## Phase 3 — Term results — done

Migration `202612200011_term_results.sql`.

Results are keyed on `(student, term, subject)`, so a subject cannot be entered
twice for a term. Status lives on the row rather than the term, which gives a
third state the spec did not name: **Part published**, when a subject is added to
an already published term. The parent sees the published subjects and not the new
draft. A correction to an already published subject stays published and reaches
the parent straight away, matching how re-publishing works for reports.

The retirement went wider than this plan expected. Exam logic reached into
`lib/school-hosted.ts`, `scripts/check-portals.mjs` and
`scripts/check-school-server.cjs`, not just the files listed below. `applyPortal`
now **raises** on any exam or mark write instead of silently ignoring it, which
is the Phase 4 server-side requirement brought forward because removing the
domain functions forced it. The mobile app still carries the old exam payloads,
so `check-school-server.cjs` asserts the server refuses them: an old mobile build
cannot write exams after this release.

The `Exam` and `ExamMark` types and the `academic.exams` / `academic.marks`
arrays are kept, because `school_read_workspace` still returns those rows and the
role filtering over them is still tested. Only the write paths are gone.

The spec replaces the exam and result card system with simpler term results that
School Admin enters directly in Student details.

- `school_term_results(school_id, student_id, term, subject, marks_earned,
  total_marks, feedback, status, version, updated_at)` with status Draft or
  Published.
- Admin entry form inside Student details takes term, subject, marks earned,
  total marks and optional feedback. Marks are validated against the total.
- Drafts stay private. Publishing makes the term visible to linked parents.
- Parent Results tab shows published terms with subject marks, totals and
  feedback, with print and PDF download. Drafts are hidden.
- Teacher accounts get no exam or result workflow, which Phase 4 enforces on the
  server as well as in navigation.

**Retiring the exam system.** The UI and domain logic go: `components/ResultCards.tsx`,
`components/ExamWorkspace.tsx`, `lib/result-cards.ts`, `lib/result-card-pdf.ts`,
`lib/exam-import.ts` and the exam branches of `lib/academic.ts`. The checks
`scripts/check-exams.mjs` and `scripts/check-result-cards.mjs` are replaced by a
term results check.

**History.** Existing `school_exams` and `school_exam_marks` rows are real
academic history and are not dropped. The tables are retained read-only, writes
stop, and whether to backfill published exam marks into term results is decided
after reviewing what production actually holds. Do not delete the tables in the
same release that stops writing to them.

## Phase 4 — Roles — done

No migration.

IT now has exactly the four spec tabs, so it has no dashboard at all; `landingSection()`
in `OnDemandWorkspace` gives each role its own first page and `SchoolApp.activate()`
uses it instead of always routing to `role/dashboard`. The server-side half — making
`applyPortal` refuse exam and mark writes — landed in Phase 3, because removing the
domain functions forced it there.

- Web IT trimmed to Teacher, Student, Attendance and Approval Center. This
  removes the IT Dashboard, so `SchoolApp.activate()` needs a per-role landing
  section instead of always routing to `role/dashboard`.
- Teacher navigation reduced to the spec tabs plus Student reports.
- Removing navigation does not remove server capability. `applyPortal` still
  accepts exam and mark writes from teachers, so those writes are rejected
  server-side as well, otherwise the role boundary is cosmetic.
- Parent portal loses the Books tab, which the spec puts out of scope.

## Phase 5 — Custom notifications — done

Migration `202612200012_notice_targets.sql`.

Targets live in their own table behind the records API while the notice text
itself stays in the workspace snapshot, which is what the admin notice board
writes. That split means a legacy whole-workspace save can never disturb an
audience, and the targeting rule lives in exactly one place
(`school_notice_targeted`) rather than being written twice.

The Notice board page therefore moved out of the legacy screens and into the
records API for both Management and Teacher. Keeping it on the snapshot would
have left `visibleNotices` resolving only broadcasts, so a notice addressed to
one teacher would never have reached them.

`all_students` resolves to parents, because students have no logins and their
families are how they hear. The feed returns, per notice, which of a parent's
children it concerns, so the portal shows a notice about one child against that
child and a broadcast against the family.

- `school_notice_targets(school_id, notice_id, kind, ref_id)` with kind in
  all_families, all_students, all_staff, whole_school, class, student, teacher.
- The existing `audience` column maps to a broadcast target so published
  notices keep working through the migration.
- Admin audience builder with searchable pickers for class, student and teacher.
- `visibleNotices` and the `notifications` query resolve targets per role, per
  parent link and per teacher assignment, on the server.
- A notice targeted at one child appears on that child's record in the parent
  portal rather than in the family-wide list.

## Phase 6 — Push notifications — done

Migration `202612200013_push_devices.sql`.

The three triggers sit on the tables, not in the write paths, because
attendance, notices and leave decisions are each written by both the records
API and the legacy whole-workspace save. Putting them in `school_write_records`
would have missed every legacy write.

The outbox stores who a message is for, never the tokens. Tokens are resolved
when the message is actually sent, so a parent linked to a child after the event
still hears about it and one who was unlinked does not — covered by a test.
While a message is still waiting, a repeat of the same event coalesces into it,
so re-saving a register does not notify a parent twice. A message is retried
five times and then settled with its error, so the outbox cannot grow without
bound.

Attendance uses a statement trigger over a transition table, so one register
produces one message rather than one per mark. A transition table may only serve
one event, so insert and update have a trigger each over the same function.

Expo needs no paid service. `EXPO_ACCESS_TOKEN` is optional and only needed for
projects that enforce one.

- `expo-notifications` in the mobile app, with permission request and token
  registration on sign-in.
- `school_push_devices(school_id, user_id, token, platform, updated_at)`.
- `app/api/school/push-device/route.ts` registers and removes tokens using
  bearer authentication, matching the existing mobile session pattern.
- `lib/push-send.ts` batches at most 100 tokens per request, throttles below
  600 per second, and deletes tokens returning `DeviceNotRegistered`.
- Triggers: a saved register pushes to the parents of students marked Absent or
  Late; a published notice pushes to whoever that notice targets; an approval
  decision pushes to the teacher who requested it.

**Reliability.** Sends go to an outbox table rather than going out inline, so an
attendance save never blocks on delivery and never fails because the push
service is down.

The outbox was first drained only by the nightly cron, which meant a 9am absence
reached a parent at midnight. Migration 014 corrected that: every write drains
the outbox from `after()`, once the response has gone out, and the schedule was
cut back to a retry at 2pm Asia/Karachi for messages that failed. Two further
faults came out of the same review. A claim held a row only for the length of
the claiming query, so concurrent drains would have sent duplicates; claims now
take a lease that grows with the attempt count. And a failure was recorded with
`school_push_settle`, which retires a message, so no retry had ever been
possible; failures now use `school_push_fail`, and a message is abandoned once
it is twelve hours old.

Testing the live site end to end then found two more, neither of which any unit
test could have caught, because both depended on how the real data is shaped.
Migration 015 fixes them.

The attendance trigger saw only the new rows on an update, so it could not tell
a changed mark from an unchanged one. The snapshot path rewrites whole relations
on every save, which makes every mark an update, so filing a leave request
queued one notification per register in the school: ten at once, on a workspace
with ten registers. It now compares against the old rows. The audience was the
whole register too, so correcting one child's mark reached the parents of every
absent child in it; it is now the one student.

Leave decisions had never reached anybody. The trigger matched an account's
`person_id` against the request's `person` column, which holds a display name,
not an id. The check suite passed because its fixture used 'ct' for both the
teacher's id and name. Leave is filed by a parent for a child rather than by a
teacher, so the decision now answers whoever filed it, resolved from
`requester_role` and `requester_id`.

Both Absent and Late push to parents, since both are actionable for a parent.

A third fault survived both of those, and a second pass over the live site found
it: saving the same register twice notified every absent child's family twice.
`attendance.save` deleted every mark for the class and inserted them again, so
the second save read as a fresh set of absences and the trigger had nothing to
compare against. Migration 015 had closed this door for updates; this was the
same fault reached through the other one. Migration 016 upserts the marks
instead, so a re-save is an update the trigger can compare. A teacher who saves,
spots one wrong mark and saves again now notifies only the family of the child
whose mark actually changed.

## Phase 7 — Tests — done

Web application only, per the agreed scope.

The end-to-end suite runs against the real Next routes on the PGlite adapter:
17 of 17 pass. Four things had to change in the harness itself, and each was a
gap rather than a preference.

`local-supabase.cjs` only declared a handful of procedures, so every RPC added
since it was written — fee collection, student fees, photos, scan lookup, and
everything from Phases 1 to 6 — returned 404 and surfaced as a 503. All of them
are registered now.

The exam test was asserting that retired mutations still succeed. It now asserts
they are refused, which is the behaviour Phase 3 introduced.

One pre-existing test sent an incomplete student payload as IT and expected 403.
The request validator runs before the role check, so Phase 1's required monthly
fee turned that into a 400. The test now sends a full payload, so it is the role
and not the shape that is refused.

A parent has no list-children query; the portal reads them from the role-filtered
snapshot, and the suite now does the same.

The fixtures live in the adapter's in-memory database, so the suite must be run
against a freshly started adapter. A second run against the same adapter fails
on counts, which is the harness working as intended, not a regression.

The two defects listed below were checked. The stale `student_ids` column is
already kept in step by `school_set_parent_children`, which migration 005 made
its only writer, so nothing was needed there. The linked-children picker has
been given a search, and children already linked stay visible whatever the
search says, so a search can never silently unlink one on save.

- `scripts/check-fees.mjs` on PGlite: partial payment, overpayment rejection,
  reversal, due dates and Overdue, generation idempotency on retry, and the
  mid-month admission case.
- `scripts/check-on-demand.mjs` extended with parent scope, including a request
  for an unlinked child.
- `scripts/check-notices.mjs`: target resolution for every classification.
- `scripts/check-term-results.mjs`: marks validated against totals, drafts hidden
  from parents, published terms visible to linked parents only.
- `mobile/qa/api-e2e.cjs`, which exercises the web API over HTTP: parent sign-in,
  a linking change taking effect, partial payment and reversal, and a parent
  report before and after publication.
- All new checks added to `.github/workflows/ci.yml`.

## Defects to fix along the way

- `school_accounts.student_ids` is written when an account is created but never
  updated by the accounts `PATCH`, so it drifts from `parent_children`.
  `authenticate()` reads `parent_children`, so behaviour is correct and the
  column is merely stale and misleading. Fix with the linking work.
- The linked-children picker in Account settings lists every active student with
  no search, which does not scale past a small school.
- The parent Results tab is rebuilt on term results in Phase 3, which removes
  the last parent-facing use of the exam and result card system.

## Release ordering

Migrations are strictly ordered and `202612200007_scan_payments_print.sql` must
be applied in production before anything here. Confirm that first, take a fresh
backup, then apply 008 onward in order with the application release, as
described in [the Supabase guide](../supabase/README.md).
