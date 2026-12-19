import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { findSchoolIdentity } from "./school-identity";
import type { SchoolData } from "./academic";

export type SchoolRole = "Management" | "Principal" | "IT" | "Teacher" | "Student";
export type Account = { role: SchoolRole; person_id: string | null; state_id?: "role-demo" };
type Session = { access_token: string; refresh_token: string; expires_in: number };

export function configured() {
  return !!(process.env.NEXT_PUBLIC_SUPABASE_URL &&
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY && process.env.SUPABASE_SERVICE_ROLE_KEY);
}
function base() {
  if (!configured()) throw Error("Supabase is not configured.");
  return process.env.NEXT_PUBLIC_SUPABASE_URL!.replace(/\/$/, "");
}
export async function database(path: string, init: RequestInit = {}) {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  const response = await fetch(base() + "/rest/v1/" + path, {
    ...init, cache: "no-store",
    headers: { apikey: key, ...(!key.startsWith("sb_secret_") ? { Authorization: `Bearer ${key}` } : {}),
      "Content-Type": "application/json", ...init.headers },
  });
  if (!response.ok) throw Error("Supabase database request failed.");
  const body = await response.text();
  return body ? JSON.parse(body) : null;
}
export async function adminAuth(path: string, init: RequestInit = {}) {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  const response = await fetch(base() + "/auth/v1/admin/" + path, {
    ...init, cache: "no-store", headers: { apikey: key,
      ...(!key.startsWith("sb_secret_") ? { Authorization: `Bearer ${key}` } : {}),
      "Content-Type": "application/json", ...init.headers },
  });
  if (!response.ok) throw Error("Supabase Auth request failed (" + response.status + ").");
  const body = await response.text();
  return body ? JSON.parse(body) : null;
}
async function auth(path: string, body?: unknown, token?: string) {
  return fetch(base() + "/auth/v1/" + path, {
    method: body ? "POST" : "GET", cache: "no-store",
    headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
}
export async function signIn(email: string, password: string): Promise<Session | null> {
  const res = await auth("token?grant_type=password", { email, password });
  return res.ok ? res.json() : null;
}
export async function updatePassword(token: string, password: string) {
  const response = await fetch(base() + "/auth/v1/user", {
    method: "PUT", cache: "no-store", headers: {
      apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      Authorization: "Bearer " + token, "Content-Type": "application/json",
    }, body: JSON.stringify({ password }),
  });
  if (!response.ok) throw Error("Password update failed.");
}
export function setSession(res: NextResponse, session: Session) {
  const common = { httpOnly: true, secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const, path: "/" };
  res.cookies.set("school-access", session.access_token, { ...common, maxAge: session.expires_in });
  res.cookies.set("school-refresh", session.refresh_token, { ...common, maxAge: 60 * 60 * 24 * 30 });
}
export function clearSession(res: NextResponse) {
  res.cookies.delete("school-access");
  res.cookies.delete("school-refresh");
}
export async function authenticate(req: NextRequest): Promise<{ account: Account; userId: string; email?: string; session?: Session } | null> {
  let token = req.cookies.get("school-access")?.value;
  let session: Session | undefined;
  let user = token ? await auth("user", undefined, token) : null;
  if (!user?.ok) {
    const refresh = req.cookies.get("school-refresh")?.value;
    if (!refresh) return null;
    const refreshed = await auth("token?grant_type=refresh_token", { refresh_token: refresh });
    if (!refreshed.ok) return null;
    session = await refreshed.json();
    token = session!.access_token;
    user = await auth("user", undefined, token);
  }
  if (!user?.ok) return null;
  const { id, email, email_confirmed_at, app_metadata } = await user.json();
  if (!id) return null;
  if (app_metadata?.school_demo_scope === "role-demo") {
    const role = app_metadata.school_demo_role as SchoolRole;
    const person_id = app_metadata.school_demo_person_id || null;
    if (!["Management", "Principal", "IT", "Teacher", "Student"].includes(role) ||
        (role === "Teacher" && person_id !== "t1") || (role === "Student" && person_id !== "s1")) return null;
    return { account: { role, person_id, state_id: "role-demo" }, userId: id, email, session };
  }
  const accountPath = `school_accounts?user_id=eq.${encodeURIComponent(id)}&select=role,person_id`;
  let rows = await database(accountPath);
  if (!rows[0] && email && email_confirmed_at) {
    const state = await database("school_state?id=eq.main&select=data");
    const data = state[0]?.data as SchoolData | undefined;
    const identity = data && findSchoolIdentity(data, email);
    if (identity) {
      const existing = await database(`school_accounts?role=eq.${identity.role}&person_id=eq.${encodeURIComponent(identity.person_id)}&select=user_id`);
      if (!existing.length) {
        await database("school_accounts?on_conflict=user_id", {
          method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=minimal" },
          body: JSON.stringify({ user_id: id, ...identity }),
        });
      }
      rows = await database(accountPath);
    }
  }
  if (!rows[0]) return null;
  return { account: rows[0], userId: id, email, session };
}
export function sameOrigin(req: NextRequest) {
  const origin = req.headers.get("origin");
  if (!origin) return false;
  try { return new URL(origin).host === req.headers.get("host"); } catch { return false; }
}
export function json(value: unknown, status = 200) {
  return NextResponse.json(value, { status, headers: { "Cache-Control": "no-store" } });
}
