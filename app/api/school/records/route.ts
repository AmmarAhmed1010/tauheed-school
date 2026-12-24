import { NextRequest, after } from "next/server";
import { authenticate, bearerToken, configured, json, sameOrigin, setSession } from "@/lib/supabase-server";
import { relaySchool, shouldRelaySchool } from "@/lib/school-dev-relay";
import { queryRecords, RecordServiceError, writeRecords } from "@/lib/school-records-server";
import { flushPush } from "@/lib/push-send";
import type { RecordCommand, RecordKind, RecordParams } from "@/lib/school-records-types";
import { validateRecordCommand } from "@/lib/records-validation";
import { dashboardNotices } from "@/lib/dashboard-notifications";
import { today } from "@/lib/management";

export const dynamic = "force-dynamic";
const kinds: RecordKind[] = ["bootstrap", "notifications", "fee-summary", "students", "classes", "fees", "teachers", "student", "fee", "class", "class-students", "class-subjects", "class-timetable", "attendance", "student-report", "scan", "fee-collection", "student-fees", "photo", "report-publications", "published-report", "term-results", "notices", "notice-audience"];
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
    const result = await writeRecords(auth.account, auth.userId, body);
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
