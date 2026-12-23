// Exercise the real Next.js routes against local-supabase.cjs only.
// Start the isolated Next server on port 3102 first. Restart the adapter to reset fixtures.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
require.extensions[".ts"] = (mod, file) => mod._compile(ts.transpileModule(fs.readFileSync(file, "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
}).outputText, file);
const { mutate } = require("../src/features/workspace/mutations.ts");
const { localDay } = require("../src/types/school.ts");
const origin = "http://127.0.0.1:3102";
const users = {};
let passed = 0, failed = 0;
async function call(path, { method = "GET", token, cookie, sameOrigin, data } = {}) {
  const response = await fetch(origin + "/api/school/" + path, { method, headers: {
    ...(token ? { Authorization: "Bearer " + token } : {}),
    ...(cookie ? { Cookie: cookie } : {}),
    ...(sameOrigin ? { Origin: origin } : {}),
    ...(data !== undefined ? { "Content-Type": "application/json" } : {})
  }, ...(data === undefined ? {} : { body: JSON.stringify(data) }) });
  const body = await response.json();
  return { status: response.status, body, headers: response.headers };
}
function expect(result, status) {
  assert.equal(result.status, status, JSON.stringify(result.body).slice(0, 500));
  return result.body;
}
async function test(name, fn) {
  try { await fn(); passed++; console.log("PASS " + name); }
  catch (e) { failed++; console.error("FAIL " + name + " " + e.message); }
}
const get = (role, path = "data") => call(path, { token: users[role].token });
const query = (role, kind, params = {}) => get(role, "records?" + new URLSearchParams({ kind, ...params }));
const command = (role, revision, action, input) => call("records", {
  method: "POST", token: users[role].token, data: { revision, action, input }
});
async function snapshot(role) { return expect(await get(role), 200); }
async function change(role, action, input) {
  const snap = await snapshot(role);
  const data = mutate(snap.data, users[role].account, action, input);
  return call("data", { method: "POST", token: users[role].token, data: { data, revision: snap.revision } });
}
async function main() {
  // Guard against accidentally running the suite against a nonlocal server.
  assert.equal(new URL(origin).hostname, "127.0.0.1");
  await test("sign-in, names and refresh for all roles", async () => {
    for (const role of ["Management", "Teacher", "Parent", "IT", "OtherTeacher", "OtherParent"]) {
      const result = expect(await call("mobile-session", { method: "POST", data: {
        email: role.toLowerCase() + "@qa.invalid", password: "QaSchool123456!"
      } }), 200);
      assert.ok(result.account.name);
      const refreshed = expect(await call("mobile-session", { method: "POST", data: { refreshToken: result.session.refreshToken } }), 200);
      users[role] = { token: refreshed.session.accessToken, account: refreshed.account };
    }
    assert.equal(users.Management.account.role, "Management");
    assert.equal(users.OtherTeacher.account.person_id, "t2");
  });
  await test("invalid credentials and unauthenticated access", async () => {
    expect(await call("mobile-session", { method: "POST", data: { email: "teacher@qa.invalid", password: "wrong" } }), 401);
    expect(await call("mobile-session", { method: "POST", data: { refreshToken: "bad" } }), 401);
    expect(await call("data"), 401);
    expect(await call("records?kind=bootstrap"), 401);
    expect(await call("data", { token: "invalid" }), 401);
    expect(await call("data", { method: "POST", data: {} }), 403);
  });
  await test("role-scoped mobile snapshots", async () => {
    const [admin, teacher, parent, it, other] = await Promise.all(
      ["Management", "Teacher", "Parent", "IT", "OtherParent"].map(snapshot));
    assert.equal(admin.data.students.length, 4);
    assert.deepEqual(teacher.data.students.map(x => x.id), ["s1", "s2", "s3"]);
    assert.deepEqual(parent.data.students.map(x => x.id), ["s1", "s2"]);
    assert.deepEqual(other.data.students.map(x => x.id), ["s4"]);
    assert.equal(it.data.fees.length, 0);
    assert.ok(parent.data.registers.every(r => Object.keys(r.marks).every(id => ["s1", "s2"].includes(id))));
    assert.ok(parent.data.academic.exams.every(e => e.published));
  });
  await test("desktop cookie session and origin protection", async () => {
    expect(await call("session", { method: "POST", data: { email: "management@qa.invalid", password: "QaSchool123456!" } }), 403);
    const login = await call("session", { method: "POST", sameOrigin: true, data: {
      email: "management@qa.invalid", password: "QaSchool123456!"
    } });
    expect(login, 200);
    const cookie = login.headers.getSetCookie().map(c => c.split(";")[0]).join("; ");
    assert.match(cookie, /school-access=/);
    assert.equal(expect(await call("session", { cookie }), 200).account.role, "Management");
    assert.equal(expect(await call("records?kind=bootstrap", { cookie }), 200).summary.students, 4);
    expect(await call("session", { method: "DELETE", cookie }), 403);
    expect(await call("session", { method: "DELETE", cookie, sameOrigin: true }), 200);
  });
  await test("bounded searches and record queries for every staff role", async () => {
    for (const role of ["Management", "IT", "Teacher"]) {
      assert.ok(expect(await query(role, "bootstrap"), 200).summary);
      for (const [kind, params] of [
        ["students", { q: "Sara" }], ["classes", { q: "Grade" }],
        ["student", { id: "s1" }], ["class", { id: "c1" }],
        ["class-students", { id: "c1", limit: "2" }], ["class-subjects", { id: "c1" }],
        ["class-timetable", { id: "c1" }], ["attendance", { classId: "c1", date: localDay() }]
      ]) expect(await query(role, kind, params), 200);
      assert.deepEqual(expect(await query(role, "students"), 200).items, []);
    }
    const page = expect(await query("Management", "students", { q: "Grade", limit: "2" }), 200);
    assert.ok(page.items.length <= 2);
    expect(await query("Management", "unknown"), 400);
    expect(await query("Management", "students", { limit: "21" }), 400);
    expect(await query("Management", "students", { q: "x".repeat(121) }), 400);
  });
  await test("staff and parent access boundaries", async () => {
    expect(await query("Parent", "bootstrap"), 403);
    expect(await query("Teacher", "student", { id: "s4" }), 400);
    expect(await query("Teacher", "class-students", { id: "c2" }), 400);
    expect(await query("Teacher", "fees", { q: "Sara" }), 403);
    expect(await query("IT", "fee-summary"), 403);
    expect(await query("IT", "student-report", { id: "s1" }), 403);
    const snap = await snapshot("Teacher");
    expect(await command("Teacher", snap.revision, "attendance.save", { classId: "c2", date: localDay(), marks: { s4: "Present" } }), 400);
    expect(await command("IT", snap.revision, "student.create", { name: "Test", classId: "c1", roll: "99", guardian: "G", phone: "123" }), 403);
    const it = await snapshot("IT");
    const forgedRequest = structuredClone(it.data);
    forgedRequest.requests[0].reason = "Changed by reviewer";
    expect(await call("data", { method: "POST", token: users.IT.token, data: { data: forgedRequest, revision: it.revision } }), 400);
    const deletedStudents = structuredClone(it.data);
    deletedStudents.students = [];
    expect(await call("data", { method: "POST", token: users.IT.token, data: { data: deletedStudents, revision: it.revision } }), 400);
    const parent = await snapshot("Parent");
    parent.data.students[0].name = "Unauthorized change";
    expect(await call("data", { method: "POST", token: users.Parent.token, data: parent }), 400);
    const forged = await snapshot("Parent");
    forged.data.requests.unshift({ id: "forged", name: "Student leave", requesterRole: "Parent",
      requesterId: "s4", from: localDay(), to: localDay(), reason: "Test" });
    expect(await call("data", { method: "POST", token: users.Parent.token, data: forged }), 400);
  });
  await test("teacher attendance reaches parent and desktop queries", async () => {
    const snap = await snapshot("Teacher");
    const marks = { s1: "Absent", s2: "Late", s3: "Present" };
    expect(await command("Teacher", snap.revision, "attendance.save", { classId: "c1", date: localDay(), marks }), 200);
    const parent = await snapshot("Parent");
    const reg = parent.data.registers.find(r => r.classId === "c1" && r.date === localDay());
    assert.equal(reg.marks.s1, "Absent");
    assert.equal(reg.marks.s2, "Late");
    assert.equal(reg.marks.s3, undefined);
    assert.equal(expect(await query("Management", "attendance", { classId: "c1", date: localDay() }), 200).marks.s1, "Absent");
    expect(await command("Teacher", snap.revision, "attendance.save", { classId: "c1", date: localDay(), marks }), 409);
    expect(await command("Teacher", parent.revision, "attendance.save", { classId: "c1", date: localDay(), marks: { s1: "Present" } }), 400);
  });
  await test("parent leave reaches admin and approval reaches parent", async () => {
    expect(await change("Parent", "leave", { studentId: "s1", from: localDay(), to: localDay(), reason: "QA appointment" }), 200);
    const admin = await snapshot("Management");
    const request = admin.data.requests.find(r => r.reason === "QA appointment");
    assert.ok(request);
    expect(await change("Management", "approve", { id: request.id }), 200);
    assert.equal((await snapshot("Parent")).data.requests.find(r => r.id === request.id).status, "Approved");
  });
  await test("teacher homework, grading, exams and result publishing", async () => {
    expect(await change("Teacher", "homework", { classId: "c1", title: "QA Homework", subject: "Mathematics",
      date: localDay(), maxMarks: "20", instructions: "Solve questions" }), 200);
    assert.ok((await snapshot("Parent")).data.academic.homework.some(h => h.title === "QA Homework"));
    expect(await change("Teacher", "grade", { id: "hs2", score: "17", feedback: "Good" }), 200);
    assert.equal((await snapshot("Parent")).data.academic.submissions.find(s => s.id === "hs2").score, 17);
    expect(await change("Teacher", "exam", { classId: "c1", subjectId: "sub1", title: "QA Exam",
      date: localDay(), maxMarks: "20", location: "Room 1" }), 200);
    let snap = await snapshot("Teacher");
    const exam = snap.data.academic.exams.find(e => e.title === "QA Exam");
    assert.ok(exam);
    expect(await change("Teacher", "examMarks", { id: exam.id, marks: "1,15\n2,16\n3,18" }), 200);
    expect(await change("Teacher", "publishExam", { id: exam.id }), 200);
    assert.ok((await snapshot("Parent")).data.academic.exams.some(e => e.id === exam.id && e.published));
  });
  await test("report permissions, save, version conflict and desktop read", async () => {
    const report = expect(await query("Teacher", "student-report", { id: "s1" }), 200);
    assert.ok(report.subjects.some(s => s.subjectId === "sub1"));
    const subject = report.subjects.find(s => s.subjectId === "sub1");
    const input = { studentId: "s1", section: "subject", subjectId: "sub1", rating: "Good", comment: "QA report" };
    expect(await command("Teacher", subject.version || 0, "report.save", input), 200);
    expect(await command("Teacher", subject.version || 0, "report.save", input), 409);
    const updated = expect(await query("Management", "student-report", { id: "s1" }), 200);
    assert.equal(updated.subjects.find(s => s.subjectId === "sub1").comment, "QA report");
    expect(await query("OtherTeacher", "student-report", { id: "s1" }), 400);
  });
  await test("student creation, duplicate validation, fee issue and payment replay", async () => {
    let rev = (await snapshot("Management")).revision;
    const student = { name: "QA Student", classId: "c1", roll: "99", guardian: "QA Guardian", phone: "03001234567",
      monthlyFee: 5000, admissionDate: localDay() };
    const created = expect(await command("Management", rev, "student.create", student), 200);
    rev = created.revision;
    expect(await command("Management", rev, "student.create", student), 400);
    assert.ok((await snapshot("Teacher")).data.students.some(s => s.id === created.id));
    const month = "2030-02";
    const issued = expect(await command("Management", rev, "fees.issue", { classId: "c1", month, amount: 5000 }), 200);
    const fees = expect(await query("Management", "fees", { month }), 200).items;
    assert.ok(fees.length > 0);
    const payment = { id: fees[0].id, requestId: "00000000-0000-0000-0000-000000009999", amount: 1000,
      date: localDay(), reference: "QA Receipt" };
    const paid = expect(await command("Management", issued.revision, "fee.pay", payment), 200);
    const replay = expect(await command("Management", issued.revision, "fee.pay", payment), 200);
    assert.equal(replay.replayed, true);
    expect(await command("Management", paid.revision, "fee.pay", { ...payment, requestId: "00000000-0000-0000-0000-000000009998", amount: 99999 }), 400);
  });
  await test("admin notice and calendar sync, profile and validation", async () => {
    expect(await change("Management", "notice", { title: "QA Notice", content: "QA message", audience: "Whole school" }), 200);
    assert.ok((await snapshot("Parent")).data.notices.some(n => n.title === "QA Notice"));
    expect(await change("Management", "event", { title: "QA Event", date: localDay(), time: "10:00", location: "Hall" }), 200);
    assert.ok((await snapshot("Teacher")).data.events.some(e => e.title === "QA Event"));
    expect(await call("profile", { method: "PUT", token: users.Teacher.token, data: { name: "Ayesha Updated" } }), 200);
    assert.equal(expect(await call("session", { token: users.Teacher.token }), 200).account.name, "Ayesha Updated");
    expect(await call("profile", { method: "PUT", token: users.Teacher.token, data: { name: " " } }), 400);
  });
  await test("account administration and password policy", async () => {
    const admin = await call("session", { method: "POST", sameOrigin: true, data: { email: "management@qa.invalid", password: "QaSchool123456!" } });
    const cookie = admin.headers.getSetCookie().map(c => c.split(";")[0]).join("; ");
    const input = { email: "newparent@qa.invalid", password: "QaSchool123456!", role: "Parent", student_ids: ["s3"], name: "New Parent" };
    expect(await call("accounts", { method: "POST", cookie, sameOrigin: true, data: { ...input, password: "short" } }), 400);
    expect(await call("accounts", { method: "POST", cookie, sameOrigin: true, data: input }), 201);
    const accounts = expect(await call("accounts", { cookie }), 200).accounts;
    const user = accounts.find(a => a.email === input.email);
    assert.ok(user);
    expect(await call("accounts", { method: "PATCH", cookie, sameOrigin: true, data: { userId: user.user_id, student_ids: ["s2"] } }), 200);
    expect(await call("accounts", { method: "DELETE", cookie, sameOrigin: true, data: { userId: user.user_id } }), 200);
    expect(await call("password", { method: "POST", token: users.Teacher.token, sameOrigin: true,
      data: { currentPassword: "wrong", newPassword: "NewPassword12345!" } }), 400);
  });
  console.log("API E2E: " + passed + " passed, " + failed + " failed.");
  if (failed) process.exitCode = 1;
}
main().catch(e => { console.error(e); process.exitCode = 1; });
