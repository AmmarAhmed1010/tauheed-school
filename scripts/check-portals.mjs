import assert from "node:assert/strict";
import * as M from "./fixtures/management.ts";
import * as A from "../lib/academic.ts";
const base = M.createManagementSeed({ original: "preserved" }),
  before = JSON.stringify(base),
  seed = A.ensureAcademic(base),
  teacher = { role: "Teacher", id: "t1" },
  otherTeacher = { role: "Teacher", id: "t2" },
  student = { role: "Student", id: "s1" },
  peer = { role: "Student", id: "s2" },
  foreignStudent = { role: "Student", id: "s3" };
assert.equal(
  JSON.stringify(base),
  before,
  "Academic migration must not modify the existing school records",
);
assert.deepEqual(seed.fees, base.fees);
assert.deepEqual(seed.registers, base.registers);
assert.deepEqual(seed.legacySnapshot, base.legacySnapshot);
assert.deepEqual(
  A.ensureAcademic(seed),
  seed,
  "Upgrading twice must not duplicate seed records",
);
assert.deepEqual(
  A.teacherClasses(seed, "t1").map((c) => c.id),
  ["c1"],
);
assert.throws(
  () =>
    A.saveTeacherRegister(seed, teacher, "c2", M.today(), {
      s3: "Present",
      s4: "Present",
    }),
  /not assigned/,
);
assert.throws(
  () =>
    A.saveTeacherRegister(seed, student, "c1", M.today(), {
      s1: "Present",
      s2: "Present",
    }),
  /teacher preview/,
);
let d = A.saveTeacherRegister(seed, teacher, "c1", M.today(), {
  s1: "Absent",
  s2: "Present",
});
assert.equal(
  A.studentAttendance(d, "s1").find((r) => r.date === M.today()).mark,
  "Absent",
);
assert.equal(
  M.summary(d, "b1").present,
  2,
  "Teacher registers must update Management totals",
);
d = A.createHomework(d, teacher, {
  classId: "c1",
  title: "Portal QA assignment",
  subject: "Mathematics",
  instructions: "Show the steps for each answer.",
  due: M.today(),
  maxMarks: 20,
});
const homework = d.academic.homework[0];
assert.throws(
  () =>
    A.createHomework(d, otherTeacher, {
      ...homework,
      title: "Foreign assignment",
    }),
  /not assigned/,
);
assert.throws(
  () =>
    A.createHomework(d, student, {
      ...homework,
      title: "Student cannot assign",
    }),
  /teacher preview/,
);
assert.throws(
  () => A.submitHomework(d, foreignStudent, homework.id, "Foreign response"),
  /not for this student/,
);
d = A.submitHomework(d, student, homework.id, "My answer with working");
let response = d.academic.submissions.find(
  (s) => s.homeworkId === homework.id && s.studentId === "s1",
);
d = A.submitHomework(d, student, homework.id, "Updated answer with working");
assert.equal(
  d.academic.submissions.filter(
    (s) => s.homeworkId === homework.id && s.studentId === "s1",
  ).length,
  1,
  "Resubmission updates the same response",
);
assert.throws(
  () => A.gradeHomework(d, otherTeacher, response.id, 18, "Foreign review"),
  /does not belong/,
);
assert.throws(
  () => A.gradeHomework(d, student, response.id, 18, "Self review"),
  /does not belong|teacher preview/,
);
assert.throws(
  () => A.gradeHomework(d, teacher, response.id, 21, "Over maximum"),
  /between 0 and 20/,
);
assert.throws(
  () => A.gradeHomework(d, teacher, response.id, 18, ""),
  /feedback/,
);
d = A.gradeHomework(d, teacher, response.id, 0, "Zero is a valid saved score.");
response = d.academic.submissions.find((s) => s.id === response.id);
assert.equal(response.score, 0);
assert.equal(response.feedback, "Zero is a valid saved score.");
assert.throws(
  () => A.submitHomework(d, student, homework.id, "Change after review"),
  /Reviewed homework/,
);
d = A.createExam(d, teacher, {
  classId: "c1",
  title: "Portal QA exam",
  subject: "Mathematics",
  date: M.today(),
  location: "Room 204",
  maxMarks: 50,
});
const exam = d.academic.exams[0];
d = A.recordExamMark(d, teacher, exam.id, "s1", 45, "Clear working");
assert.equal(
  A.studentExams(d, "s1").find((r) => r.exam.id === exam.id).mark,
  undefined,
  "Students must not see draft scores",
);
assert.throws(() => A.publishExam(d, teacher, exam.id), /every active student/);
assert.throws(
  () => A.recordExamMark(d, otherTeacher, exam.id, "s2", 35, ""),
  /does not belong/,
);
assert.throws(
  () => A.recordExamMark(d, teacher, exam.id, "s3", 35, ""),
  /exam class/,
);
d = A.recordExamMark(d, teacher, exam.id, "s2", 40, "");
d = A.publishExam(d, teacher, exam.id);
assert.equal(
  A.studentExams(d, "s1").find((r) => r.exam.id === exam.id).mark.score,
  45,
);
assert.equal(
  A.studentExams(d, "s2").find((r) => r.exam.id === exam.id).mark.score,
  40,
);
assert.ok(
  A.studentExams(d, "s1").every((r) => !r.mark || r.mark.studentId === "s1"),
  "Only the current student’s published scores are exposed",
);
assert.ok(!A.studentExams(d, "s3").some((r) => r.exam.id === exam.id));
assert.throws(
  () => A.recordExamMark(d, teacher, exam.id, "s1", 46, ""),
  /Published results/,
);
assert.throws(() => A.publishExam(d, teacher, exam.id), /already published/);
d = A.sendRequest(d, student, {
  kind: "Leave",
  from: M.today(),
  to: M.today(),
  reason: "Student leave for review",
});
const request = d.requests.at(-1);
assert.equal(request.status, "Pending");
assert.equal(request.requesterId, "s1");
assert.ok(A.ownRequests(d, student).some((r) => r.id === request.id));
assert.ok(!A.ownRequests(d, peer).some((r) => r.id === request.id));
d = A.ensureAcademic(
  M.decideRequest(d, request.id, "Approved", "Approved by Management"),
);
assert.equal(
  A.ownRequests(d, student).find((r) => r.id === request.id).decisionNote,
  "Approved by Management",
);
assert.throws(
  () =>
    A.sendRequest(d, student, {
      kind: "Book request",
      from: M.today(),
      to: M.today(),
      reason: "Not allowed",
    }),
  /only submit their own leave/,
);
d = A.sendRequest(d, teacher, {
  kind: "Book request",
  classId: "c1",
  bookId: "bk1",
  copies: 2,
  from: M.today(),
  to: M.today(),
  reason: "Class reading exercise",
});
const bookRequest = d.requests.at(-1);
assert.equal(bookRequest.requesterRole, "Teacher");
assert.ok(bookRequest.reason.includes("2 copies"));
assert.throws(
  () =>
    A.sendRequest(d, teacher, {
      kind: "Book request",
      classId: "c2",
      bookId: "bk1",
      copies: 2,
      from: M.today(),
      to: M.today(),
      reason: "Foreign class",
    }),
  /not assigned/,
);
const studentFee =
  A.studentFees(d, student).find((f) => M.balance(f) > 0) ||
  A.studentFees(d, peer)[0];
