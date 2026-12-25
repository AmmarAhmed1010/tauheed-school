import { noticeTargetKinds, type RecordAction, type RecordCommand } from "./school-records-types.ts";
import { classRatingAreas, reportRatings } from "./student-report.ts";
import { normalizePhone, phoneRule } from "./phone.ts";

const actions: RecordAction[] = ["student.create", "student.update", "class.create", "class.update", "subject.save", "fees.issue", "fees.generate", "fee.pay", "fee.reverse", "attendance.save", "report.save", "report.publish",
  "result.save", "result.publish", "result.delete", "notice.audience"];
export function validateRecordCommand(value: unknown): RecordCommand {
  if (!value || typeof value !== "object") throw Error("Invalid record command.");
  const body = value as RecordCommand;
  if (!actions.includes(body.action) || !Number.isSafeInteger(body.revision) || body.revision < 0 ||
    !body.input || typeof body.input !== "object" || Array.isArray(body.input)) throw Error("Invalid record command.");
  const input = body.input;
  const allowed: Record<RecordAction, string[]> = {
    "student.create": ["id", "name", "classId", "roll", "guardian", "phone", "fatherName", "email", "note", "status", "monthlyFee", "admissionDate", "parentPassword"],
    "student.update": ["id", "name", "classId", "roll", "guardian", "phone", "fatherName", "email", "note", "status", "monthlyFee", "admissionDate", "parentPassword"],
    "class.create": ["id", "name", "branchId", "teacherId"], "class.update": ["id", "name", "branchId", "teacherId"],
    "subject.save": ["id", "name", "classId", "teacherId", "books"],
    "fees.issue": ["classId", "month", "amount"], "fees.generate": ["month", "classId"],
    "fee.pay": ["id", "requestId", "amount", "date", "reference"],
    "fee.reverse": ["paymentId", "requestId", "reason"],
    "report.publish": ["classId", "term"],
    "result.save": ["studentId", "term", "subject", "marksEarned", "totalMarks", "feedback"],
    "result.publish": ["studentId", "term"], "result.delete": ["studentId", "term", "subject"],
    "notice.audience": ["noticeId", "targets"],
    "attendance.save": ["classId", "date", "marks"],
    "report.save": ["studentId", "section", "subjectId", "rating", "ratings", "comment"],
  };
  if (Object.keys(input).some(key => !allowed[body.action].includes(key))) throw Error("Unexpected record fields.");
  function dateField(key: string) {
    text(key);
    const value = String(input[key]);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(value)) ||
      new Date(value).toISOString().slice(0, 10) !== value) throw Error("Choose a valid date.");
  }
  function text(key: string, required = true, max = 200) {
    const field = input[key];
    if ((!required && field === undefined) || (!required && field === "")) return;
    if (typeof field !== "string" || (required && !field.trim()) || field.length > max) throw Error(`Check the ${key} field.`);
  }
  if (body.action.startsWith("student.")) {
    for (const key of ["name", "classId", "roll", "guardian", "phone"]) text(key);
    // The parent/guardian number is the parent's login, so it is stored in one form.
    const phone = normalizePhone(input.phone);
    if (!phone) throw Error(phoneRule);
    input.phone = phone;
    if (input.parentPassword !== undefined && input.parentPassword !== "" && (typeof input.parentPassword !== "string" ||
      input.parentPassword.length < 6 || input.parentPassword.length > 128)) throw Error("Parent passwords need 6 to 128 characters.");
    for (const key of ["email", "fatherName"]) text(key, false);
    text("note", false, 2000);
    if (input.status !== undefined && !["Active", "Inactive"].includes(String(input.status))) throw Error("Choose a valid student status.");
    // A fully waived place may be zero, so the fee is checked apart from payments.
    if (body.action === "student.create" && (input.monthlyFee === undefined || input.admissionDate === undefined))
      throw Error("Enter the monthly fee and admission date.");
    if (input.monthlyFee !== undefined && (typeof input.monthlyFee !== "number" || !Number.isFinite(input.monthlyFee) ||
      input.monthlyFee < 0 || input.monthlyFee > 999999999999.99 ||
      Math.abs(input.monthlyFee * 100 - Math.round(input.monthlyFee * 100)) > .0001))
      throw Error("Enter a monthly fee in PKR with at most two decimal places.");
    if (input.admissionDate !== undefined) dateField("admissionDate");
  }
  if (body.action.startsWith("class.")) { text("name"); text("branchId"); text("teacherId", false); }
  if (body.action === "subject.save") { text("id", false); text("name"); text("classId"); text("teacherId"); text("books", false, 2000); }
  if (body.action.endsWith(".update") || body.action === "fee.pay") text("id");
  if (body.action.endsWith(".create") && input.id) throw Error("A new record cannot reuse an existing ID.");
  if (["fee.pay", "fees.issue"].includes(body.action)) {
    if (typeof input.amount !== "number" || !Number.isFinite(input.amount) || input.amount <= 0 || input.amount > 999999999999.99 ||
      Math.abs(input.amount * 100 - Math.round(input.amount * 100)) > .0001) throw Error("Enter a positive amount with at most two decimal places.");
  }
  if (body.action === "fees.issue") { text("classId"); text("month"); if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(String(input.month))) throw Error("Choose a valid month."); }
  if (["fee.pay", "attendance.save"].includes(body.action)) dateField("date");
  if (body.action === "fees.generate") {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(String(input.month))) throw Error("Choose a valid month.");
    text("classId", false);
  }
  if (body.action === "report.publish") {
    text("classId");
    if (!/^\d{4}-T[1-3]$/.test(String(input.term))) throw Error("Choose a valid term.");
  }
  if (body.action === "notice.audience") {
    text("noticeId");
    if (!Array.isArray(input.targets) || !input.targets.length) throw Error("Choose at least one audience.");
    if (input.targets.length > 200) throw Error("Too many audience entries.");
    for (const target of input.targets) {
      if (!target || typeof target !== "object") throw Error("Choose a valid audience.");
      const { kind, refId } = target as { kind?: unknown; refId?: unknown };
      if (typeof kind !== "string" || !(noticeTargetKinds as readonly string[]).includes(kind))
        throw Error("Choose a valid audience.");
      const named = ["class", "student", "teacher"].includes(kind);
      const reference = refId === undefined ? "" : refId;
      if (typeof reference !== "string" || reference.length > 200 || named === (reference.trim() === ""))
        throw Error("Choose who this notice is for.");
    }
  }
  if (body.action.startsWith("result.")) {
    text("studentId");
    if (!/^\d{4}-T[1-3]$/.test(String(input.term))) throw Error("Choose a valid term.");
    if (body.action !== "result.publish") text("subject", true, 120);
    if (body.action === "result.save") {
      const total = input.totalMarks, earned = input.marksEarned;
      if (typeof total !== "number" || !Number.isFinite(total) || total <= 0 || total > 9999
        || Math.abs(total * 100 - Math.round(total * 100)) > .0001) throw Error("Enter valid total marks.");
      if (typeof earned !== "number" || !Number.isFinite(earned) || earned < 0
        || Math.abs(earned * 100 - Math.round(earned * 100)) > .0001) throw Error("Enter valid marks earned.");
      if (earned > total) throw Error("Marks earned cannot exceed the total marks.");
      text("feedback", false, 2000);
    }
  }
  if (body.action === "fee.reverse") {
    text("paymentId"); text("reason", true, 500); text("requestId");
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(input.requestId))) throw Error("Invalid reversal request.");
  }
  if (body.action === "fee.pay") {
    text("reference", true, 300); text("requestId");
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(input.requestId))) throw Error("Invalid payment request.");
  }
  if (body.action === "attendance.save") {
    text("classId");
    if (!input.marks || typeof input.marks !== "object" || Array.isArray(input.marks) || Object.keys(input.marks).length > 5000 ||
      Object.entries(input.marks).some(([id, mark]) => !id || id.length > 200 || !["Present", "Late", "Absent", "Excused"].includes(String(mark))))
      throw Error("Check the attendance marks.");
  }
  if (body.action === "report.save") {
    text("studentId"); text("comment", false, 2000);
    const validRating = (value: unknown) => typeof value === "string" && (reportRatings as readonly string[]).includes(value);
    if (input.section === "subject") {
      text("subjectId");
      if (!validRating(input.rating) || input.ratings !== undefined) throw Error("Choose a valid subject rating.");
    } else if (input.section === "class") {
      if (!input.ratings || typeof input.ratings !== "object" || Array.isArray(input.ratings) || input.subjectId !== undefined || input.rating !== undefined)
        throw Error("Choose valid class ratings.");
      const entries = Object.entries(input.ratings);
      if (entries.some(([key, value]) => !classRatingAreas.some(([area]) => area === key) || !validRating(value)) || (!entries.length && !String(input.comment || "").trim()))
        throw Error("Choose valid class ratings or enter a comment.");
    } else throw Error("Choose a valid report section.");
  }
  return body;
}
