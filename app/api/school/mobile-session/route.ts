import { NextRequest } from "next/server";
import { authenticate, configured, json, refreshMobileSession, signIn } from "@/lib/supabase-server";
import { signInEmail } from "@/lib/school-logins";

// This endpoint returns bearer credentials only. It never sets browser cookies.
export const dynamic = "force-dynamic";
export async function POST(req: NextRequest) {
  if (!configured()) return json({ error: "Supabase is not configured." }, 503);
  try {
    const body = await req.json();
    let session;
    if (typeof body.refreshToken === "string" && body.refreshToken.length <= 4096) {
      session = await refreshMobileSession(body.refreshToken);
    } else if (typeof body.email === "string" && typeof body.password === "string" &&
      body.email.length <= 320 && body.password.length <= 128) {
      const address = await signInEmail(body.email);
      session = address ? await signIn(address, body.password) : null;
    } else return json({ error: "Enter valid sign-in details." }, 400);
    if (!session) return json({ error: "Sign-in failed. Check your credentials." }, 401);
    const identity = await authenticate(new NextRequest(req.url, {
      headers: { Authorization: `Bearer ${session.access_token}` }
    }));
    if (!identity) return json({ error: "This account has no school access." }, 403);
    return json({ session: { accessToken: session.access_token, refreshToken: session.refresh_token,
      expiresIn: session.expires_in }, account: identity.account });
  } catch { return json({ error: "Sign-in service unavailable." }, 503); }
}
