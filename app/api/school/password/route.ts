import { NextRequest } from "next/server";
import { authenticate, configured, json, sameOrigin, setSession, signIn, updatePassword } from "@/lib/supabase-server";
import { relaySchool, shouldRelaySchool } from "@/lib/school-dev-relay";
export const dynamic = "force-dynamic";
export async function POST(req: NextRequest) {
  if (shouldRelaySchool(req)) return relaySchool(req, "password");
  if (!configured() || !sameOrigin(req)) return json({ error: "Request denied." }, 403);
  try {
    const auth = await authenticate(req);
    if (!auth?.email || auth.account.state_id) return json({ error: "A school account is required." }, 403);
    const { currentPassword, newPassword } = await req.json();
    if (typeof currentPassword !== "string" || typeof newPassword !== "string" ||
        newPassword.length < 12 || newPassword.length > 128)
      return json({ error: "Use a new password of 12–128 characters." }, 400);
    const session = await signIn(auth.email, currentPassword);
    if (!session) return json({ error: "Current password is incorrect." }, 400);
    await updatePassword(session.access_token, newPassword);
    const res = json({ ok: true });
    setSession(res, session);
    return res;
  } catch { return json({ error: "Could not update the password." }, 400); }
}
