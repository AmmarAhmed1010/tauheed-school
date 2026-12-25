import { NextRequest } from "next/server";
import { authenticate, clearSession, configured, json, sameOrigin, setSession, signIn } from "@/lib/supabase-server";
import { relaySchool, shouldRelaySchool } from "@/lib/school-dev-relay";
import { signInEmail } from "@/lib/school-logins";
export const dynamic = "force-dynamic";
export async function GET(req: NextRequest) {
  if (shouldRelaySchool(req)) return relaySchool(req, "session");
  if (!configured()) return json({ error: "Supabase is not configured." }, 503);
  try {
    const auth = await authenticate(req);
    const res = json({ configured: true, account: auth?.account || null });
    if (auth?.session) setSession(res, auth.session);
    return res;
  } catch { return json({ error: "Could not reach Supabase." }, 503); }
}
export async function POST(req: NextRequest) {
  if (shouldRelaySchool(req)) return relaySchool(req, "session");
  if (!configured() || !sameOrigin(req)) return json({ error: "Request denied." }, 403);
  try {
    const { email, password } = await req.json();
    if (typeof email !== "string" || typeof password !== "string" || email.length > 320 || password.length > 128)
      return json({ error: "Enter your mobile number or email, and your password." }, 400);
    // Parents and teachers type a mobile number; staff may still use an email.
    const address = await signInEmail(email);
    const session = address ? await signIn(address, password) : null;
    if (!session) return json({ error: "Incorrect mobile number, email or password." }, 401);
    const res = json({ ok: true });
    setSession(res, session);
    return res;
  } catch { return json({ error: "Sign-in unavailable." }, 503); }
}
export async function DELETE(req: NextRequest) {
  if (shouldRelaySchool(req)) return relaySchool(req, "session");
  if (!sameOrigin(req)) return json({ error: "Request denied." }, 403);
  const res = json({ ok: true });
  clearSession(res);
  return res;
}
