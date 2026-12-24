import { NextRequest, after } from "next/server";
import { authenticate, bearerToken, configured, json, sameOrigin, setSession } from "@/lib/supabase-server";
import { applySchool, viewSchool } from "@/lib/school-hosted";
import { flushPush } from "@/lib/push-send";
import { readWorkspace, commitWorkspace } from "@/lib/school-repository";
import { relaySchool, shouldRelaySchool } from "@/lib/school-dev-relay";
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
    const updated = await commitWorkspace(stateId, row.revision, data, auth.userId);
    if ("conflict" in updated) return json({ error: "Records changed in another session. Reload and try again." }, 409);
    // The snapshot path writes attendance and notices too, so it drains the
    // outbox for the same reason the records path does.
    after(() => flushPush());
    const res = json({ data: viewSchool(updated.data, auth.account), revision: updated.revision });
    if (auth.session) setSession(res, auth.session);
    return res;
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "Could not save records." }, 400);
  }
}
