# Tauheed School

## Hosted demo

The Vercel deployment is at https://tauheed-school.vercel.app. Supabase Auth
handles sign-in and the server stores school records in Supabase Postgres.
The Management demo login is documented in the local, git-ignored
`.env.demo-login` file.

Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (a
publishable key), and `SUPABASE_SERVICE_ROLE_KEY` (a server-only secret)
in Vercel. Apply the SQL migration in `supabase/migrations`. Assign users
their roles in `school_accounts`. Set `SCHOOL_SEED_DEMO=true` only for
fictional demo data before the first database initialization.

The hosted demo uses a revision-checked JSON record in Postgres. Review
authorization, auditing, backups and data retention before using real
student records. The local browser-storage demo remains available during
development without Supabase configuration.

A standalone Next.js frontend preview of the Tauheed School module. It runs without the portal, Supabase, or any other backend. The preview has management, teacher, and student views with sample records. Adding records and changing supported statuses saves to this browser's local storage.

## Run locally

```sh
npm install
npm run dev
```

Open the local URL printed by Next.js (normally `http://localhost:3000`). Choose **Teacher**, **Student**, or **Management** on the login screen and use the shared demo password **`demo1234`**.

The selected role is remembered for the current browser tab using sessionStorage; the password is not stored. **Sign out** returns to the login screen. **Switch role** also returns to login with the requested role selected. Workspace links cannot switch the signed-in role directly. Existing school data remains saved independently in localStorage. This is a frontend demo login, not server-side authentication.

## Notes

- All names and school data in the preview are illustrative demo content.
- Browser local storage is the only persistence; clearing site data resets the demo to its sample content.
- No real student, staff, tenant, or school records are read or written.

## Management workflows

Management uses linked records and actual totals rather than the original static summary figures. The starter dataset contains two campuses, three teachers, three classes and six students.

- Add a campus and teacher, create a class, then admit students with a unique class roll number and guardian contact. Assign subjects and reading lists to the class.
- Filter by campus to scope staff, admissions, class lists, attendance, fees, requests and expenses. The calendar, notice board and library are shared school resources.
- Attendance saves each active student's mark for one class and date. Saving again replaces that register, with no duplicates. The dashboard counts late students as present and clearly shows how many students have been marked.
- Issue a monthly fee voucher for each active student in a class. Reissuing creates only missing vouchers. Record partial or full payments with a date and reference; the voucher shows payment history and the remaining balance. Overpayments are rejected. Use Print voucher for browser print / Save as PDF.
- Record dated, categorised expenses with notes. Collections and expenses are shown separately; the demo does not calculate full accounting profit.
- Decide pending requests once. Declining requires a review note; the decision and date remain visible.
- Issue library copies to named students, then return individual loans. Available stock changes with each issue/return, with duplicate loans and unavailable copies blocked.
- Create calendar events and draft notices, then publish notices explicitly.
- Search, status filters, CSV downloads, full record details and JSON backups are available. Browser back/forward and refresh retain the current management page and campus.

Shared school data is saved under `school-pk-management-v1`. Management, Teacher and Student use this same dataset. The earlier generic preview rows remain under their original storage key, and a copy is included in the management backup as `legacySnapshot`; it is also separately downloadable from Workspace guide. Existing admissions, payments, registers and other management records are preserved when academic demo records are added for the first time. Older named leave requests are linked to a person only when that name is unambiguous.

## Teacher and Student workflows

