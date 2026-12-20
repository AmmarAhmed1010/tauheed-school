# On-demand school records

Fees, Students, Attendance and Classes use `/api/school/records`. The website
and Tauri wrapper use the same hosted origin. Existing mobile clients and other
school tools retain the compatibility `/api/school/data` endpoint.

## Release order

1. Back up the database and apply migrations through
   `supabase/migrations/202612200004_on_demand_records.sql` in a test project.
2. Run `npm run check:records`, `npm run check`, `npm run check:master`,
   `npm run lint` and `npm run build`.
3. Apply the additive migration to the production Supabase project, then deploy
   the website/API. Deploy the primary API before a secondary relay site.
4. Verify each role and the four sections. No Tauri rebuild is needed.

Local development without Supabase credentials relays to the hosted API. The
hosted API must include the new records route and the migration before this
feature can work against live data. There is no silent fallback to downloading
the full workspace.

## Query contract

`GET /api/school/records?kind=students&q=a&limit=20&offset=0` accepts searches
starting at **one character**. Search text is literal, trimmed, and limited to
120 characters. Results have stable ordering, a maximum page size of 20, and
`hasMore`. Empty text needs an explicit class/campus/period/status filter as
appropriate; otherwise no directory records are returned.

- `bootstrap`: campus metadata and aggregated counts, without student, class,
  fee, payment, or attendance arrays.
- `fee-summary`: aggregate totals, restricted to School Admin.
- `students`, `classes`, `fees`, `teachers`: bounded search results. Student
  search results omit contact details and notes. Fees and teacher selection
  require School Admin; teacher class/student queries use assigned classes.
- `student`, `fee`, `class`: one selected record. Payments load with one voucher.
- `class-students`: one selected class, paginated. `class-subjects` and
  `class-timetable` load only when their tabs open.
- `attendance`: active roster and one class/date register, only after the user
  chooses the class/date and opens it. A complete class roster is intentional.

Browser searches debounce for 250 ms, abort stale requests and clear the result
view when the last character/filter is cleared. Filters remain when closing a
record or returning to a directory. The four sections do not poll a full
workspace. Other legacy sections load their complete compatibility view only
when explicitly opened. Parent views keep their existing child-scoped API.

## Commands and concurrency

`POST /api/school/records` accepts `{ action, revision, input }`, with a strict
per-action field allowlist. Supported commands are `student.create`,
`student.update`, `class.create`, `class.update`, `subject.save`, `fees.issue`,
`fee.pay` and `attendance.save`. A partial search response is never submitted as
a workspace snapshot.

Commands lock the workspace revision, validate permissions and domain rules,
update only affected rows, increment the revision and write an audit event in
one transaction. A stale revision produces HTTP 409 and retains the draft for
review/reload. Payment request UUIDs make an identical retry idempotent; fee
issuance creates only missing class/month vouchers. Existing records, payment
history, other registers and unknown/extra fields remain intact.

Functions and tables remain restricted to the server's service role. No service
key enters a browser or desktop bundle. Account role/workspace/person IDs come
from verified authentication, never from query parameters or command input.

Attendance search filters the opened roster locally and keeps hidden marks.
Historical marks for students no longer on the active roster are preserved.
Changing section, class/date or campus requires discarding unsaved marks;
closing/reloading the window uses the browser's unsaved-work prompt.

## Isolated UI preview

For UI review before a backend deployment, start `npm run dev`, then run
`npm run preview:records` in another terminal. Open `http://127.0.0.1:3101`.
This explicit preview uses fictional records in an in-memory PostgreSQL-compatible
database and never reads or writes the remote school. It covers the four new
sections; other tools require the configured service. Set `RECORDS_PREVIEW_ROLE`
to `IT` or `Teacher` to review another role. The database is discarded when the
process stops. This preview proxy is a development script, not a production
authentication mechanism or an automatic fallback.

`/__preview/metrics` reports directory/detail query and command counts and the
number of attempts to load the full workspace, for checking lazy loading.
