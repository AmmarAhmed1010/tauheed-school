import { NextRequest } from "next/server";
import { authenticate, configured, json, setSession } from "@/lib/supabase-server";
import { procedure, RecordServiceError } from "@/lib/school-records-server";

export const dynamic = "force-dynamic";

// The mobile app registers its Expo push token here after sign-in and gives it
// up on sign-out. A token belongs to the account that last signed in on that
// install, so signing in as somebody else moves it rather than adding a second.
const platforms = ["ios", "android", "web"];

function failure(error: unknown) {
  return error instanceof RecordServiceError ? json({ error: error.message }, error.status)
    : json({ error: "Could not reach the school record service." }, 503);
}

async function body(req: NextRequest) {
  try {
    const parsed = await req.json();
    return parsed && typeof parsed === "object" ? parsed as Record<string, unknown> : null;
  } catch { return null; }
}

export async function POST(req: NextRequest) {
  if (!configured()) return json({ error: "The school record service is unavailable." }, 503);
  try {
    const auth = await authenticate(req);
    if (!auth) return json({ error: "Sign in required." }, 401);
    const input = await body(req);
    const token = typeof input?.token === "string" ? input.token.trim() : "";
    const platform = typeof input?.platform === "string" ? input.platform : "";
    if (!token || token.length > 400) return json({ error: "Send a valid device token." }, 400);
    if (!platforms.includes(platform)) return json({ error: "Send a valid device platform." }, 400);
    const res = json(await procedure("school_register_push_device",
      { p_school: "main", p_user: auth.userId, p_token: token, p_platform: platform }));
    if (auth.session) setSession(res, auth.session);
    return res;
  } catch (error) { return failure(error); }
}

export async function DELETE(req: NextRequest) {
  if (!configured()) return json({ error: "The school record service is unavailable." }, 503);
  try {
    const auth = await authenticate(req);
    if (!auth) return json({ error: "Sign in required." }, 401);
    const input = await body(req);
    const token = typeof input?.token === "string" ? input.token.trim() : "";
    if (!token || token.length > 400) return json({ error: "Send a valid device token." }, 400);
    const res = json(await procedure("school_forget_push_device",
      { p_school: "main", p_user: auth.userId, p_token: token }));
    if (auth.session) setSession(res, auth.session);
    return res;
  } catch (error) { return failure(error); }
}
