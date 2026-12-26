// Test-only TypeScript loader for the server's pure school rules.
const Module = require("node:module");
const fs = require("node:fs");
const ts = require("typescript");
const assert = require("node:assert/strict");
const originalLoad = Module._load;
Module._load = function (name, ...args) {
  if (name === "server-only") return {};
  return originalLoad.call(this, name, ...args);
};
require.extensions[".ts"] = (module, filename) => {
  const source = fs.readFileSync(filename, "utf8");
  const output = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  module._compile(output, filename);
};
const M = require("./fixtures/management.ts");
const A = require("../lib/academic.ts");
const S = require("../lib/school-hosted.ts");
const management = { role: "Management", person_id: null };
const teacher = { role: "Teacher", person_id: "t1" };
const parent = { role: "Parent", person_id: null, student_ids: ["s1", "s2"] };
const it = { role: "IT", person_id: null };
let state = A.ensureAcademic(M.createManagementSeed());
function save(account, proposed) {
  state = S.applySchool(state, account, proposed);
  return S.viewSchool(state, account);
}
function manage(change) {
  const proposed = change(S.viewSchool(state, management));
  assert.deepEqual(save(management, proposed), proposed);
}
manage(d => M.addTeacher(d, {
  name: "Integration teacher", branchId: "b1", subject: "Science", phone: "",
  email: "integration@example.test", status: "Active", note: "",
}));
manage(d => M.addClass(d, { name: "Integration class", branchId: "b1", teacherId: "t1" }));
manage(d => M.addStudent(d, { name: "Integration student", classId: d.classes.at(-1).id,
  roll: "999", guardian: "Guardian", phone: "03000000000", status: "Active", note: "" }));
manage(d => M.saveRegister(d, "c1", M.today(), { s1: "Absent", s2: "Present" }));
manage(d => M.issueFees(d, d.classes.at(-1).id, M.month(), 100));
const fee = state.fees.at(-1);
manage(d => M.recordFeePayment(d, fee.id, 50, M.today(), "Integration receipt"));
manage(d => M.addExpense(d, { name: "Integration expense", branchId: "b1", category: "Supplies",
  amount: 25, date: M.today(), note: "" }));
manage(d => M.addBook(d, { title: "Integration book", author: "Author", isbn: "TEST", copies: 1 }));
const book = state.books.at(-1);
manage(d => M.issueBook(d, book.id, "s1", M.today()));
const loan = state.loans.at(-1);
manage(d => M.returnBook(d, loan.id));
manage(d => M.addEvent(d, { title: "Integration event", date: M.today(), time: "10:00", location: "Hall", note: "" }));
manage(d => M.addNotice(d, { title: "Integration notice", content: "Draft", audience: "All staff", date: M.today(), status: "Draft" }));
manage(d => M.addRequest(d, { name: "Integration request", person: "Teacher", branchId: "b1",
  from: M.today(), to: M.today(), reason: "Test" }));
const request = state.requests.at(-1);
manage(d => M.decideRequest(d, request.id, "Approved", "Reviewed"));
const teacherActor = { role: "Teacher", id: "t1" };
let view = S.viewSchool(state, teacher);
save(teacher, A.saveTeacherRegister(view, teacherActor, "c1", M.today(), { s1: "Present", s2: "Absent" }));
assert.equal(state.registers.find(r => r.classId === "c1" && r.date === M.today()).marks.s2, "Absent");
view = S.viewSchool(state, parent);
save(parent, A.ensureAcademic(M.addRequest(view, {
  name: "Student leave", person: "Child", branchId: "b1", requesterRole: "Parent",
  requesterId: "s1", from: M.today(), to: M.today(), reason: "Integration leave",
})));
assert.ok(state.requests.some(r => r.requesterId === "s1" && r.reason === "Integration leave"));
view = S.viewSchool(state, teacher);
save(teacher, A.updateTeacherProfile(view, teacherActor, { phone: "03000000001", email: view.teachers.find(t => t.id === "t1").email }));
assert.equal(state.teachers.find(t => t.id === "t1").phone, "03000000001");
let subject = state.subjects.find(s => s.classId === "c1" && s.teacherId === "t1");
if (!subject) {
  manage(d => M.addSubject(d, { name: "Integration subject", classId: "c1", teacherId: "t1", books: "" }));
  subject = state.subjects.at(-1);
}
// Exams are retired. History already in the workspace stays readable and keeps
// its role filtering, but no role may write an exam or a mark any more.
state.academic.exams.push({ id: "history-1", teacherId: "t1", createdBy: "t1", classId: "c1",
  title: "Historic exam", subject: "Mathematics", date: M.today(), location: "Hall",
  maxMarks: 50, passingMarks: 20, published: true });
