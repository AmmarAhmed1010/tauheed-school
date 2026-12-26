import type { Branch, ClassRoom, Fee, Mark, Student } from "./management";
import type { StudentReport } from "./student-report";

export type RecordRole = "Management" | "IT" | "Teacher";
export type RecordKind = "family-feed" | "bootstrap" | "notifications" | "fee-summary" | "students" | "classes" | "fees" | "teachers" |
  "student" | "fee" | "class" | "class-students" | "class-subjects" | "class-timetable" | "attendance" | "student-report" | "scan" | "fee-collection" | "student-fees" | "photo" |
  "report-publications" | "published-report" | "term-results" | "notices" | "notice-audience";
export type RecordAction = "student.create" | "student.update" | "class.create" | "class.update" | "subject.save" | "fees.issue" | "fees.generate" | "fee.pay" | "fee.reverse" | "attendance.save" | "report.save" | "report.publish" |
  "result.save" | "result.publish" | "result.delete" | "notice.audience";
export type RecordParams = Record<string, string | number>;
export type Bootstrap = { revision: number; branches: Branch[]; personName: string | null;
  summary: { students: number; classes: number; teachers: number; registers: number; pending: number } };
export type DashboardNotice = { id: string; title: string; content: string; date: string;
  audience?: string;
  // For a parent: which of their children this notice is about, so the portal can
  // show it on that child's record rather than in the family-wide list.
  studentIds?: string[] };
export type DashboardNotifications = { items: DashboardNotice[] };
export type FamilyFeedItem = DashboardNotice & { createdAt: string; tab?: string; kind?: string };
export type FamilyFeed = { items: FamilyFeedItem[] };
export type LoginNotice = { phone?: string; display?: string; password?: string; created?: boolean; linked?: boolean; message: string };
export type SearchRecord = { id: string; name: string; roll?: string; classId?: string; className?: string; campusName?: string;
  branchId?: string; teacherName?: string; studentCount?: number; status?: string; studentId?: string;
  month?: string; amount?: number; paid?: number; balance?: number; monthlyFee?: number | null; dueDate?: string | null };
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
export type Receipt = { number: string; paymentId: string; feeId: string; voucher: string; studentName: string; className: string; roll: string;
  month: string; amount: number; reference: string; date: string; recordedAt: string; cashier: string; balance: number; otherDues: number;
  schoolAddress?: string; schoolPhone?: string; schoolEmail?: string;
  // Saved on receipts from migration 019 onwards.
  campus?: string; studentCode?: string; fatherName?: string; guardian?: string; feeAmount?: number; paidBefore?: number; dueDate?: string | null };
export type FeeCollection = { otherDues: number; receipts: Receipt[]; reversals: string[] };
export type ReportPublication = { term: string; publishedAt: string; publisherName: string };
export type ReportPublications = { items: ReportPublication[]; canPublish: boolean; classId: string };
export type PublishedReport = ReportPublication & { record: StudentReport };
export type TermResultSubject = { subject: string; marksEarned: number; totalMarks: number;
  feedback: string; status: "Draft" | "Published"; version: number };
export type TermResult = { term: string; status: "Draft" | "Part published" | "Published";
  marksEarned: number; totalMarks: number; percentage: number | null; subjects: TermResultSubject[] };
export type TermResults = { studentId: string; studentName: string; roll: string;
  className: string; terms: TermResult[] };
export const noticeAudiences = ["whole_school", "all_families", "all_students", "all_staff"] as const;
export const noticeTargetKinds = [...noticeAudiences, "class", "student", "teacher"] as const;
export type NoticeTargetKind = typeof noticeTargetKinds[number];
export type NoticeTarget = { kind: NoticeTargetKind; refId: string; name?: string };
export type NoticeAudience = { noticeId: string; title: string; status: string; targets: NoticeTarget[] };
export type ScanResult = { kind: "student" | "fee"; id: string };
export type CommandResult = { revision: number; id: string; created: number; replayed?: boolean; receipt?: Receipt;
  missingFee?: number; login?: LoginNotice | null };
