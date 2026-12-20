import { Account, balance, localDay, Mark, SchoolData } from "../../types/school";
export type Action = "attendance" | "approve" | "decline" | "payment" | "notice" | "event" | "leave" |
  "teacherLeave" | "teacher" | "student" | "class" | "campus" | "fees";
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
  const day = localDay();
  const admin = account.role === "Management";
  if (["notice", "event", "payment", "teacher", "student", "class", "campus", "fees"].includes(action) && !admin) throw new Error("Access denied.");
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
  } else if (action === "campus") {
    const name = need("name");
    if (d.branches.some(b => b.name.toLowerCase() === name.toLowerCase())) throw new Error("Campus already exists.");
    d.branches.push({ id: id(), name, address: need("address"), active: true });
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
    if (!d.branches.some(b => b.id === branchId && b.active)) throw new Error("Choose an active campus.");
    const email = v("email").toLowerCase();
    if (email && (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || [...d.teachers, ...d.students].some(p => p.email?.toLowerCase() === email)))
      throw new Error("Enter a unique valid email.");
    d.teachers.unshift({ id: id(), name: need("name"), subject: need("subject"), branchId, email,
      phone: v("phone"), status: "Active", note: "" });
  } else if (action === "student") {
    const classId = need("classId"), roll = need("roll");
    if (!d.classes.some(c => c.id === classId) || d.students.some(s => s.classId === classId && s.roll.toLowerCase() === roll.toLowerCase()))
      throw new Error("Choose a class and unique roll number.");
    d.students.unshift({ id: id(), name: need("name"), classId, roll, guardian: need("guardian"),
      phone: need("phone"), status: "Active", note: "" });
  } else if (action === "class") {
    const branchId = need("branchId"), name = need("name"), teacherId = v("teacherId");
    if (!d.branches.some(b => b.id === branchId && b.active) ||
      d.classes.some(c => c.branchId === branchId && c.name.toLowerCase() === name.toLowerCase()) ||
      (teacherId && !d.teachers.some(t => t.id === teacherId && t.branchId === branchId && t.status !== "Inactive")))
      throw new Error("Choose an active campus, unique class name and matching teacher.");
    d.classes.push({ id: id(), name, branchId, teacherId });
  }
  return d;
}
