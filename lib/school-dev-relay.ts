import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { sameOrigin } from "./supabase-server";
import { metadataAccountName, provisionedAccountName } from "./school-account-names";

// Local development can use the deployed school's authenticated API.
const REMOTE = "https://tauheed-school.vercel.app";
export function shouldRelaySchool(req: NextRequest) {
  const host = req.headers.get("host")?.toLowerCase() || "";
  const local = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host);
  const noDirectConfig = !process.env.NEXT_PUBLIC_SUPABASE_URL &&
    !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY &&
    !process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!noDirectConfig) return false;
  return process.env.NODE_ENV === "development" && !process.env.VERCEL && local &&
    process.env.SCHOOL_API_ORIGIN === REMOTE;
}

// The upstream session endpoint has already authenticated this token. Use its
// profile claims only to label the returned account during local development.
function nameFromSessionToken(token: string | undefined) {
  try {
    const payload = token?.split(".")[1];
    if (!payload || payload.length > 16384 || !/^[A-Za-z0-9_-]+$/.test(payload)) return undefined;
    const claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    return metadataAccountName(claims.user_metadata);
  } catch { return undefined; }
}

export async function relaySchool(req: NextRequest, endpoint: "session" | "data" | "accounts" | "password" | "records" | "profile") {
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
        ...(["POST", "DELETE", "PATCH", "PUT"].includes(req.method) ? { "Content-Type": "application/json" } : {}),
      },
      ...(["POST", "DELETE", "PATCH", "PUT"].includes(req.method) ? { body: await req.text() } : {}),
    });
    if (endpoint === "profile" && response.status === 404)
      return NextResponse.json({ error: "Name editing requires the updated school service." }, { status: 503 });
    const setCookies = response.headers.getSetCookie();
    let body = await response.text();
    if ((endpoint === "session" || endpoint === "accounts") && req.method === "GET" && response.ok) {
      try {
        const data = JSON.parse(body);
        const refreshed = setCookies.find(cookie => cookie.startsWith("school-access="))?.split(";")[0].slice("school-access=".length);
        const name = nameFromSessionToken(refreshed ? decodeURIComponent(refreshed) : req.cookies.get("school-access")?.value);
        if (endpoint === "session" && data.account?.role && !data.account.name && name) {
          data.account.name = name; body = JSON.stringify(data);
        }
        if (endpoint === "accounts" && Array.isArray(data.accounts)) {
          // The older API omits profile names. The provisioned names were verified
          // against Auth, and the current account uses its authenticated token.
          for (const account of data.accounts) if (!account.name)
            account.name = (account.user_id === data.currentUserId ? name : undefined) ||
              provisionedAccountName(account.email, account.role) || "";
          body = JSON.stringify(data);
        }
      } catch { /* Preserve the upstream response if it cannot be enriched. */ }
    }
    const result = new NextResponse(body, {
      status: response.status,
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
    });
    // Preserve secure cookies on HTTPS deployments and scope them to this host.
    for (const cookie of setCookies) {
      if (/^school-(access|refresh)=/.test(cookie))
        result.headers.append("Set-Cookie", (process.env.NODE_ENV === "development"
          ? cookie.replace(/;\s*Secure\b/gi, "") : cookie).replace(/;\s*Domain=[^;]+/gi, ""));
    }
    return result;
  } catch {
    return NextResponse.json({ error: "The remote school service is unavailable." }, { status: 503 });
  }
}
