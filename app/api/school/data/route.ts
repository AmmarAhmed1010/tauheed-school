import { NextRequest, after } from "next/server";
import { authenticate, bearerToken, configured, json, sameOrigin, setSession } from "@/lib/supabase-server";
import { applySchool, viewSchool } from "@/lib/school-hosted";
import { flushPush } from "@/lib/push-send";
import { readWorkspace, commitWorkspace } from "@/lib/school-repository";
import { relaySchool, shouldRelaySchool } from "@/lib/school-dev-relay";
import { normalizePhone, phoneRule } from "@/lib/phone";
import { ensureParentLogin, ensureTeacherLogin } from "@/lib/school-logins";
import type { SchoolData } from "@/lib/academic";

// A teacher's number is their login, so a new teacher, or a changed number, must
// be a Pakistani mobile. Older records keep what they have until edited.
function teacherNumbers(before: SchoolData, after: SchoolData) {
  const changed: SchoolData["teachers"] = [];
  for (const teacher of after.teachers) {
    const old = before.teachers.find(t => t.id === teacher.id);
    if (old && old.phone === teacher.phone) continue;
    const phone = normalizePhone(teacher.phone);
    if (!phone) throw Error(`${teacher.name || "Teacher"}: ${phoneRule}`);
    teacher.phone = phone;
    if (teacher.status !== "Inactive") changed.push(teacher);
  }
  return changed;
}
// The same for a student's Parent/Guardian number, which signs the family in.
function studentNumbers(before: SchoolData, after: SchoolData) {
  const changed: { student: SchoolData["students"][number]; previous: string | null }[] = [];
  for (const student of after.students) {
    const old = before.students.find(s => s.id === student.id);
    if (old && old.phone === student.phone) continue;
    const phone = normalizePhone(student.phone);
    if (!phone) throw Error(`${student.name || "Student"}: ${phoneRule}`);
    student.phone = phone;
    if (student.status === "Active" && normalizePhone(old?.phone) !== phone) changed.push({ student, previous: old?.phone || null });
  }
  return changed;
}
export const dynamic = "force-dynamic";
export async function GET(req: NextRequest) {
  if (shouldRelaySchool(req)) return relaySchool(req, "data");
  if (!configured()) return json({ error: "Supabase is not configured." }, 503);
  try {
    const auth = await authenticate(req);
    if (!auth) return json({ error: "Sign in required." }, 401);
    const row = await readWorkspace("main");
    if (!row) return json({ error: "School workspace has not been initialized." }, 503);
    const res = json({ data: viewSchool(row.data, auth.account), revision: row.revision });
    if (auth.session) setSession(res, auth.session);
    return res;
  } catch { return json({ error: "Could not load school records." }, 503); }
}
export async function POST(req: NextRequest) {
  if (shouldRelaySchool(req)) return relaySchool(req, "data");
  if (!configured() || (!bearerToken(req) && !sameOrigin(req))) return json({ error: "Request denied." }, 403);
  try {
    const auth = await authenticate(req);
    if (!auth) return json({ error: "Sign in required." }, 401);
    const body = await req.json();
    const stateId = "main" as const;
    const row = await readWorkspace(stateId);
    if (!row) return json({ error: "School workspace has not been initialized." }, 503);
    if (body.revision !== row.revision)
      return json({ error: "Records changed in another session. Reload and try again." }, 409);
    const data = applySchool(row.data, auth.account, body.data);
    const teachers = ["Management", "IT"].includes(auth.account.role) ? teacherNumbers(row.data, data) : [];
    const students = ["Management", "IT"].includes(auth.account.role) ? studentNumbers(row.data, data) : [];
    const updated = await commitWorkspace(stateId, row.revision, data, auth.userId);
    if ("conflict" in updated) return json({ error: "Records changed in another session. Reload and try again." }, 409);
    // Only the School Admin hands out logins; IT edits keep the number in step.
    const logins: { message: string; display?: string; password?: string; created?: boolean; linked?: boolean }[] = [];
    const passwords = body.loginPasswords && typeof body.loginPasswords === "object" ? body.loginPasswords as Record<string, unknown> : {};
    for (const teacher of teachers) {
      if (auth.account.role !== "Management") continue;
      try {
        const password = typeof passwords[teacher.id] === "string" ? passwords[teacher.id] as string : undefined;
        const login = await ensureTeacherLogin({ teacherId: teacher.id, name: teacher.name, phone: teacher.phone, password });
        if (login) logins.push(login);
      } catch (error) {
        logins.push({ message: error instanceof Error && error.name === "LoginError" ? error.message
          : `${teacher.name} was saved, but the login could not be created. Create it from Accounts.` });
      }
    }
    for (const { student, previous } of students) {
      if (auth.account.role !== "Management") continue;
      try {
        const password = typeof passwords[student.id] === "string" ? passwords[student.id] as string : undefined;
        const login = await ensureParentLogin({ studentId: student.id, guardian: student.guardian, phone: student.phone, previousPhone: previous, password });
        if (login) logins.push(login);
      } catch (error) {
        logins.push({ message: error instanceof Error && error.name === "LoginError" ? error.message
          : `${student.name} was saved, but the parent login could not be created. Create it from Accounts.` });
      }
    }
    // The snapshot path writes attendance and notices too, so it drains the
    // outbox for the same reason the records path does.
    after(() => flushPush());
    const res = json({ data: viewSchool(updated.data, auth.account), revision: updated.revision, logins });
    if (auth.session) setSession(res, auth.session);
    return res;
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "Could not save records." }, 400);
  }
}
