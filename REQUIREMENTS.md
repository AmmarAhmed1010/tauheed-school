# Tauheed School Requirements

## Purpose and scope

Build a school portal with four roles and the tabs listed below. Each role may access only the records and actions specified for that role. This document defines the target scope for the web and mobile experiences.

School Admin manages the school. Teachers work with their assigned classes. Parents select a linked child to see that child's information. IT maintains attendance and reviews leave requests, with access to teacher and student directories.

Students have school records and no separate login. Account settings and sign-out remain available as account controls. Dashboard, Library, Expenses, Branches, and separate Exams or Result Cards tabs are outside this scope.

## School Admin

The eight main tabs are Fees, Calendar, Teacher, Student, Classes, Attendance, Approval Center, and Notification.

### 1. Fees

Show a summary of issued amounts, collections, and outstanding balances for the selected month. List vouchers with student, class, month, due date, amount, paid amount, balance, and status. Search by student or voucher number and filter by month, class, or status.

#### Student fee setup

- Ask for one monthly fee amount in PKR when an admin creates a student. Use the amount saved for that student.
- Allow the admin to change the amount for future vouchers. Keep existing vouchers and payments unchanged.
- Include any agreed discount in the saved monthly amount. Separate charge categories and automatic late penalties are outside the first release.

#### Automatic vouchers

- Generate one voucher per active student per calendar month on the 1st, using the school date in Asia/Karachi. The standard due date is the 10th.
- When a student joins after the 1st, generate the first voucher immediately for the full monthly fee. The first payment is due 10 calendar days after admission. Apply the standard schedule to later months.
- Make each voucher available in the linked parent's portal only. The parent can view and download it. If no parent is linked, keep the voucher in Admin Fees and show that the parent link needs attention.
- Run generation on the server even when nobody has the portal open. Retry missed runs safely and prevent duplicate vouchers for the same student and month.
- For existing students, let the admin review fee amounts and existing vouchers before enabling generation. Preserve existing payment history.

#### Voucher and barcode

- Show the school name, voucher number, student name, class, billing month, issue date, due date, amount, paid amount, balance, and status.
- Put a scannable Code 128 barcode on the voucher and PDF. Encode an opaque voucher identifier that resolves to the voucher in the school account.
- Provide Print and Download PDF actions. Keep the barcode large and clear enough for a standard barcode reader to scan.

#### Scan and record payment

1. Open Scan voucher in Fees. A USB or Bluetooth reader that types its value into the focused field can open the matching voucher. Also allow manual voucher number entry.
2. Show the student, voucher month, amount, prior payments, balance, and status. If the code is invalid or belongs to another school, show an error without revealing records.
3. Enter the amount received, payment date, method, and reference when applicable. Support full and partial payments. Confirm before saving.
4. Reject amounts above the outstanding balance and prevent duplicate submissions. Update the balance and status after saving.
5. Show payment history and offer a printable receipt. An admin can reverse an incorrect payment with a reason; keep the original entry and the reversal in the audit history.

Use Paid, Part Paid, and Unpaid as payment statuses. Show Overdue when a balance remains after the due date. Scanning opens the record and never records a payment by itself.

### 2. Calendar

- Show school events by date in a calendar and list view.
- Create or edit an event with title, date, time, location, and optional notes.
- Show event details to teachers. Keep past events available for reference.

### 3. Teacher

- List teachers with name, subject, contact information, and status. Search and filter by subject or status.
- Add or edit a teacher using name, campus, subject or specialism, phone, email, status, and optional notes. Start new records as Active.
- Show assigned classes and subjects in teacher details. Support Active, On leave, and Inactive statuses.
- Create or link a teacher login through Account settings. Keep account access changes restricted to School Admin.

### 4. Student