const feeOwner = { role: "Student", id: studentFee.studentId };
const feeBefore = M.balance(studentFee);
if (feeBefore > 0) {
  d = A.ensureAcademic(
    M.recordFeePayment(d, studentFee.id, 100, M.today(), "Management receipt"),
  );
  assert.equal(
    M.balance(A.studentFees(d, feeOwner).find((f) => f.id === studentFee.id)),
    feeBefore - 100,
  );
}
assert.ok(A.studentFees(d, student).every((f) => f.studentId === "s1"));
assert.throws(() => A.studentFees(d, teacher), /student preview/);
d = A.ensureAcademic(
  M.addNotice(d, {
    title: "Staff notice",
    content: "Only for teachers",
    audience: "All staff",
    date: M.today(),
    status: "Published",
  }),
);
d = A.ensureAcademic(
  M.addNotice(d, {
    title: "Draft notice",
    content: "Never public",
    audience: "Whole school",
    date: M.today(),
    status: "Draft",
  }),
);
assert.ok(
  A.visibleNotices(d, "Teacher").some((n) => n.title === "Staff notice"),
);
assert.ok(
  !A.visibleNotices(d, "Student").some((n) => n.title === "Staff notice"),
);
assert.ok(
  !A.visibleNotices(d, "Teacher").some((n) => n.title === "Draft notice"),
);
d = A.updateTeacherProfile(d, teacher, {
  phone: "03000000001",
  email: "teacher-updated@example.com",
});
assert.equal(d.teachers.find((t) => t.id === "t1").phone, "03000000001");
assert.equal(
  d.teachers.find((t) => t.id === "t2").email,
  seed.teachers.find((t) => t.id === "t2").email,
);
assert.throws(
  () => A.updateTeacherProfile(d, student, { phone: "0300", email: "" }),
  /teacher preview/,
);
assert.deepEqual(JSON.parse(JSON.stringify(d)), d);
assert.equal(JSON.stringify(base), before);
console.log(
  "Passed Teacher/Student flows: shared attendance, homework submission/review, class scope, draft/published results, score limits, leave and book requests, Management decisions/payments, notice audiences, own-profile updates, migration and persistence.",
);
