import { balance, SchoolData } from "../../types/school";
import type { Section } from "./sections";
export type Row = { id: string; title: string; subtitle: string; detail?: string; status?: string };

export function forChild(d: SchoolData, childId: string): SchoolData {
  const child = d.students.find(s => s.id === childId);
  const classId = child?.classId;
  const exams = d.academic.exams.filter(e => e.classId === classId && e.published);
  const homework = d.academic.homework.filter(h => h.classId === classId);
  return { ...d, students: child ? [child] : [], classes: d.classes.filter(c => c.id === classId),
    subjects: d.subjects.filter(s => s.classId === classId),
    registers: d.registers.filter(r => r.marks[childId] !== undefined)
      .map(r => ({ ...r, marks: { [childId]: r.marks[childId] } })),
    fees: d.fees.filter(f => f.studentId === childId),
    requests: d.requests.filter(r => r.requesterId === childId && (r.requesterRole === "Parent" || r.requesterRole === "Student")),
    academic: { ...d.academic, exams, homework,
      submissions: d.academic.submissions.filter(s => s.studentId === childId && homework.some(h => h.id === s.homeworkId)),
      marks: d.academic.marks.filter(m => m.studentId === childId && exams.some(e => e.id === m.examId)),
      lessons: d.academic.lessons.filter(l => l.classId === classId) } };
}

export function rowsFor(section: Section, d: SchoolData, profileId?: string): Row[] {
  const name = (items: { id: string; name: string }[], id: string) => items.find(x => x.id === id)?.name || "Unassigned";
  const classroom = (id: string) => name(d.classes, id);
  const student = (id: string) => name(d.students, id);
  const teacher = (id: string) => name(d.teachers, id);
  const days = ["", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  switch (section) {
    case "overview": return d.students.map(s => ({ id: s.id, title: s.name,
      subtitle: classroom(s.classId) + " · Roll " + s.roll, detail: "School: " + name(d.branches, d.classes.find(c => c.id === s.classId)?.branchId || "") }));
    case "calendar": return [...d.events].sort((a, b) => a.date.localeCompare(b.date)).map(e => ({
      id: e.id, title: e.title, subtitle: e.date + " · " + (e.time || "All day"), detail: [e.location, e.note].filter(Boolean).join("\n") }));
    case "teachers": return d.teachers.map(t => ({ id: t.id, title: t.name, subtitle: t.subject, status: t.status,
      detail: [name(d.branches, t.branchId), t.email, t.phone].filter(Boolean).join("\n") }));
    case "profile": return d.teachers.filter(t => t.id === profileId).map(t => ({ id: t.id, title: t.name,
      subtitle: t.subject, detail: [t.email, t.phone].filter(Boolean).join("\n"), status: t.status }));
    case "students": return d.students.map(s => ({ id: s.id, title: s.name,
      subtitle: "Class " + classroom(s.classId) + " · Roll " + s.roll, status: s.status,
      detail: [s.guardian, s.phone, s.email].filter(Boolean).join("\n") }));
    case "classes": return d.classes.map(c => ({ id: c.id, title: c.name, subtitle: name(d.branches, c.branchId),
      detail: ["Teacher: " + teacher(c.teacherId), "Students: " + d.students.filter(s => s.classId === c.id).map(s => s.name).join(", "),
        "Subjects: " + d.subjects.filter(s => s.classId === c.id).map(s => s.name + " · " + teacher(s.teacherId)).join(", "),
        "Timetable: " + d.academic.lessons.filter(l => l.classId === c.id).map(l =>
          days[l.weekday] + " " + l.start + "–" + l.end + " · " + l.subject + " · " + l.room).join("; ")].join("\n") }));
    case "attendance": return [...d.registers].sort((a, b) => b.date.localeCompare(a.date)).map(r => ({
      id: r.id, title: classroom(r.classId), subtitle: r.date,
      detail: Object.entries(r.marks).map(([id, mark]) => student(id) + " · " + mark).join("\n") }));
    case "approvals": case "leave": return d.requests.filter(r => section !== "leave" || r.name.toLowerCase().includes("leave")).map(r => ({
      id: r.id, title: r.name, subtitle: r.person + " · " + r.from + " – " + r.to,
      detail: [r.reason, r.decisionNote].filter(Boolean).join("\n"), status: r.status }));
    case "notifications": return d.notices.map(n => ({ id: n.id, title: n.title, subtitle: n.date + " · " + n.audience, detail: n.content, status: n.status }));
    case "fees": return d.fees.map(f => ({ id: f.id, title: student(f.studentId), subtitle: f.month + " · PKR " + f.amount,
      detail: "Outstanding: PKR " + balance(f) + "\n" + f.payments.map(p => p.date + " · PKR " + p.amount + " · " + p.reference).join("\n"),
      status: balance(f) === 0 ? "Paid" : f.payments.length ? "Part paid" : "Unpaid" }));
    case "homework": return d.academic.homework.map(h => ({ id: h.id, title: h.title, subtitle: h.subject + " · " + classroom(h.classId),
      detail: "Due " + h.due + "\n" + h.instructions + "\n" + d.academic.submissions.filter(s => s.homeworkId === h.id)
        .map(s => student(s.studentId) + " · " + (s.score === undefined ? "Awaiting review" : s.score + "/" + h.maxMarks) + "\n" + s.text + "\n" + s.feedback).join("\n") }));
    case "exams": return d.academic.exams.map(e => ({ id: e.id, title: e.title, subtitle: e.subject + " · " + e.date,
      detail: classroom(e.classId) + " · " + e.maxMarks + " marks", status: e.published ? "Published" : "Draft" }));
    case "results": return d.academic.marks.flatMap((m, i) => {
      const e = d.academic.exams.find(x => x.id === m.examId && x.published);
      return e ? [{ id: JSON.stringify([m.examId, m.studentId]), title: student(m.studentId) + " · " + e.title,
        subtitle: e.subject + " · " + e.date, detail: m.score + " / " + e.maxMarks + "\n" + (m.feedback || ""), status: "Published" }] : [];
    });
    case "timetable": return d.academic.lessons.map(l => ({ id: l.id, title: l.subject,
      subtitle: classroom(l.classId) + " · " + l.start + " – " + l.end, detail: (days[l.weekday] || "Day") + " · " + l.room }));
  }
}
