import "server-only";
import * as M from "./management";
import * as A from "./academic";
import type { Account } from "./supabase-server";

export function emptySchool(): A.SchoolData {
  return { version: 1, branches: [], teachers: [], classes: [], students: [],
    subjects: [], registers: [], fees: [], expenses: [], books: [], loans: [],
    requests: [], notices: [], events: [],
    academic: { homework: [], submissions: [], exams: [], marks: [], lessons: [] } };
}

export function viewSchool(d: A.SchoolData, account: Account): A.SchoolData {
  if (account.role === "Management") return d;
  const v = emptySchool();
  if (account.role === "Parent") {
    const ids = new Set(account.student_ids || []);
    v.students = d.students.filter(s => ids.has(s.id) && s.status === "Active")
      .map(s => ({ ...s, email: "", phone: "", note: "" }));
    const active = new Set(v.students.map(s => s.id));
    const classIds = new Set(v.students.map(s => s.classId));
    v.classes = d.classes.filter(c => classIds.has(c.id));
    v.branches = d.branches.filter(b => v.classes.some(c => c.branchId === b.id));
    v.subjects = d.subjects.filter(s => classIds.has(s.classId));
    v.registers = d.registers.filter(r => classIds.has(r.classId)).map(r => ({
      ...r, marks: Object.fromEntries(Object.entries(r.marks).filter(([id]) => active.has(id)))
    }));
    v.fees = d.fees.filter(f => active.has(f.studentId));
    v.books = d.books;
    v.loans = d.loans.filter(l => active.has(l.studentId));
    v.requests = d.requests.filter(r => (r.requesterRole === "Parent" || r.requesterRole === "Student") && active.has(r.requesterId || ""));
    v.notices = A.visibleNotices(d, "Student");
    v.events = d.events;
    const exams = d.academic.exams.filter(e => classIds.has(e.classId) && e.published);
    const examIds = new Set(exams.map(e => e.id));
    const homework = d.academic.homework.filter(h => classIds.has(h.classId));
    const homeworkIds = new Set(homework.map(h => h.id));
    v.academic = {
      homework, exams,
      submissions: d.academic.submissions.filter(s => active.has(s.studentId) && homeworkIds.has(s.homeworkId)),
      marks: d.academic.marks.filter(m => active.has(m.studentId) && examIds.has(m.examId)),
      lessons: d.academic.lessons.filter(l => classIds.has(l.classId))
    };
    return v;
  }
  if (account.role === "IT") {
    v.branches = d.branches;
    v.teachers = d.teachers;
    v.students = d.students;
    v.classes = d.classes;
    v.registers = d.registers;
    v.requests = d.requests;
    return v;
  }
  if (account.role !== "Teacher") throw Error("Access denied.");
  const id = account.person_id!;
  const person = d.teachers.find(t => t.id === id && t.status !== "Inactive");
  if (!person) throw Error("This school account is inactive or unlinked.");
  const classes = A.teacherClasses(d, id);
  const classIds = new Set(classes.map(c => c.id));
  const students = d.students.filter(s => classIds.has(s.classId));
  const studentIds = new Set(students.map(s => s.id));
  v.classes = classes;
  v.students = students.map(s => ({ ...s, email: "", note: "" }));
  v.teachers = d.teachers.filter(t => classes.some(c => c.teacherId === t.id) ||
    d.subjects.some(s => classIds.has(s.classId) && s.teacherId === t.id) || t.id === id)
    .map(t => t.id === id ? t : { ...t, phone: "", email: "", note: "" });
  v.branches = d.branches.filter(b => classes.some(c => c.branchId === b.id));
  v.subjects = d.subjects.filter(s => classIds.has(s.classId));
  v.registers = d.registers.filter(r => classIds.has(r.classId)).map(r => ({
    ...r, marks: Object.fromEntries(Object.entries(r.marks).filter(([sid]) => studentIds.has(sid)))
  }));
  v.books = d.books;
  v.requests = d.requests.filter(r => r.requesterRole === account.role && r.requesterId === id);
  v.notices = A.visibleNotices(d, "Teacher");
  v.events = d.events;
  const homework = d.academic.homework.filter(h => classIds.has(h.classId));
  const homeworkIds = new Set(homework.map(h => h.id));
  const exams = d.academic.exams.filter(e => classIds.has(e.classId));
  const examIds = new Set(exams.filter(e => e.teacherId === id || e.createdBy === id).map(e => e.id));
  v.academic = {
    homework,
    submissions: d.academic.submissions.filter(s => homeworkIds.has(s.homeworkId) &&
      homework.some(h => h.id === s.homeworkId && h.teacherId === id)),
    exams,
    marks: d.academic.marks.filter(m => examIds.has(m.examId)),
    lessons: d.academic.lessons.filter(l => classIds.has(l.classId)),
  };
  return v;
}

const equal = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
function additions<T extends { id: string }>(before: T[], after: T[]) {
  return after.filter(a => !before.some(b => b.id === a.id));
}
function edits<T extends { id: string }>(before: T[], after: T[]) {
  return after.filter(a => before.some(b => b.id === a.id && !equal(a, b)));
}