- List students with name, class, roll number, guardian, status, and monthly fee. Search by name or roll number and filter by class or status.
- The admission form asks for student name, class, roll number, Parent/Guardian name, Parent/Guardian number (a Pakistani mobile, which becomes the parent's login), admission date, and monthly fee. Father name, family email, and notes are optional.
- Require a valid class and a roll number unique within that class. Start new students as Active. Validate the fee in PKR before saving.
- Student details show class, guardian contacts, linked parents, attendance, fees, and published results. Admins can update records and status.
- Link one or more active students to a parent account in Account settings. Show an unlinked state until the account is linked.

#### Results inside Student details

- School Admin enters and publishes term results for a student using the term, subject, marks earned, total marks, and optional feedback.
- Validate marks against the total. Keep drafts private until the admin publishes them. Parents can view and download published results for their linked children.
- Keep results within Student details. Teacher accounts have no exam or result card workflow.

### 5. Classes

- List and create classes with class name, campus, and class teacher. Show the active student roster and assigned teaching team.
- In class details, use Overview, Students, Subjects, and Timetable sections.
- Assign each subject to a teacher. Maintain weekly lessons with subject, teacher, weekday, start and end times, and room.
- Validate that teachers and students belong to the selected class or campus as appropriate. Warn about overlapping lessons for the same class or teacher.

### 6. Attendance

- Select a class and date, then show active students with roll numbers.
- Mark each student Present, Late, Absent, or Excused. Show counts and allow Mark all present.
- Save one register per class and date. Opening a saved register shows its marks. Record who made changes and when.
- Teachers may save registers only for assigned classes. Admin and IT can review and update school registers.

### 7. Approval Center

- List teacher leave and parent-submitted student leave requests with requester, student or teacher, class when relevant, dates, reason, and status.
- Filter by Pending, Approved, or Declined. Open a request to review its details.
- Admin and IT can approve or decline pending requests. Require a reason when declining and store the reviewer and decision date.
- Show the decision and review note to the requester. Prevent a second decision on an already reviewed request.

### 8. Notification

- Create a notice with title, message, audience, and date. Audiences include all families, teachers, or a selected relevant group.
- Save as Draft or publish. Only published notices appear to the intended audience.
- Allow an admin to move a published notice back to Draft. Keep fee vouchers in the parent Fees tab.

## Teacher

Teachers see only their assigned classes and their own profile and requests.

### My Classes

Show class name, subjects, class teacher, student count, and the teacher's weekly timetable. Opening a class shows its overview, roster, assigned subjects, and lessons.

### My Students

Show students from assigned classes with name, roll number, class, and relevant guardian contact details. Allow search and class filtering. Student records are read-only for teachers.

### Attendance

Select an assigned class and date. Mark Present, Late, Absent, or Excused and save the register. Show saved marks and counts. Teachers cannot change other classes' registers.

### Homework

- Create an assignment for an assigned class and subject with title, instructions, due date, and maximum marks.
- Show assignments and the student roster. The teacher records marks and feedback for work received in class or through an available submission.
- Validate marks against the maximum. Parents see the assignment and recorded feedback for their child. No student login is required.

### Leave Requests

Submit a request with start date, end date, and reason. Show status and the review note. Validate the date range.

### Calendar

View school events, dates, times, locations, and notes.

### Notifications

Read published notices intended for teachers.

### My Profile

View the teacher's name, subject, and assigned campus. Update permitted contact details. School Admin manages role and assignment changes.

## Parent

Show linked children's names and classes first. Selecting a child changes every section to that child's records. Show a helpful message when no children are linked.

### Overview

Show the selected child's name, class, roll number, attendance summary, homework count, and outstanding fees.

### Attendance

Show dated attendance marks and a summary of Present, Late, Absent, and Excused days.

### Homework

Show subject, title, instructions, due date, marks, and teacher feedback when available. Parents can read the selected child's records.

### Timetable

Show weekly lessons with subject, teacher, day, start and end times, and room.

### Results

Show published term results for the selected child, including subject marks, totals, and feedback. Allow printing and PDF download. Hide drafts.

### Fees

Show monthly vouchers with due date, amount, paid amount, balance, status, and payment history. Allow viewing, downloading, and printing the voucher and available receipts.

### Leave

Submit a request for the selected child with start date, end date, and reason. Show previous requests, status, and review notes.

### Notifications

Show published notices intended for the family or selected child's group.

## IT

IT has four main tabs and no access to fee collection or account administration.

### Teacher

Search and view teacher records, assignments, contact information, and status. School Admin changes teacher records and account access.

### Student

Search and view student names, classes, roll numbers, guardian contacts, and status. School Admin handles admissions, fee setup, and result publication.

### Attendance

Select a class and date, view the register, and save or correct attendance. Keep the editor and change history.

### Approval Center

Review pending teacher and student leave requests. Approve or decline with the same decision rules as School Admin. Show prior decisions and notes.

## Accounts and access

- School Admin creates and revokes school accounts and links parents to one or more students. Teachers sign in through their linked teacher records.
- Enforce role permissions and parent links on the server for every read and write. Parents see only linked children, and teachers see only assigned classes.
- Preserve financial and attendance history. Record the actor and time for payments, reversals, approvals, and register changes.
- Use clear empty, loading, validation, and error states. A failed save must leave the form available for correction or retry.

## Acceptance checks

- Each role sees only its listed main tabs and permitted records.
- A new student with a saved fee receives one voucher, and the linked parent can view and print it.
- Monthly generation creates no duplicate vouchers on retry. A new student joining on the 4th receives a full fee voucher due on the 14th.
- Scanning or entering a voucher number opens the correct balance. A confirmed partial payment updates the balance and produces a receipt.
- A parent cannot access another family's records. A teacher cannot change an unassigned class.
- Admin can publish a student's term results and a linked parent can download them. Teacher navigation contains no Exams or Result Cards.
- Admin and IT can review leave requests, and the requester can see the decision.
