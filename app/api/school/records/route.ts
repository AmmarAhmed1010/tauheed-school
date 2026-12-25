import { NextRequest, after } from "next/server";
import { authenticate, bearerToken, configured, json, sameOrigin, setSession } from "@/lib/supabase-server";
import { relaySchool, shouldRelaySchool } from "@/lib/school-dev-relay";
import { procedure, queryRecords, RecordServiceError, writeRecords } from "@/lib/school-records-server";
import { database } from "@/lib/supabase-server";
import { ensureParentLogin, type LoginResult } from "@/lib/school-logins";
import { flushPush } from "@/lib/push-send";
import type { RecordCommand, RecordKind, RecordParams } from "@/lib/school-records-types";
import { validateRecordCommand } from "@/lib/records-validation";
import { dashboardNotices } from "@/lib/dashboard-notifications";
import { today } from "@/lib/management";

export const dynamic = "force-dynamic";
const kinds: RecordKind[] = ["family-feed", "bootstrap", "notifications", "fee-summary", "students", "classes", "fees", "teachers", "student", "fee", "class", "class-students", "class-subjects", "class-timetable", "attendance", "student-report", "scan", "fee-collection", "student-fees", "photo", "report-publications", "published-report", "term-results", "notices", "notice-audience"];
function failure(error: unknown) {
  return error instanceof RecordServiceError ? json({ error: error.message }, error.status)
    : json({ error: "Could not reach the school record service." }, 503);
}
export async function GET(req: NextRequest) {
  if (shouldRelaySchool(req)) {
    if (req.nextUrl.searchParams.get("kind") !== "notifications") return relaySchool(req, "records");
    try {
      // The development relay can read notices from the already role-filtered workspace.
      const upstream = await relaySchool(req, "data");
      if (!upstream.ok) return upstream;
      const body = await upstream.json();
      const res = json(dashboardNotices(body.data?.notices, undefined, today()));
      for (const cookie of upstream.headers.getSetCookie()) res.headers.append("Set-Cookie", cookie);
      return res;
    } catch { return json({ error: "Could not load notifications." }, 503); }
  }
  if (!configured()) return json({ error: "The school record service is unavailable." }, 503);
  try {
    const auth = await authenticate(req);
    if (!auth) return json({ error: "Sign in required." }, 401);
    const kind = req.nextUrl.searchParams.get("kind") as RecordKind;
    if (!kinds.includes(kind)) return json({ error: "Choose a valid record query." }, 400);
    const params: RecordParams = {};
    for (const key of ["q", "campus", "classId", "id", "month", "status", "date", "code", "term"]) {
      const value = req.nextUrl.searchParams.get(key)?.trim();
      if (value && value.length > (key === "q" ? 120 : 200)) return json({ error: "Search text is too long." }, 400);
      if (value) params[key] = value;
    }
    for (const key of ["offset", "limit"]) {
      const raw = req.nextUrl.searchParams.get(key);
      if (raw === null) continue;
      const value = Number(raw);
      if (!Number.isSafeInteger(value) || value < (key === "limit" ? 1 : 0) || value > (key === "limit" ? 20 : 1000000))
        return json({ error: "Choose a valid result page." }, 400);
      params[key] = value;
    }
    // The family feed is read for the signed-in account itself, so it is the one
    // query that needs the user id rather than the role and children alone.
    if (kind === "family-feed") {
      if (auth.account.role !== "Parent") return json({ error: "Family access required." }, 403);
      const res = json(await procedure("school_family_feed", { p_school: "main", p_user: auth.userId, p_limit: Number(params.limit) || 20 }));
      if (auth.session) setSession(res, auth.session);
      return res;
    }
    const res = json(await queryRecords(auth.account, kind, params));
    if (auth.session) setSession(res, auth.session);
    return res;
  } catch (error) { return failure(error); }
}
export async function POST(req: NextRequest) {
  if (shouldRelaySchool(req)) return relaySchool(req, "records");
  if (!configured() || (!bearerToken(req) && !sameOrigin(req))) return json({ error: "Request denied." }, 403);
  try {
    const auth = await authenticate(req);
    if (!auth) return json({ error: "Sign in required." }, 401);
    const text = await req.text();
    if (text.length > 250000) return json({ error: "This request is too large." }, 413);
    let body: RecordCommand;
    try { body = validateRecordCommand(JSON.parse(text)); }
    catch (error) { return json({ error: error instanceof Error ? error.message : "Invalid request." }, 400); }
    // The parent password is for the login, never for the student record.
    const student = body.action === "student.create" || body.action === "student.update";
    const parentPassword = student && typeof body.input.parentPassword === "string" ? body.input.parentPassword : undefined;
    if (student) delete body.input.parentPassword;
    const previous: { phone: string }[] = body.action === "student.update" && typeof body.input.id === "string" && auth.account.role === "Management"
      ? await database(`school_students?school_id=eq.main&id=eq.${encodeURIComponent(body.input.id)}&select=phone`).catch(() => []) : [];
    const result = await writeRecords(auth.account, auth.userId, body);
    if (student && !result.conflict && typeof result.id === "string") {
      // A new student, or a changed number, gives the family its login. The
      // student is already saved, so a login problem is reported, not raised.
      const changed = body.action === "student.create" || previous[0]?.phone !== body.input.phone;
      if (changed) {
        let login: LoginResult | { message: string } | null;
        try {
          login = await ensureParentLogin({ studentId: result.id, guardian: String(body.input.guardian), phone: String(body.input.phone),
            previousPhone: previous[0]?.phone, password: parentPassword });
        } catch (error) {
          console.error("Parent login failed:", error instanceof Error ? error.message : error);
          login = { message: error instanceof Error && error.name === "LoginError" ? error.message : "The student was saved, but the parent login could not be created. Create it from Accounts." };
        }
        result.login = login;
      }
    }
    if (result.conflict) return json({ error: "School records changed. Refresh this record before saving again.", conflict: true, revision: result.revision }, 409);
    // Marking a register or publishing a notice queues a message in the database.
    // Draining here, after the teacher has their answer, is what makes a push
    // arrive in seconds; the scheduled run is only there to retry failures.
    after(() => flushPush());
    const res = json(result);
    if (auth.session) setSession(res, auth.session);
    return res;
  } catch (error) { return failure(error); }
}