// Rebuild portal mutations using the same domain rules used by the UI.
// Only the reconstructed result is persisted. Other submitted fields are ignored.
export function applyPortal(d: A.SchoolData, account: Account, proposed: A.SchoolData): A.SchoolData {
  if (account.role !== "Teacher") throw Error("Access denied.");
  const actor: A.Actor = { role: account.role, id: account.person_id! };
  const before = viewSchool(d, account);
  A.requireTeacher(d, actor);
  const request = additions(before.requests, proposed.requests)[0];
  if (request) {
    const kind = request.name === "Book request" ? "Book request" : "Leave";
    if (kind === "Leave") return A.sendRequest(d, actor, {
      kind, from: request.from, to: request.to, reason: request.reason
    });
    A.requireTeacher(d, actor, request.classId);
    if (!request.classId) throw Error("Choose an assigned class.");
    const teacher = d.teachers.find(t => t.id === actor.id)!;
    return A.ensureAcademic(M.addRequest(d, {
      name: "Book request", person: teacher.name, branchId: teacher.branchId,
      requesterRole: "Teacher", requesterId: teacher.id, classId: request.classId,
      from: request.from, to: request.to, reason: request.reason
    }));
  }
  const profile = edits(before.teachers, proposed.teachers).find(t => t.id === actor.id);
  if (profile) return A.updateTeacherProfile(d, actor, { phone: profile.phone, email: profile.email });
  const hw = additions(before.academic.homework, proposed.academic.homework)[0];
  if (hw) return A.createHomework(d, actor, { classId: hw.classId, title: hw.title,
    subject: hw.subject, instructions: hw.instructions, due: hw.due, maxMarks: hw.maxMarks });
  const sub = edits(before.academic.submissions, proposed.academic.submissions)[0];
  if (sub) return A.gradeHomework(d, actor, sub.id, sub.score!, sub.feedback);
  const reg = [...additions(before.registers, proposed.registers), ...edits(before.registers, proposed.registers)][0];
  if (reg) return A.saveTeacherRegister(d, actor, reg.classId, reg.date, reg.marks);
  const newExams = additions(before.academic.exams, proposed.academic.exams);
  if (newExams.length) {
    const e = newExams[0];
    return A.scheduleExamPapers(d, actor, { title: e.title, classId: e.classId, location: e.location,
      papers: newExams.map(x => ({ subjectId: x.subjectId!, date: x.date,
        maxMarks: x.maxMarks, passingMarks: A.passingMarks(x) })) });
  }
  const changedExam = edits(before.academic.exams, proposed.academic.exams).find(e => e.published);
  if (changedExam) return A.publishExam(d, actor, changedExam.id);
  const markKey = (m: A.ExamMark) => m.examId + ":" + m.studentId;
  const oldMarks = new Map(before.academic.marks.map(m => [markKey(m), m]));
  const marks = proposed.academic.marks.filter(m => !equal(m, oldMarks.get(markKey(m))));
  if (marks.length) {
    let next = d;
    for (const m of marks) next = A.recordExamMark(next, actor, m.examId, m.studentId, m.score, m.feedback);
    return next;
  }
  throw Error("This change is not permitted.");
}

export function applySchool(d: A.SchoolData, account: Account, proposed: A.SchoolData): A.SchoolData {
  if (!proposed || proposed.version !== 1 || !proposed.academic) throw Error("Invalid school data.");
  if (account.role === "Management" && !equal(d.branches, proposed.branches))
    throw Error("School settings cannot be changed through this workspace.");
  if (account.role === "Parent") {
    const before = viewSchool(d, account);
    const added = additions(before.requests, proposed.requests);
    if (added.length !== 1) throw Error("Only a new leave request is permitted.");
    const r = added[0];
    const child = before.students.find(s => s.id === r.requesterId);
    if (!child || r.requesterRole !== "Parent" || r.name !== "Student leave")
      throw Error("Choose a linked child.");
    const classroom = d.classes.find(c => c.id === child.classId);
    if (!classroom) throw Error("This child has no assigned class.");
    return A.ensureAcademic(M.addRequest(d, { name: "Student leave", person: child.name, branchId: classroom.branchId,
      requesterRole: "Parent", requesterId: child.id, from: r.from, to: r.to, reason: r.reason }));
  }
  if (account.role === "Teacher") return applyPortal(d, account, proposed);
  const allowed = account.role === "Management" ? Object.keys(emptySchool())
    : ["teachers", "students", "registers", "requests"];
  const before = viewSchool(d, account);
  const next = structuredClone(d);
  for (const key of Object.keys(emptySchool()) as (keyof A.SchoolData)[]) {
    if (equal(before[key], proposed[key])) continue;
    if (!allowed.includes(key)) throw Error("This role cannot change " + key + ".");
    if (key !== "version" && key !== "academic" && !Array.isArray(proposed[key])) throw Error("Invalid records.");
    Object.assign(next, { [key]: proposed[key] });
  }
  return next;
}
