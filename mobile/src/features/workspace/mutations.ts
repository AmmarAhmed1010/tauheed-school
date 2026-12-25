import { Account, balance, localDay, Mark, SchoolData } from "../../types/school";
import { normalizePhone, phoneRule } from "../../services/phone";
export type Action = "attendance" | "approve" | "decline" | "payment" | "notice" | "event" | "leave" |
  "teacherLeave" | "teacher" | "student" | "class" | "fees" | "editTeacher" |
  "editStudent" | "editClass" | "subject" | "lesson" | "homework" | "grade" | "exam" |
  "examMarks" | "publishExam" | "profile" | "editSubject" | "editLesson";
export type Values = Record<string, string>;
const id = () => `mobile-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(value)) ||
    new Date(value + "T12:00:00Z").toISOString().slice(0, 10) !== value) throw new Error("Enter a valid date (YYYY-MM-DD).");
}
export function mutate(data: SchoolData, account: Account, action: Action, values: Values): SchoolData {
  const d = JSON.parse(JSON.stringify(data)) as SchoolData;
  const v = (key: string) => (values[key] || "").trim();
  const need = (key: string) => { if (!v(key)) throw new Error(`Enter ${key}.`); return v(key); };
  // Parent and teacher numbers are logins, so they must be Pakistani mobiles.
  const mobile = (key = "phone") => { const phone = normalizePhone(v(key)); if (!phone) throw new Error(phoneRule); return phone; };
  const day = localDay();
  const admin = account.role === "Management";
  if (["notice", "event", "payment", "teacher", "student", "class", "fees",
    "editClass", "subject", "lesson", "editSubject", "editLesson"].includes(action) && !admin) throw new Error("Access denied.");
  if (["editTeacher", "editStudent"].includes(action) && !admin && account.role !== "IT") throw new Error("Access denied.");
  if (["homework", "grade", "exam", "examMarks", "publishExam", "profile"].includes(action) && account.role !== "Teacher")
    throw new Error("Access denied.");
  if (action === "attendance") {
    if (account.role === "Parent") throw new Error("Access denied.");
    const classId = need("classId"), date = need("date"); validDate(date);
    if (date > day || !d.classes.some(c => c.id === classId)) throw new Error("Choose a valid class and date.");
    const students = d.students.filter(s => s.classId === classId && s.status === "Active");
    if (!students.length) throw new Error("This class has no active students.");
    const marks: Record<string, Mark> = {};
    for (const s of students) {
      const mark = v(s.id) as Mark;
      if (!["Present", "Late", "Absent", "Excused"].includes(mark)) throw new Error("Mark every student.");
      marks[s.id] = mark;
    }
    const existing = d.registers.find(r => r.classId === classId && r.date === date);
    if (existing) existing.marks = marks;
    else d.registers.push({ id: id(), classId, date, marks });
  } else if (action === "approve" || action === "decline") {
    if (!admin && account.role !== "IT") throw new Error("Access denied.");
    const r = d.requests.find(r => r.id === v("id") && r.status === "Pending");
    if (!r) throw new Error("Request is no longer pending.");
    r.status = action === "approve" ? "Approved" : "Declined";
    r.decisionNote = action === "decline" ? need("note") : v("note"); r.decidedOn = day;
  } else if (action === "payment") {
    const f = d.fees.find(f => f.id === v("id"));
    const amount = Number(need("amount"));
    if (!f || !Number.isFinite(amount) || amount <= 0 || amount > balance(f) ||
      Math.abs(amount * 100 - Math.round(amount * 100)) > 0.000001) throw new Error("Enter an amount within the outstanding balance.");
    const date = need("date"); validDate(date);
    if (date > day) throw new Error("Payment date cannot be in the future.");
    f.payments.push({ id: id(), amount, date, reference: need("reference") });
  } else if (action === "notice") {
    d.notices.unshift({ id: id(), title: need("title"), content: need("content"), audience: v("audience") || "All",
      date: day, status: "Published" });
  } else if (action === "event") {
    const date = need("date"); validDate(date);
    d.events.push({ id: id(), title: need("title"), date, time: need("time"), location: need("location"), note: v("note") });
  } else if (action === "leave") {
    if (account.role !== "Parent") throw new Error("Access denied.");
    const child = d.students.find(s => s.id === v("studentId") && account.student_ids?.includes(s.id));
    const c = d.classes.find(c => c.id === child?.classId);
    const from = need("from"), to = need("to"); validDate(from); validDate(to);
    if (!child || !c || to < from) throw new Error("Choose a linked child and valid dates.");
    d.requests.unshift({ id: id(), name: "Student leave", branchId: c.branchId, person: child.name,
      from, to, reason: need("reason"), status: "Pending", decisionNote: "", requesterRole: "Parent", requesterId: child.id });
  } else if (action === "teacherLeave") {
    const t = d.teachers.find(t => t.id === account.person_id);
    const from = need("from"), to = need("to"); validDate(from); validDate(to);
    if (account.role !== "Teacher" || !t || to < from) throw new Error("Choose valid leave dates.");
    d.requests.unshift({ id: id(), name: "Teacher leave", branchId: t.branchId, person: t.name,
      from, to, reason: need("reason"), status: "Pending", decisionNote: "", requesterRole: "Teacher", requesterId: t.id });
  } else if (action === "fees") {
    const classId = need("classId"), month = need("month"), amount = Number(need("amount"));
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || !Number.isFinite(amount) || amount <= 0 ||
      amount > 100000000 || Math.abs(amount * 100 - Math.round(amount * 100)) > 0.000001)
      throw new Error("Enter a valid month and amount.");
    const students = d.students.filter(s => s.classId === classId && s.status === "Active" &&
      !d.fees.some(f => f.studentId === s.id && f.month === month));
    if (!students.length) throw new Error("No students need vouchers for this month.");
    students.forEach(s => d.fees.push({ id: id(), studentId: s.id, month, amount, payments: [] }));
  } else if (action === "teacher") {
    const branchId = need("branchId");
    if (!d.branches.some(b => b.id === branchId && b.active)) throw new Error("School settings are unavailable. Please retry.");
    const email = v("email").toLowerCase();
    if (email && (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || [...d.teachers, ...d.students].some(p => p.email?.toLowerCase() === email)))
      throw new Error("Enter a unique valid email.");
    d.teachers.unshift({ id: id(), name: need("name"), subject: need("subject"), branchId, email,
      phone: mobile(), status: "Active", note: "" });
  } else if (action === "student") {
    const classId = need("classId"), roll = need("roll");
    if (!d.classes.some(c => c.id === classId) || d.students.some(s => s.classId === classId && s.roll.toLowerCase() === roll.toLowerCase()))
      throw new Error("Choose a class and unique roll number.");
    d.students.unshift({ id: id(), name: need("name"), classId, roll, guardian: need("guardian"),
      phone: mobile(), status: "Active", note: "" });
  } else if (action === "class") {
    const branchId = need("branchId"), name = need("name"), teacherId = v("teacherId");
    if (!d.branches.some(b => b.id === branchId && b.active) ||
      d.classes.some(c => c.branchId === branchId && c.name.toLowerCase() === name.toLowerCase()) ||
      (teacherId && !d.teachers.some(t => t.id === teacherId && t.branchId === branchId && t.status !== "Inactive")))
      throw new Error("Enter a unique class name and select an assigned teacher.");
    d.classes.push({ id: id(), name, branchId, teacherId });
  } else if (action === "editTeacher") {
    const t = d.teachers.find(t => t.id === v("id"));
    if (!t || !["Active", "On leave", "Inactive"].includes(v("status"))) throw new Error("Choose a valid teacher and status.");
    const email = v("email").toLowerCase();
    if (email && (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      d.teachers.some(x => x.id !== t.id && x.email?.toLowerCase() === email)))
      throw new Error("Enter a unique valid email.");
    const phone = v("phone") === t.phone ? t.phone : mobile();
    Object.assign(t, { name: need("name"), subject: need("subject"), email: v("email"), phone, status: v("status") });
  } else if (action === "editStudent") {
    const s = d.students.find(s => s.id === v("id"));
    if (!s || !d.classes.some(c => c.id === v("classId")) || !["Active", "Inactive"].includes(v("status")) ||
      d.students.some(x => x.id !== s.id && x.classId === v("classId") && x.roll.toLowerCase() === v("roll").toLowerCase()))
      throw new Error("Choose a valid class, status and unique roll number.");
    Object.assign(s, { name: need("name"), classId: need("classId"), roll: need("roll"),
      guardian: need("guardian"), phone: v("phone") === s.phone ? s.phone : mobile(), status: v("status") });
  } else if (action === "editClass") {
    const c = d.classes.find(c => c.id === v("id"));
    if (!c || (v("teacherId") && !d.teachers.some(t => t.id === v("teacherId") && t.branchId === c.branchId && t.status !== "Inactive")))
      throw new Error("Choose a teacher assigned to this class.");
    c.name = need("name"); c.teacherId = v("teacherId");
  } else if (action === "subject" || action === "editSubject") {
    const classId = need("classId"), teacherId = need("teacherId");
    if (!d.classes.some(c => c.id === classId) || !d.teachers.some(t => t.id === teacherId && t.status !== "Inactive"))
      throw new Error("Choose a class and active teacher.");
    const subject = { id: action === "editSubject" ? need("id") : id(), classId, teacherId, name: need("name"), books: v("books") };
    if (action === "editSubject") {
      const index = d.subjects.findIndex(s => s.id === subject.id);
      if (index < 0) throw new Error("Subject not found.");
      d.subjects[index] = subject;
    } else d.subjects.push(subject);
  } else if (action === "lesson" || action === "editLesson") {
    const classId = need("classId"), teacherId = need("teacherId"), weekday = Number(need("weekday"));
    const start = need("start"), end = need("end");
    if (!d.classes.some(c => c.id === classId) || !d.teachers.some(t => t.id === teacherId) ||
      !Number.isInteger(weekday) || weekday < 1 || weekday > 7 || !/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(start) ||
      !/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(end) || end <= start) throw new Error("Choose a valid lesson schedule.");
    const lesson = { id: action === "editLesson" ? need("id") : id(), classId, teacherId, weekday, start, end, subject: need("subject"), room: need("room") };
    if (action === "editLesson") {
      const index = d.academic.lessons.findIndex(l => l.id === lesson.id);
      if (index < 0) throw new Error("Lesson not found.");
      d.academic.lessons[index] = lesson;
    } else d.academic.lessons.push(lesson);
  } else if (action === "profile") {
    const t = d.teachers.find(t => t.id === account.person_id);
    if (!t) throw new Error("Teacher profile unavailable.");
    const email = v("email");
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Enter a valid email.");
    t.phone = v("phone") === t.phone ? t.phone : mobile(); t.email = email;
  } else if (action === "homework" || action === "exam") {
    const classId = need("classId"), maxMarks = Number(need("maxMarks")), due = need("date");
    validDate(due);
    if (!d.classes.some(c => c.id === classId) || !Number.isInteger(maxMarks) || maxMarks < 1 || maxMarks > 1000)
      throw new Error("Choose a class and valid maximum marks.");
    if (action === "homework") d.academic.homework.unshift({ id: id(), teacherId: account.person_id!,
      classId, title: need("title"), subject: need("subject"), due, maxMarks, instructions: need("instructions") });
    else {
      const subject = d.subjects.find(s => s.id === v("subjectId") && s.classId === classId);
      if (!subject) throw new Error("Choose a subject assigned to the class.");
      d.academic.exams.unshift({ id: id(), teacherId: subject.teacherId, createdBy: account.person_id!,
        subjectId: subject.id, classId, title: need("title"), subject: subject.name, date: due,
        maxMarks, location: need("location"), published: false });
    }
  } else if (action === "grade") {
    const sub = d.academic.submissions.find(s => s.id === v("id"));
    const hw = d.academic.homework.find(h => h.id === sub?.homeworkId && h.teacherId === account.person_id);
    const score = Number(need("score"));
    if (!sub || !hw || !validScore(score, hw.maxMarks)) throw new Error("Enter valid marks for this submission.");
    sub.score = score; sub.feedback = need("feedback"); sub.gradedOn = day;
  } else if (action === "examMarks" || action === "publishExam") {
    const e = d.academic.exams.find(e => e.id === v("id") && (e.teacherId === account.person_id || e.createdBy === account.person_id));
    if (!e || e.published || e.date > day) throw new Error("Choose an unpublished exam on or before today.");
    const students = d.students.filter(s => s.classId === e.classId && s.status === "Active");
    if (action === "publishExam") {
      if (!students.length || students.some(s => !d.academic.marks.some(m => m.examId === e.id && m.studentId === s.id)))
        throw new Error("Enter marks for every active student before publishing.");
      e.published = true;
    } else {
      const seen = new Set<string>();
      const lines = need("marks").split(/\r?\n/).filter(Boolean);
      const parsed = lines.map(line => {
        const [identifier, raw, ...feedback] = line.split(",").map(x => x.trim());
        const student = students.find(s => s.id === identifier || s.roll === identifier);
        const score = Number(raw);
        if (!student || !raw || seen.has(student.id) || !validScore(score, e.maxMarks))
          throw new Error("Invalid or duplicate student/score in marks.");
        seen.add(student.id);
        return { examId: e.id, studentId: student.id, score, feedback: feedback.join(",") };
      });
      for (const mark of parsed) {
        const existing = d.academic.marks.find(m => m.examId === e.id && m.studentId === mark.studentId);
        if (existing) Object.assign(existing, mark); else d.academic.marks.push(mark);
      }
    }
  }
  return d;
}
function validScore(score: number, max: number) {
  return Number.isFinite(score) && score >= 0 && score <= max && Math.abs(score * 100 - Math.round(score * 100)) < 0.000001;
}
