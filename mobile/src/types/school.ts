export type Role = "Management" | "IT" | "Teacher" | "Parent";
export type Account = { role: Role; person_id: string | null; student_ids?: string[]; name?: string };
export type Mark = "Present" | "Late" | "Absent" | "Excused";
export type SchoolData = {
  version: 1;
  branches: { id: string; name: string; address: string; active: boolean }[];
  teachers: { id: string; name: string; subject: string; branchId: string; email: string; phone: string; status: string; note: string }[];
  classes: { id: string; name: string; branchId: string; teacherId: string }[];
  students: { id: string; name: string; classId: string; roll: string; status: string; guardian: string; phone: string; note: string; email?: string; fatherName?: string; scanCode?: string }[];
  subjects: { id: string; name: string; classId: string; teacherId: string; books: string }[];
  registers: { id: string; classId: string; date: string; marks: Record<string, Mark> }[];
  fees: { id: string; studentId: string; month: string; amount: number; dueDate?: string | null; scanCode?: string; payments: { id: string; amount: number; date: string; reference: string }[] }[];
  expenses: unknown[];
  books: { id: string; title: string; author: string; copies: number; isbn: string }[];
  loans: unknown[];
  requests: { id: string; name: string; branchId: string; person: string; from: string; to: string; reason: string; status: "Pending" | "Approved" | "Declined"; decisionNote: string; decidedOn?: string; requesterRole?: "Teacher" | "Student" | "Parent"; requesterId?: string; classId?: string }[];
  notices: { id: string; title: string; content: string; audience: string; date: string; status: "Draft" | "Published" }[];
  events: { id: string; title: string; date: string; time: string; location: string; note: string }[];
  academic: {
    homework: { id: string; teacherId: string; title: string; classId: string; subject: string; due: string; instructions: string; maxMarks: number }[];
    submissions: { id: string; homeworkId: string; studentId: string; text: string; submittedOn: string; score?: number; feedback: string; gradedOn?: string }[];
    exams: { id: string; teacherId: string; createdBy?: string; subjectId?: string; title: string; classId: string; subject: string; date: string; published: boolean; maxMarks: number; location: string }[];
    marks: { examId: string; studentId: string; score: number; feedback: string }[];
    lessons: { id: string; teacherId: string; classId: string; subject: string; weekday: number; start: string; end: string; room: string }[];
  };
};
export const roles: Role[] = ["Management", "IT", "Teacher", "Parent"];
export const roleName = (role: Role) => role === "Management" ? "School Admin" : role;
export function localDay() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Karachi", year: "numeric", month: "2-digit", day: "2-digit"
  }).formatToParts(new Date());
  const get = (type: string) => parts.find(p => p.type === type)?.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}
export const balance = (fee: SchoolData["fees"][number]) =>
  Math.max(0, fee.amount - fee.payments.reduce((sum, p) => sum + p.amount, 0));
