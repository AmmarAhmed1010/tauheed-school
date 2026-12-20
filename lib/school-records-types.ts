import type { Branch, ClassRoom, Fee, Mark, Student } from "./management";

export type RecordRole = "Management" | "IT" | "Teacher";
export type RecordKind = "bootstrap" | "notifications" | "fee-summary" | "students" | "classes" | "fees" | "teachers" |
  "student" | "fee" | "class" | "class-students" | "class-subjects" | "class-timetable" | "attendance" | "student-report";
export type RecordAction = "student.create" | "student.update" | "class.create" | "class.update" | "subject.save" | "fees.issue" | "fee.pay" | "attendance.save" | "report.save";
export type RecordParams = Record<string, string | number>;
export type Bootstrap = { revision: number; branches: Branch[]; personName: string | null;
  summary: { students: number; classes: number; teachers: number; registers: number; pending: number } };
export type DashboardNotice = { id: string; title: string; content: string; date: string };
export type DashboardNotifications = { items: DashboardNotice[] };
export type SearchRecord = { id: string; name: string; roll?: string; classId?: string; className?: string; campusName?: string;
  branchId?: string; teacherName?: string; studentCount?: number; status?: string; studentId?: string;
  month?: string; amount?: number; paid?: number; balance?: number };
export type SearchPage = { items: SearchRecord[]; hasMore: boolean; revision: number };
export type StudentDetail = { record: Student; class: ClassRoom; revision: number };
export type FeeDetail = { record: Fee; student: Student; className: string; revision: number };
export type ClassDetail = { record: ClassRoom; studentCount: number; teacherName: string | null; revision: number };
export type ClassItem = { id: string; name?: string; teacherId?: string; teacherName?: string; books?: string;
  subject?: string; weekday?: number; start?: string; end?: string; room?: string };
export type ClassItems = { items: ClassItem[]; revision: number };
export type AttendanceData = { students: Pick<Student, "id" | "name" | "roll">[]; marks: Record<string, Mark>;
  saved: boolean; classId: string; date: string; revision: number };
export type FeeSummary = { issued: number; paid: number; balance: number; vouchers: number; revision: number };
export type RecordCommand = { revision: number; action: RecordAction; input: Record<string, unknown> };
export type CommandResult = { revision: number; id: string; created: number; replayed?: boolean };
