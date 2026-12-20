import { NextRequest } from "next/server";
import { authenticate, bearerToken, configured, json, sameOrigin, setSession, updateAccountName } from "@/lib/supabase-server";
import { relaySchool, shouldRelaySchool } from "@/lib/school-dev-relay";

export const dynamic = "force-dynamic";

export async function PUT(req: NextRequest) {
  if (shouldRelaySchool(req)) return relaySchool(req, "profile");
  if (!configured() || (!bearerToken(req) && !sameOrigin(req)))
    return json({ error: "Request denied." }, 403);
  try {
    const identity = await authenticate(req);
    if (!identity) return json({ error: "Sign in required." }, 401);
    const { name } = await req.json();
    if (typeof name !== "string" || !name.trim() || name.trim().length > 120 || /\p{Cc}/u.test(name))
      return json({ error: "Enter a name of up to 120 characters." }, 400);
    const token = identity.session?.access_token || bearerToken(req) || req.cookies.get("school-access")?.value;
    if (!token) return json({ error: "Sign in required." }, 401);
    const fullName = name.trim();
    await updateAccountName(token, fullName);
    const res = json({ name: fullName });
    if (identity.session) setSession(res, identity.session);
    return res;
  } catch { return json({ error: "Could not update your name. Please try again." }, 400); }
}
