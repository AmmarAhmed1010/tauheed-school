import { NextRequest } from "next/server";
import { authenticate, bearerToken, configured, json, sameOrigin, setSession, signIn, updatePassword } from "@/lib/supabase-server";
import { relaySchool, shouldRelaySchool } from "@/lib/school-dev-relay";
import { forgetPassword } from "@/lib/school-logins";
export const dynamic = "force-dynamic";
export async function POST(req: NextRequest) {
  if (shouldRelaySchool(req)) return relaySchool(req, "password");
  if (!configured() || (!bearerToken(req) && !sameOrigin(req))) return json({ error: "Request denied." }, 403);
  try {
    const auth = await authenticate(req);
    if (!auth?.email) return json({ error: "A school account is required." }, 403);
    const { currentPassword, newPassword } = await req.json();
    if (typeof currentPassword !== "string" || typeof newPassword !== "string" ||
        newPassword.length < 6 || newPassword.length > 128)
      return json({ error: "Use a new password of 6–128 characters." }, 400);
    const session = await signIn(auth.email, currentPassword);
    if (!session) return json({ error: "Current password is incorrect." }, 400);
    await updatePassword(session.access_token, newPassword);
    // The school's copy is now out of date, so the Accounts page stops showing it.
    await forgetPassword(auth.userId).catch(() => {});
    const res = json({ ok: true });
    setSession(res, session);
    return res;
  } catch { return json({ error: "Could not update the password." }, 400); }
}
