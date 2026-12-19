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
  if (account.role === "Principal" || account.role === "IT") {
    v.branches = d.branches;
    v.teachers = d.teachers;
    v.students = d.students;
    v.classes = d.classes;
    v.registers = d.registers;
    v.requests = d.requests;
    if (account.role === "Principal") {
      v.fees = d.fees;
      v.notices = d.notices;
      v.events = d.events;
      v.subjects = d.subjects;
      v.academic = d.academic;
    }
    return v;
  }
  const id = account.person_id!;
  const teacher = account.role === "Teacher";
  const person = teacher ? d.teachers.find(t => t.id === id && t.status !== "Inactive")
    : d.students.find(s => s.id === id && s.status === "Active");
  if (!person) throw Error("This school account is inactive or unlinked.");
  const classes = teacher ? A.teacherClasses(d, id) : d.classes.filter(c => c.id === (person as M.Student).classId);
  const classIds = new Set(classes.map(c => c.id));
  const students = teacher ? d.students.filter(s => classIds.has(s.classId)) : d.students.filter(s => s.id === id);
  const studentIds = new Set(students.map(s => s.id));
  v.classes = classes;
  v.students = students.map(s => teacher ? { ...s, email: "", guardian: "", phone: "", note: "" } : s);
  v.teachers = d.teachers.filter(t => classes.some(c => c.teacherId === t.id) ||
    d.subjects.some(s => classIds.has(s.classId) && s.teacherId === t.id) || (teacher && t.id === id))
    .map(t => teacher && t.id === id ? t : { ...t, phone: "", email: "", note: "" });
  v.branches = d.branches.filter(b => classes.some(c => c.branchId === b.id));
  v.subjects = d.subjects.filter(s => classIds.has(s.classId));
  v.registers = d.registers.filter(r => classIds.has(r.classId)).map(r => ({
    ...r, marks: Object.fromEntries(Object.entries(r.marks).filter(([sid]) => studentIds.has(sid)))
  }));
  v.fees = teacher ? [] : d.fees.filter(f => f.studentId === id);
  v.books = d.books;
  v.loans = teacher ? [] : d.loans.filter(l => l.studentId === id);
  v.requests = d.requests.filter(r => r.requesterRole === account.role && r.requesterId === id);
  v.notices = A.visibleNotices(d, teacher ? "Teacher" : "Student");
  v.events = d.events;
  const homework = d.academic.homework.filter(h => classIds.has(h.classId));
  const homeworkIds = new Set(homework.map(h => h.id));
  const exams = d.academic.exams.filter(e => classIds.has(e.classId));
  const examIds = new Set(exams.filter(e => teacher
    ? e.teacherId === id || e.createdBy === id
    : e.published).map(e => e.id));
  v.academic = {
    homework,
    submissions: d.academic.submissions.filter(s => homeworkIds.has(s.homeworkId) &&
      (teacher ? homework.some(h => h.id === s.homeworkId && h.teacherId === id) : s.studentId === id)),
    exams,
    marks: d.academic.marks.filter(m => examIds.has(m.examId) && (teacher || m.studentId === id)),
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
  if (account.role !== "Teacher" && account.role !== "Student") throw Error("Access denied.");
  const actor: A.Actor = { role: account.role, id: account.person_id! };
  const before = viewSchool(d, account);
  if (actor.role === "Teacher") A.requireTeacher(d, actor);
  else A.requireStudent(d, actor);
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
  if (actor.role === "Student") {
    const sub = [...additions(before.academic.submissions, proposed.academic.submissions),
      ...edits(before.academic.submissions, proposed.academic.submissions)][0];
    if (sub) return A.submitHomework(d, actor, sub.homeworkId, sub.text);
    throw Error("This change is not permitted.");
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
  if (account.role === "Teacher" || account.role === "Student") return applyPortal(d, account, proposed);
  const allowed = account.role === "Management" ? Object.keys(emptySchool())
    : account.role === "Principal" ? ["teachers", "students", "classes", "registers", "requests", "fees", "notices", "events"]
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
