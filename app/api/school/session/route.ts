import { NextRequest } from "next/server";
import { authenticate, clearSession, configured, json, sameOrigin, setSession, signIn } from "@/lib/supabase-server";
export const dynamic = "force-dynamic";
export async function GET(req: NextRequest) {
  if (!configured()) return json({ configured: false, demoAllowed:
    process.env.NODE_ENV !== "production" && !process.env.VERCEL &&
    !process.env.NEXT_PUBLIC_SUPABASE_URL && !process.env.SUPABASE_SERVICE_ROLE_KEY });
  try {
    const auth = await authenticate(req);
    const res = json({ configured: true, account: auth?.account || null });
    if (auth?.session) setSession(res, auth.session);
    return res;
  } catch { return json({ error: "Could not reach Supabase." }, 503); }
}
export async function POST(req: NextRequest) {
  if (!configured() || !sameOrigin(req)) return json({ error: "Request denied." }, 403);
  try {
    const { email, password } = await req.json();
    if (typeof email !== "string" || typeof password !== "string" || email.length > 320 || password.length > 128)
      return json({ error: "Enter a valid email and password." }, 400);
    const session = await signIn(email, password);
    if (!session) return json({ error: "Invalid email or password." }, 401);
    const res = json({ ok: true });
    setSession(res, session);
    return res;
  } catch { return json({ error: "Sign-in unavailable." }, 503); }
}
export async function DELETE(req: NextRequest) {
  if (!sameOrigin(req)) return json({ error: "Request denied." }, 403);
  const res = json({ ok: true });
  clearSession(res);
  return res;
}
