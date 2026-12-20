import { balance, SchoolData } from "../../types/school";
import { Section } from "./sections";
export type Row = { id: string; title: string; subtitle: string; detail?: string; status?: string };
export function rowsFor(section: Section, d: SchoolData): Row[] {
  const name = (items: { id: string; name: string }[], id: string) => items.find(x => x.id === id)?.name || "Unassigned";
  const classroom = (id: string) => name(d.classes, id);
  const student = (id: string) => name(d.students, id);
  const teacher = (id: string) => name(d.teachers, id);
  switch (section) {
    case "campuses": return d.branches.map(b => ({ id: b.id, title: b.name, subtitle: b.address, status: b.active ? "Active" : "Inactive" }));
    case "calendar": return [...d.events].sort((a, b) => a.date.localeCompare(b.date)).map(e => ({
      id: e.id, title: e.title, subtitle: `${e.date} · ${e.time || "All day"}`, detail: [e.location, e.note].filter(Boolean).join("\n")
    }));
    case "teachers": return d.teachers.map(t => ({ id: t.id, title: t.name, subtitle: t.subject, status: t.status,
      detail: [name(d.branches, t.branchId), t.email, t.phone].filter(Boolean).join("\n") }));
    case "students": return d.students.map(s => ({ id: s.id, title: s.name, subtitle: `Class ${classroom(s.classId)} · Roll ${s.roll}`,
      status: s.status, detail: [s.guardian, s.email].filter(Boolean).join("\n") }));
    case "classes": return d.classes.map(c => ({ id: c.id, title: c.name, subtitle: name(d.branches, c.branchId),
      detail: `${d.students.filter(s => s.classId === c.id && s.status === "Active").length} active students · ${teacher(c.teacherId)}` }));
    case "attendance": return [...d.registers].sort((a, b) => b.date.localeCompare(a.date)).map(r => ({
      id: r.id, title: classroom(r.classId), subtitle: r.date,
      detail: Object.entries(r.marks).map(([id, mark]) => `${student(id)} · ${mark}`).join("\n")
    }));
    case "approvals": return d.requests.map(r => ({ id: r.id, title: r.name, subtitle: `${r.person} · ${r.from} – ${r.to}`,
      detail: [r.reason, r.decisionNote].filter(Boolean).join("\n"), status: r.status }));
    case "notices": return d.notices.map(n => ({ id: n.id, title: n.title, subtitle: `${n.date} · ${n.audience}`, detail: n.content, status: n.status }));
    case "fees": return d.fees.map(f => ({ id: f.id, title: student(f.studentId), subtitle: `${f.month} · PKR ${f.amount}`,
      detail: `Outstanding: PKR ${balance(f)}`, status: balance(f) === 0 ? "Paid" : f.payments.length ? "Part paid" : "Unpaid" }));
    case "homework": return d.academic.homework.map(h => ({ id: h.id, title: h.title, subtitle: `${h.subject} · ${classroom(h.classId)}`,
      detail: `Due ${h.due}\n${h.instructions}` }));
    case "exams": return d.academic.exams.map(e => ({ id: e.id, title: e.title, subtitle: `${e.subject} · ${e.date}`,
      detail: `${classroom(e.classId)} · ${e.maxMarks} marks`, status: e.published ? "Published" : "Draft" }));
    case "timetable": return d.academic.lessons.map(l => ({ id: l.id, title: l.subject, subtitle: `${classroom(l.classId)} · ${l.start} – ${l.end}`,
      detail: `${["", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"][l.weekday] || "Day"} · ${l.room}` }));
    default: return [];
  }
}
