# Desktop manual QA

## Scope

I used the in-app browser to inspect the local desktop preview at [127.0.0.1:3000](http://127.0.0.1:3000/?desktop-preview=1). I used a separate local workspace at `localhost:3102` with an in-memory database and synthetic accounts for save, approval, and export checks. No school records in the live preview were changed.

The preview was checked at its default size and at 900 × 640. The installed Tauri WebView, physical printing, QR scanning, mobile apps, production writes, network outages, and measured startup performance remain outside this browser pass. The desktop configuration points at the hosted school site, so local changes need a deployment before they appear in the installed app.

## Findings

| Priority | Finding | Result |
| --- | --- | --- |
| P2 | Approval count stays stale on the dashboard | Reproduced after a confirmed save. The count clears when Refresh overview is used. |
| P2 | Editing a class after editing a subject reports a conflict | Reproduced twice in the same class without another user editing it. Reloading the record and re-entering the change works. |
| P2 | Parent browser Back does not restore the previous section | The URL changed to `#login` while the parent Fees screen remained visible. Parent section changes did not update the URL. |
| P3 | Class browsing initially says there are no matches | A class exists and appears after typing a search, but the unfiltered screen says “No matching records.” |
| P3 | Closing an unsaved admission loses the draft | Escape and the close button dismissed the form without a warning. Reopening showed empty fields. |
| P3 | Empty attendance registers say all students are marked | An empty class showed “All students marked” with zero students and a disabled save button. |
| P3 | Singular counts use plural wording | Examples include “1 students,” “1 fee vouchers,” and “1 categories.” |

### Reproduction details

**Approval count**

1. Submit a leave request in the isolated parent portal and sign in as an admin.
2. Open the request from the dashboard, approve it, and wait for the save to finish.
3. Close the detail and return home.
4. The dashboard still shows one pending request. Refresh overview removes it. The expected count is zero immediately after the confirmed save.

**Class conflict**

1. Open a class and save an assigned subject or edit its reading list.
2. In the same class dialog, open Overview and choose Edit class.
3. Change the class name and save.
4. The form reports “School records changed. Refresh this record before saving again.” Reload latest record asks to discard the draft. After re-entering the name, saving succeeds. The class editor should use the latest revision after the subject save.

**Parent history**

1. Sign in as a parent and open Leave, then Fees using Sections.
2. Use browser Back.
3. The address changes to `#login` while Fees remains visible. The previous parent section should be restored and the URL should reflect the current view.

**Class browsing and drafts**

1. Open Classes with existing records. The page says “No matching records” until a name is entered. Searching finds the class.
2. Open Admit student, enter a name, and press Escape or the close button. Reopen it to see the draft has been cleared without a warning.

## Coverage

| Area | Manual result |
| --- | --- |
| Sign-in and sign-out | Empty sign-in disabled, incorrect password rejected, password visibility toggled, and synthetic admin, teacher, parent, and IT accounts signed in successfully. |
| Dashboard | Verified signed-in names, role-specific sections, notification links, published whole-school notices for admin and teacher, and overview refresh. Approval alert stayed stale as described above. |
| Navigation | Opened all 13 admin sections and all parent sections. Admin browser Back, Forward, and reload restored the selected section. Parent history issue is listed above. Menus and dialogs remained usable at the sampled smaller desktop size. |
| Students and ID cards | Created and edited a synthetic student. Required-field and duplicate-roll validation worked. The ID card displayed the school, name, class, roll, student ID, and QR image after admission and edit. The card was visible by scrolling the record dialog. The print action was triggered, but the browser stopped responding to page inspection while print was open, so the actual print preview and QR decoding remain unverified. |
| Classes | Created and renamed a class, checked its student roster and report, assigned and edited a subject, and inspected the timetable empty state. The conflict after a subject edit is listed above. |
| Attendance | Opened a populated register, marked a student present, filtered and cleared the search, saved, reloaded, and verified the mark remained. Also checked an empty class. |
| Fees | Issued a synthetic voucher, verified the balance and totals, and repeated issuance to confirm the existing voucher was kept. The payment control was visible; no payment was recorded or transferred. |
| Calendar and teachers | Added a synthetic calendar event and checked its detail and month navigation. Added a teacher record and opened its detail. |
| Notices and approvals | Saved a draft, published it, and verified a whole-school notice on the dashboard. A parent request reached admin approval and the parent saw its approved status after signing in again. The dashboard pending count required a refresh. |
| Library and expenses | Added a book, issued and returned a synthetic copy, and checked availability. Recorded a synthetic expense and checked the category total. The filtered expense CSV downloaded and contained the test row. |
| Results and reports | Opened a published result card, switched students, and downloaded a PDF. The browser reported the download; its printed appearance was not checked. The student report reflected the saved attendance rate. Exam and report controls were inspected without publishing marks. |
| Teacher and parent | Teacher class search was limited to the assigned class in the UI, and an unassigned class was unavailable in the attendance picker. Inspected homework review without assigning marks. Parent child switching changed fee balances correctly. |
| Account settings | Updated the synthetic admin name and verified it persisted after reload. The teacher test account displayed its account name in the header and a different linked teacher-record name in My profile. The fixture intentionally has different values, so this is a data consistency check for real accounts. No real account or password was changed. |

## Test setup note

The local Supabase adapter initially returned database dates as timestamps, which hid same-day dashboard notices. I corrected date serialization in a temporary adapter copy and retested. Published notices then appeared for admin and teacher. The application source was unchanged during QA.

The QA servers were stopped. Cleanup of the temporary staging directory and the two generated test downloads was blocked by policy. The downloads are `school-expenses-2026-12-21.csv` and `Grade-6A-2-result-card.pdf`.

## Follow-up

Prioritize refreshing the dashboard after approvals, refreshing the class detail revision after subject changes, and adding parent section history. Then address the empty states, draft dismissal, and count wording. Verify the hosted deployment and run native WebView, print, QR scan, offline recovery, and startup timing checks before release.
