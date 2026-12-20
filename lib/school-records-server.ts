import "server-only";
import type { Account } from "./supabase-server";
import type { RecordCommand, RecordKind, RecordParams } from "./school-records-types";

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
    if (result.code === "P0001") throw new RecordServiceError(result.message);
    if (["22P02", "22007", "22008", "23502", "23503", "23505", "22003"].includes(result.code))
      throw new RecordServiceError("Check the record details and try again.");
    console.error("School record procedure failed:", name, result.code);
    throw new RecordServiceError("The school record service is unavailable. Please try again later.", 503);
  }
  return result;
}

function identity(account: Account) {
  if (!["Management", "IT", "Teacher"].includes(account.role)) throw new RecordServiceError("School access required.", 403);
  return { p_school: "main", p_role: account.role, p_person: account.person_id };
}

export async function queryRecords(account: Account, kind: RecordKind, params: RecordParams) {
  if (kind === "student-report") {
    if (!["Management", "Teacher"].includes(account.role)) throw new RecordServiceError("Report access required.", 403);
    return procedure("school_student_report", { ...identity(account), p_student: params.id || "" });
  }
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
  if (command.action !== "attendance.save" && account.role !== "Management") throw new RecordServiceError("School management access required.", 403);
  return procedure("school_write_records", { ...who, p_actor: actor, p_revision: command.revision, p_action: command.action, p_input: command.input });
}