- Use **Switch role** to sign in to a different role with `demo1234`. Teacher and Student also have a **Preview person** selector to demonstrate different existing school records. The page and person are retained in the URL for reload and browser history within the signed-in role. This is a frontend preview, not server-side access control.
- A teacher sees classes assigned through class-teacher or subject assignments, their students and registers, their own homework/exams, and their own requests/profile. Registers update Management and the corresponding students' attendance records.
- Teachers set homework with instructions, a due date and maximum marks. Students in that class submit or update a text response until it is reviewed. Teachers grade their own submissions with feedback; reviewed work appears in the student's homework and academic record. Late submissions are accepted and labelled. This demo uses text submissions, with no file-upload backend.
- Teachers schedule exams and enter marks for active students in the assigned class. Draft scores remain hidden from students. All active students must have marks before publication; published results are locked. Each student sees only their own released score and feedback. Future exams cannot be marked or published early.
- Teacher leave and book requests, and student leave requests, go to the Management approval center. The applicant sees the saved decision and note. Applicants cannot approve their own requests. A book-request approval does not issue a physical copy; Management handles library loans separately.
- Students see only their own fee vouchers, payment history, attendance, academic records and library loans. Fee vouchers can be printed; students cannot record payments, issue library books, edit marks or change registers. Management-recorded payments and loans are reflected in the Student view.
- Timetables use actual weekly lesson records for the student's class. Calendar events are shared school-wide. Notice boards show only published, current announcements for the role's audience; staff-only and draft notices are not displayed to students.
- Teacher contact edits update that teacher's record. Student identity/class/guardian changes are handled by Management. Profile screens always use the selected person's record.
- Existing management records are never reset by role switching or academic upgrades. Cross-tab storage updates refresh the shared records on the same browser origin.

## Checks

```sh
npm run check
npm run build
```

The workflow checks cover Management operations plus Teacher/Student class scope, homework submission and review, score bounds, zero marks, draft/result publication, request ownership, shared Management decisions/payments, notice audiences, own-profile updates, migration and persistence. The demo has no real payment processing or server-side authorization.
## Expanded client demo

The browser data upgrades once to Class 1 through Class 10, with 30–40 students per class (346 total in a fresh demo). Existing admissions, payments, registers, decisions and IDs are preserved. Class detail pages include a searchable student register, assigned subject teachers, reading lists and a weekly timetable. Subjects and books are managed inside each class instead of a separate management menu item.

Branches have detail pages for their contact information, principal, opening date, capacity, classes and staff. Adding or editing a branch stores those details in browser storage. The shared library includes 100+ realistic titles and authors, with original editorial demo covers, search and pagination. Covers are generated locally and do not depend on an external image service.

`npm run check` also verifies the expanded data counts, roll uniqueness, subject/campus assignments, timetable conflicts, branch editing and repeat-safe migration.
## Subject exams and Excel marks

Teachers can schedule one or all subjects assigned to a class. Each subject paper has its own date, total marks and passing threshold, and uses the assigned subject teacher. The scheduling teacher and that subject teacher can manage its marks. Upcoming papers remain read-only until their exam date. Completed papers open a dedicated register with roll number, student name, father name, marks and pass/below-pass indicators.

The **Excel template** button downloads an `.xlsx` roster. Fill the **Marks** column, then use **Import Excel**. Required columns are **Class**, **Subject**, **Roll number** and **Marks**; the template also includes student IDs and names. Imports validate the selected class/subject, unique known rolls and score limits before preview. Blank marks are skipped and zero is valid. Apply the preview, then **Save marks**. Scores remain private until all active students have saved marks and the teacher publishes the paper. Published results are locked. Excel parsing and generation run locally in the browser.

The demo upgrade adds father names for seeded students and example completed progress-assessment papers. Existing custom students without a father-name entry show **Not provided**. New admissions can include a father name.

The school history upgrade seeds five complete months (June–October) plus the current month to date: dated attendance registers, monthly fee vouchers with varied paid/partial/unpaid examples, class homework and submissions, published monthly subject assessments, and branch operating expenses. Attendance uses two school-day registers per week to keep browser storage practical. The migration adds only missing demo records and preserves existing entries.
## Student result cards

Management and teachers have a **Result cards** workspace with class, student and examination selectors. Management can also open a card from a student record. The Student **Result card** page shows only the selected student's own published results; old academic-record URLs redirect there. Each assessment card lists all assigned subjects, obtained/total/passing marks and subject pass/fail status. A complete card includes total marks, percentage and an overall result. Every listed subject must be passed for an overall pass. Missing or unreleased results remain pending and cannot expose draft scores.

**Download PDF** generates an A4 result card locally, with school/campus details, student and father names, roll, subject results, totals, issue date and signature lines. **Print** uses a separate print-only copy so workspace menus and controls are excluded. The one-time demo upgrade adds a complete published first-term assessment for each seeded class, including varied pass/fail examples, without changing existing exams or marks.
