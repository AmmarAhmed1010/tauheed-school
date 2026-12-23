import "server-only";
import { database, type Account } from "./supabase-server";
import type { RecordCommand, RecordKind, RecordParams } from "./school-records-types";
import { dashboardNotices } from "./dashboard-notifications";
import { today, type Notice } from "./management";

export class RecordServiceError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

async function procedure(name: string, body: Record<string, unknown>) {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  const response = await fetch(process.env.NEXT_PUBLIC_SUPABASE_URL!.replace(/\/$/, "") + "/rest/v1/rpc/" + name, {
    method: "POST", cache: "no-store", headers: { apikey: key,
      ...(!key.startsWith("sb_secret_") ? { Authorization: `Bearer ${key}` } : {}), "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok) {
    if (result.code === "P0001") throw new RecordServiceError(result.message, result.message.startsWith("Photo changed.") ? 409 : 400);
    if (["22P02", "22007", "22008", "23502", "23503", "23505", "22003"].includes(result.code))
      throw new RecordServiceError("Check the record details and try again.");
    console.error("School record procedure failed:", name, result.code);
    throw new RecordServiceError("The school record service is unavailable. Please try again later.", 503);
  }
  return result;
}

// Monthly voucher generation. This runs from the scheduled route with no signed-in
// user, so it carries School Admin authority and no actor.
export async function generateMonthlyVouchers(forMonth: string) {
  return procedure("school_generate_vouchers",
    { p_school: "main", p_role: "Management", p_actor: null, p_month: forMonth }) as
    Promise<{ revision: number; id: string; created: number }>;
}

export async function saveStudentPhoto(account: Account, actor: string, student: string, image: string | null, version: string) {
  if (account.role !== "Management") throw new RecordServiceError("School management access required.", 403);
  return procedure("school_photo", { ...identity(account), p_student: student,
    p_image: image, p_remove: image === null, p_version: version, p_actor: actor });
}

function identity(account: Account) {
  if (!["Management", "IT", "Teacher"].includes(account.role)) throw new RecordServiceError("School access required.", 403);
  return { p_school: "main", p_role: account.role, p_person: account.person_id };
}

// Record queries a parent may run for a linked child. The database applies the
// child scope; this list only stops unsupported kinds before they reach it.
const parentKinds: RecordKind[] = ["student", "student-fees", "fee", "fee-collection",
  "report-publications", "published-report", "term-results"];

// Identity for school_query_records, which accepts Parent and carries the linked
// child scope. Every other procedure takes staff identity only.
function caller(account: Account) {
  if (!["Management", "IT", "Teacher", "Parent"].includes(account.role))
    throw new RecordServiceError("School access required.", 403);
  return { p_school: "main", p_role: account.role, p_person: account.person_id,
    p_children: account.role === "Parent" ? [...new Set(account.student_ids || [])] : [] };
}

export async function queryRecords(account: Account, kind: RecordKind, params: RecordParams) {
  if (account.role === "Parent") {
    if (!parentKinds.includes(kind)) throw new RecordServiceError("Family access required.", 403);
    return procedure("school_query_records", { ...caller(account), p_kind: kind, p_params: params });
  }
  if (kind === "scan") return procedure("school_scan_lookup", { ...identity(account), p_code: params.code || "" });
  if (kind === "fee-collection") {
    if (account.role !== "Management") throw new RecordServiceError("Voucher access required.", 403);
    return procedure("school_fee_collection", { p_school: "main", p_role: account.role, p_fee: params.id || "" });
  }
  if (kind === "photo") return procedure("school_photo", { ...identity(account), p_student: params.id || "" });
  if (kind === "student-fees") {
    if (account.role !== "Management") throw new RecordServiceError("Voucher access required.", 403);
    return procedure("school_student_fees", { p_school: "main", p_role: account.role, p_student: params.id || "" });
  }
  if (kind === "notifications") {
    if (account.role === "IT") return { items: [] };
    if (account.role !== "Management" && account.role !== "Teacher") throw new RecordServiceError("School access required.", 403);
    if (account.role === "Teacher") {
      const teachers = await database(`school_teachers?school_id=eq.main&id=eq.${encodeURIComponent(account.person_id || "")}&status=neq.Inactive&select=id`);
      if (!teachers.length) throw new RecordServiceError("Active teacher access required.", 403);
    }
    const day = today();
    const query = new URLSearchParams({ school_id: "eq.main", status: "eq.Published", date: `lte.${day}`,
      select: "id,title,content,audience,date,status", order: "date.desc,sort_index.asc", limit: "3" });
    if (account.role === "Teacher") query.set("audience", 'in.("All staff","Whole school")');
    const notices: Notice[] = await database("school_notices?" + query.toString());
    return dashboardNotices(notices, account.role, day);
  }
  if (kind === "student-report") {
    if (!["Management", "Teacher"].includes(account.role)) throw new RecordServiceError("Report access required.", 403);
    return procedure("school_student_report", { ...identity(account), p_student: params.id || "" });
  }
  if (["report-publications", "published-report"].includes(kind) && !["Management", "Teacher"].includes(account.role))
    throw new RecordServiceError("Report access required.", 403);
  // Term results replace the exam system, which teachers no longer take part in.
  if (kind === "term-results" && account.role !== "Management")
    throw new RecordServiceError("Result access required.", 403);
  if (["fees", "fee", "fee-summary", "teachers"].includes(kind) && account.role !== "Management")
    throw new RecordServiceError("School management access required.", 403);
  return procedure("school_query_records", { ...identity(account), p_kind: kind, p_params: params });
}

export async function writeRecords(account: Account, actor: string, command: RecordCommand) {
  const who = identity(account);
  if (command.action === "report.save") {
    if (account.role !== "Teacher") throw new RecordServiceError("Teacher access required.", 403);
    return procedure("school_save_student_report", { ...who, p_actor: actor, p_version: command.revision, p_input: command.input });
  }
  // The class teacher may publish their own class, so the database decides this
  // one rather than the School Admin check below.
  if (command.action === "report.publish") {
    if (!["Management", "Teacher"].includes(account.role)) throw new RecordServiceError("Report access required.", 403);
    return procedure("school_publish_reports", { ...who, p_actor: actor, p_input: command.input });
  }
  if (command.action.startsWith("result.")) {
    if (account.role !== "Management") throw new RecordServiceError("School management access required.", 403);
    return procedure("school_write_term_result", { p_school: "main", p_role: account.role, p_actor: actor,
      p_version: command.revision, p_action: command.action, p_input: command.input });
  }
  if (command.action !== "attendance.save" && account.role !== "Management") throw new RecordServiceError("School management access required.", 403);
  return procedure("school_write_records", { ...who, p_actor: actor, p_revision: command.revision, p_action: command.action,
    p_input: command.action === "fee.pay" ? { ...command.input, cashier: account.name || actor } : command.input });
}
