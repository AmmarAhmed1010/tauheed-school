import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { sameOrigin } from "./supabase-server";

// Development uses the deployed school's authenticated API when direct
// Supabase credentials are unavailable. Never relay from a deployed server.
const REMOTE = "https://tauheed-school.vercel.app";
export function shouldRelaySchool(req: NextRequest) {
  const host = req.headers.get("host")?.toLowerCase() || "";
  const local = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host);
  const noDirectConfig = !process.env.NEXT_PUBLIC_SUPABASE_URL &&
    !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY &&
    !process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!noDirectConfig) return false;
  if (process.env.NODE_ENV === "development" && !process.env.VERCEL && local) return true;
  // A secondary deployment can explicitly use the school's authenticated API.
  return process.env.SCHOOL_API_ORIGIN === REMOTE && host !== new URL(REMOTE).host;
}

export async function relaySchool(req: NextRequest, endpoint: "session" | "data" | "accounts" | "password" | "records") {
  if (req.method !== "GET" && !sameOrigin(req))
    return NextResponse.json({ error: "Request denied." }, { status: 403 });
  const cookies = ["school-access", "school-refresh"].flatMap(name => {
    const value = req.cookies.get(name)?.value;
    return value ? [name + "=" + value] : [];
  }).join("; ");
  try {
    const response = await fetch(`${REMOTE}/api/school/${endpoint}${req.nextUrl.search}`, {
      method: req.method, cache: "no-store", redirect: "error",
      headers: {
        ...(cookies ? { Cookie: cookies } : {}),
        ...(req.method !== "GET" ? { Origin: REMOTE } : {}),
        ...(["POST", "DELETE", "PATCH"].includes(req.method) ? { "Content-Type": "application/json" } : {}),
      },
      ...(["POST", "DELETE", "PATCH"].includes(req.method) ? { body: await req.text() } : {}),
    });
    const result = new NextResponse(await response.text(), {
      status: response.status,
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
    });
    // Preserve secure cookies on HTTPS deployments and scope them to this host.
    for (const cookie of response.headers.getSetCookie()) {
      if (/^school-(access|refresh)=/.test(cookie))
        result.headers.append("Set-Cookie", (process.env.NODE_ENV === "development"
          ? cookie.replace(/;\s*Secure\b/gi, "") : cookie).replace(/;\s*Domain=[^;]+/gi, ""));
    }
    return result;
  } catch {
    return NextResponse.json({ error: "The remote school service is unavailable." }, { status: 503 });
  }
}