state.academic.marks.push({ examId: "history-1", studentId: "s1", score: 40, feedback: "" });
state.academic.marks.push({ examId: "history-1", studentId: "s3", score: 10, feedback: "" });
assert.equal(S.viewSchool(state, parent).academic.marks.find(m => m.examId === "history-1" && m.studentId === "s1").score, 40);
view = S.viewSchool(state, teacher);
view.academic.exams.push({ ...view.academic.exams[0], id: "new-exam", title: "Blocked exam" });
assert.throws(() => S.applySchool(state, teacher, view), /replaced by term results/);
view = S.viewSchool(state, teacher);
view.academic.marks.push({ examId: "history-1", studentId: "s2", score: 30, feedback: "" });
assert.throws(() => S.applySchool(state, teacher, view), /replaced by term results/);
view = S.viewSchool(state, teacher);
view = save(teacher, A.createHomework(view, teacherActor, {
  classId: "c1", title: "Integration homework", subject: "Mathematics",
  instructions: "Show work", due: M.today(), maxMarks: 10,
}));
const homework = state.academic.homework.find(h => h.title === "Integration homework");
assert.ok(homework);
state = A.submitHomework(state, { role: "Student", id: "s1" }, homework.id, "Answer");
const submission = state.academic.submissions.find(s => s.homeworkId === homework.id);
assert.ok(submission);
view = S.viewSchool(state, teacher);
save(teacher, A.gradeHomework(view, teacherActor, submission.id, 8, "Good work"));
assert.equal(state.academic.submissions.find(s => s.id === submission.id).score, 8);
assert.deepEqual(S.viewSchool(state, parent).students.map(s => s.id).sort(), ["s1", "s2"]);
assert.ok(S.viewSchool(state, parent).academic.marks.every(m => ["s1", "s2"].includes(m.studentId)));
assert.ok(S.viewSchool(state, parent).academic.exams.every(e => e.published));
assert.ok(S.viewSchool(state, parent).registers.every(r => Object.keys(r.marks).every(id => ["s1", "s2"].includes(id))));
assert.ok(S.viewSchool(state, teacher).students.every(s => s.email === ""));
assert.throws(() => S.applySchool(state, parent, S.viewSchool(state, parent)), /permitted/);
const restricted = { role: "Parent", person_id: null, student_ids: ["s1"] };
const restrictedView = S.viewSchool(state, restricted);
assert.deepEqual(restrictedView.students.map(s => s.id), ["s1"]);
assert.ok(restrictedView.academic.marks.every(m => m.studentId === "s1"));
assert.throws(() => S.applySchool(state, restricted, A.ensureAcademic(M.addRequest(restrictedView, {
  name: "Student leave", person: "Other", branchId: "b1", requesterRole: "Parent",
  requesterId: "s2", from: M.today(), to: M.today(), reason: "Unauthorized",
}))), /linked child/);
// IT can review a request, but cannot rewrite its submitted reason or delete records.
const forgedIt = structuredClone(S.viewSchool(state, it));
forgedIt.requests[0].reason = "Changed by reviewer";
assert.throws(() => S.applySchool(state, it, forgedIt), /permitted|invalid|cannot/i);
const deletedIt = structuredClone(S.viewSchool(state, it));
deletedIt.students = [];
assert.throws(() => S.applySchool(state, it, deletedIt), /permitted|invalid|cannot/i);
// Exercise the mobile payloads against the server's authorization and domain rules.
const { mutate: mobileChange } = require("../mobile/src/features/workspace/mutations.ts");
// IT never sees the saved monthly fee. Its own copy lacking one used to read as
// a forbidden edit, which refused every IT save once a student had a fee.
state.students.forEach(student => { student.monthlyFee = 5000; });
let itView = S.viewSchool(state, it);
assert.ok(itView.students.every(student => !("monthlyFee" in student)));
const itTeacher = itView.teachers.find(t => t.id === "t1");
save(it, mobileChange(itView, it, "editTeacher", { ...itTeacher, id: itTeacher.id, name: "Updated teacher" }));
assert.equal(state.teachers.find(t => t.id === "t1").name, "Updated teacher");
itView = S.viewSchool(state, it);
const itStudent = itView.students.find(s => s.id === "s1");
save(it, mobileChange(itView, it, "editStudent", { ...itStudent, id: itStudent.id, name: "Updated student" }));
assert.equal(state.students.find(s => s.id === "s1").name, "Updated student");
itView = S.viewSchool(state, it);
const pending = itView.requests.find(r => r.status === "Pending");
save(it, mobileChange(itView, it, "approve", { id: pending.id, note: "Reviewed" }));
assert.equal(state.requests.find(r => r.id === pending.id).status, "Approved");
itView = S.viewSchool(state, it);
save(it, mobileChange(itView, it, "attendance", { classId: "c1", date: M.today(), s1: "Late", s2: "Present" }));
assert.equal(state.registers.find(r => r.classId === "c1" && r.date === M.today()).marks.s1, "Late");
assert.ok(state.students.every(student => student.monthlyFee === 5000), "IT saves leave monthly fees alone");
const feeByIt = structuredClone(S.viewSchool(state, it));
feeByIt.students[0].monthlyFee = 1;
assert.throws(() => S.applySchool(state, it, feeByIt), /student change is not permitted/);
let mobileView = S.viewSchool(state, teacher);
save(teacher, mobileChange(mobileView, teacher, "homework", {
  classId: "c1", title: "Mobile assignment", subject: "Math", date: M.today(),
  maxMarks: "20", instructions: "Show your work",
}));
assert.ok(state.academic.homework.some(h => h.title === "Mobile assignment" && h.teacherId === "t1"));
mobileView = S.viewSchool(state, teacher);
// The mobile app still carries the old exam payloads. The server refuses them,
// so an old build cannot write exams after this release.
assert.throws(() => save(teacher, mobileChange(mobileView, teacher, "exam", {
  classId: "c1", subjectId: subject.id, title: "Mobile exam", date: M.today(),
  maxMarks: "20", location: "Hall",
})), /replaced by term results/);

const teacherView = S.viewSchool(state, teacher);
for (const student of teacherView.students) {
  const original = state.students.find(s => s.id === student.id);
  assert.equal(student.guardian, original.guardian);
  assert.equal(student.phone, original.phone);
  assert.equal(student.email, "");
}
console.log("Passed server persistence rules for management modules, attendance, requests, retired exams, homework and role scope.");
