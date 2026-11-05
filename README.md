# school-demo

A standalone Next.js frontend preview of the School PK module. It runs without the portal, Supabase, or any other backend. The preview has management, teacher, and student views with sample records. Adding records and changing supported statuses saves to this browser's local storage.

## Run locally

```sh
npm install
npm run dev
```

Open the local URL printed by Next.js (normally `http://localhost:3000`). Use **Preview as** in the top bar to switch between Management, Teacher, and Student navigation.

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

Management data is saved under `school-pk-management-v1`. The earlier generic preview rows remain under their original storage key, and a copy is included in the management backup as `legacySnapshot`; it is also separately downloadable from Workspace guide. Those older rows were not converted into invented individual payment/admission records. Teacher and Student retain their earlier, separate preview screens; this update verifies the Management experience, not a connected multi-role backend.

## Checks

```sh
npm run check
npm run build
```

The workflow checks cover campus and class relationships, admissions and roll uniqueness, attendance persistence and updates, fee generation and partial/full collection, duplicate/overpayment prevention, expense totals, library issue/return, request decisions, notice publication, events, campus summaries, immutable updates and preserved original preview data.
