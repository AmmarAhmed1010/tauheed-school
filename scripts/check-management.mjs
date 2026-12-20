import assert from "node:assert/strict";
import * as M from "./fixtures/management.ts";
const seed = M.createManagementSeed({
  Students: [{ name: "Original preview row" }],
});
const before = JSON.stringify(seed);
assert.equal(M.summary(seed, "").students, 6);
assert.equal(M.summary(seed, "b1").students, 4);
assert.equal(M.summary(seed, "b2").students, 2);
assert.equal(M.summary(seed, "").present, 3);
assert.equal(M.summary(seed, "").marked, 4);
assert.equal(M.summary(seed, "").attendance, 75);
assert.equal(M.summary(seed, "").collected, 12000);
assert.equal(M.summary(seed, "").outstanding, 34000);
assert.equal(M.summary(seed, "").expenses, 50500);
let d = M.addBranch(seed, {
  name: "QA campus",
  address: "Demo address",
  active: true,
});
const branch = d.branches.at(-1);
d = M.addTeacher(d, {
  name: "QA teacher",
  branchId: branch.id,
  subject: "Computing",
  phone: "03000000000",
  email: "qa@example.com",
  status: "Active",
  note: "Teacher note retained",
});
const teacher = d.teachers[0];
d = M.addClass(d, {
  name: "Year 9 A",
  branchId: branch.id,
  teacherId: teacher.id,
});
const classroom = d.classes.at(-1);
d = M.addStudent(d, {
  name: "QA student",
  classId: classroom.id,
  roll: "001",
  guardian: "QA guardian",
  phone: "03000000001",
  status: "Active",
  note: "Student note retained",
});
const student = d.students[0];
assert.equal(M.summary(d, branch.id).students, 1);
assert.equal(M.summary(d, branch.id).teachers, 1);
assert.equal(student.note, "Student note retained");
assert.throws(
  () => M.addStudent(d, { ...student, name: "Duplicate roll" }),
  /roll number/,
);
assert.throws(
  () => M.addClass(d, { ...classroom, teacherId: "t1", name: "Cross campus" }),
  /campus/,
);
assert.throws(
  () =>
    M.addSubject(d, {
      name: "Computing",
      classId: classroom.id,
      teacherId: "t1",
      books: "",
    }),
  /campus/,
);
d = M.addSubject(d, {
  name: "Computing",
  classId: classroom.id,
  teacherId: teacher.id,
  books: "Demo textbook",
});
assert.equal(d.subjects.at(-1).books, "Demo textbook");
assert.throws(
  () => M.saveRegister(d, classroom.id, M.today(), {}),
  /Mark every student/,
);
assert.throws(
  () =>
    M.saveRegister(d, classroom.id, M.today(), {
      [student.id]: "Present",
      s1: "Absent",
    }),
  /outside this class/,
);
d = M.saveRegister(d, classroom.id, M.today(), { [student.id]: "Present" });
assert.equal(M.summary(d, branch.id).attendance, 100);
d = M.saveRegister(d, classroom.id, M.today(), { [student.id]: "Absent" });
assert.equal(M.summary(d, branch.id).attendance, 0);
assert.equal(
  d.registers.filter((r) => r.classId === classroom.id && r.date === M.today())
    .length,
  1,
);
d = M.issueFees(d, classroom.id, M.month(), 8500);
const fee = d.fees.at(-1);
assert.equal(M.summary(d, branch.id).outstanding, 8500);
assert.throws(
  () => M.issueFees(d, classroom.id, M.month(), 8500),
  /already exist/,
);
d = M.recordFeePayment(d, fee.id, 3000, M.today(), "QA-RECEIPT-1");
assert.equal(M.balance(d.fees.at(-1)), 5500);
d = M.recordFeePayment(d, fee.id, 5500, M.today(), "QA-RECEIPT-2");
assert.equal(M.balance(d.fees.at(-1)), 0);
assert.equal(d.fees.at(-1).payments.length, 2);
assert.throws(
  () => M.recordFeePayment(d, fee.id, 1, M.today(), "OVERPAY"),
  /exceeds/,
);
assert.throws(
  () => M.recordFeePayment(d, fee.id, -1, M.today(), "BAD"),
  /above zero/,
);
d = M.addExpense(d, {
  name: "QA expense",
  branchId: branch.id,
  category: "Supplies",
  amount: 1500,
  date: M.today(),
  note: "Expense note retained",
});
assert.equal(M.summary(d, branch.id).expenses, 1500);
assert.equal(d.expenses[0].note, "Expense note retained");
assert.throws(
  () => M.addExpense(d, { ...d.expenses[0], amount: Infinity }),
  /above zero/,
);
d = M.addBook(d, {
  title: "QA book",
  author: "QA author",
  isbn: "QA-ISBN",
  copies: 1,
});
const book = d.books.at(-1);
d = M.issueBook(d, book.id, student.id, M.today());
const loan = d.loans.at(-1);
assert.equal(M.availableCopies(d, book.id), 0);
assert.throws(() => M.issueBook(d, book.id, "s1", M.today()), /No copies/);
d = M.returnBook(d, loan.id);
assert.equal(M.availableCopies(d, book.id), 1);
assert.throws(() => M.returnBook(d, loan.id), /already returned/);
d = M.addRequest(d, {
  name: "QA leave",
  person: student.name,
  branchId: branch.id,
  from: M.today(),
  to: M.today(),
  reason: "QA request details",
});
const request = d.requests.at(-1);
assert.throws(() => M.decideRequest(d, request.id, "Declined", ""), /reason/);
d = M.decideRequest(d, request.id, "Approved", "Reviewed by management");
assert.equal(d.requests.at(-1).decisionNote, "Reviewed by management");
assert.throws(
  () => M.decideRequest(d, request.id, "Declined", "Second decision"),
  /already been reviewed/,
);
d = M.addNotice(d, {
  title: "QA notice",
  content: "Full notice body retained",
  audience: "All families",
  date: M.today(),
  status: "Draft",
});
const notice = d.notices[0];
d = M.setNoticeStatus(d, notice.id, "Published");
assert.equal(d.notices[0].status, "Published");
assert.equal(d.notices[0].content, "Full notice body retained");
d = M.addEvent(d, {
  title: "QA event",
  date: M.today(),
  time: "10:30",
  location: "QA room",
  note: "Event note retained",
});
assert.equal(d.events.at(-1).note, "Event note retained");
d = M.setPersonStatus(d, "students", student.id, "Inactive");
assert.equal(M.summary(d, branch.id).students, 0);
d = M.setPersonStatus(d, "students", student.id, "Active");
assert.equal(M.summary(d, branch.id).students, 1);
assert.deepEqual(JSON.parse(JSON.stringify(d)), d);
assert.equal(
  JSON.stringify(seed),
  before,
  "Operations must not mutate source records",
);
assert.deepEqual(
  d.legacySnapshot,
  seed.legacySnapshot,
  "Original preview archive is preserved",
);
console.log(
  "Passed management flows: campus → teacher → class → admission → subject → attendance → monthly fees → partial/full payments; expenses, approvals, library issue/return, notices, events, campus totals, duplicate guards, persistence and original data preservation.",
);
