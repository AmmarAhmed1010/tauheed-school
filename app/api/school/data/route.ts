import { NextRequest } from "next/server";
import { authenticate, database, configured, json, sameOrigin, setSession } from "@/lib/supabase-server";
import { applySchool, emptySchool, viewSchool } from "@/lib/school-hosted";
import { createManagementSeed } from "@/lib/management";
import { populateDemo } from "@/lib/demo-population";
import type { SchoolData } from "@/lib/academic";
import { relaySchool, useSchoolRelay } from "@/lib/school-dev-relay";
export const dynamic = "force-dynamic";
type Row = { revision: number; data: SchoolData };

async function readState(stateId: "main" | "role-demo"): Promise<Row> {
  let rows: Row[] = await database(`school_state?id=eq.${stateId}&select=revision,data`);
  if (!rows.length) {
    if (stateId !== "main") throw Error("Demo school data is unavailable.");
    const data = process.env.SCHOOL_SEED_DEMO === "true"
      ? populateDemo(createManagementSeed()) : emptySchool();
    await database("school_state?on_conflict=id", {
      method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=minimal" },
      body: JSON.stringify({ id: "main", revision: 0, data })
    });
    rows = await database("school_state?id=eq.main&select=revision,data");
  }
  if (!rows[0]) throw Error("School database is unavailable.");
  return rows[0];
}
export async function GET(req: NextRequest) {
  if (useSchoolRelay(req)) return relaySchool(req, "data");
  if (!configured()) return json({ error: "Supabase is not configured." }, 503);
  try {
    const auth = await authenticate(req);
    if (!auth) return json({ error: "Sign in required." }, 401);
    const row = await readState(auth.account.state_id || "main");
    const res = json({ data: viewSchool(row.data, auth.account), revision: row.revision });
    if (auth.session) setSession(res, auth.session);
    return res;
  } catch { return json({ error: "Could not load school records." }, 503); }
}
export async function POST(req: NextRequest) {
  if (useSchoolRelay(req)) return relaySchool(req, "data");
  if (!configured() || !sameOrigin(req)) return json({ error: "Request denied." }, 403);
  try {
    const auth = await authenticate(req);
    if (!auth) return json({ error: "Sign in required." }, 401);
    const body = await req.json();
    const stateId = auth.account.state_id || "main";
    const row = await readState(stateId);
    if (body.revision !== row.revision)
      return json({ error: "Records changed in another session. Reload and try again." }, 409);
    const data = applySchool(row.data, auth.account, body.data);
    const updated: Row[] = await database(
      `school_state?id=eq.${stateId}&revision=eq.${row.revision}&select=revision,data`, {
        method: "PATCH", headers: { Prefer: "return=representation" },
        body: JSON.stringify({ data, revision: row.revision + 1, updated_at: new Date().toISOString() })
      });
    if (!updated.length) return json({ error: "Records changed in another session. Reload and try again." }, 409);
    const res = json({ data: viewSchool(updated[0].data, auth.account), revision: updated[0].revision });
    if (auth.session) setSession(res, auth.session);
    return res;
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "Could not save records." }, 400);
  }
}
