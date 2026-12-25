import { NextRequest } from "next/server";
import { adminAuth, authenticate, bearerToken, configured, database, json, sameOrigin, setSession } from "@/lib/supabase-server";
import { relaySchool, shouldRelaySchool } from "@/lib/school-dev-relay";
import { readWorkspace, setParentChildren } from "@/lib/school-repository";
import { metadataAccountName } from "@/lib/school-account-names";
import { createLoginAccount, isLoginEmail, LoginError, setLoginPassword, setLoginPhone } from "@/lib/school-logins";
import { defaultPassword, formatPhone, normalizePhone, phoneRule } from "@/lib/phone";
export const dynamic = "force-dynamic";

const roles = ["Management", "IT", "Teacher", "Parent"];
const enc = encodeURIComponent;
async function management(req: NextRequest) {
  const auth = await authenticate(req);
  return auth && auth.account.role === "Management" ? auth : null;
}
function done(value: unknown, auth: { session?: Parameters<typeof setSession>[1] }, status = 200) {
  const res = json(value, status);
  if (auth.session) setSession(res, auth.session);
  return res;
}
function failure(error: unknown, fallback: string) {
  return json({ error: error instanceof LoginError ? error.message : fallback }, 400);
}
function validChildren(ids: unknown, students: { id: string; status: string }[] | undefined): ids is string[] {
  return Array.isArray(ids) && ids.length <= 100 &&
    ids.every(id => typeof id === "string" && students?.some(s => s.id === id && s.status === "Active"));
}
const validName = (name: unknown): name is string =>
  typeof name === "string" && !!name.trim() && name.trim().length <= 120 && !/\p{Cc}/u.test(name);

// Every school login with what the School Admin needs to pass it on: the
// mobile number, and the password while the school still knows it.
export async function GET(req: NextRequest) {
  if (shouldRelaySchool(req)) return relaySchool(req, "accounts");
  if (!configured()) return json({ error: "Request denied." }, 403);
  try {
    const auth = await management(req);
    if (!auth) return json({ error: "School management access required." }, 403);
    const [mappings, links, logins, listed] = await Promise.all([
      database("school_accounts?select=user_id,role,person_id") as Promise<{ user_id: string; role: string; person_id: string | null }[]>,
      database("parent_children?select=user_id,student_id") as Promise<{ user_id: string; student_id: string }[]>,
      database("school_account_logins?select=user_id,phone,password,password_source") as Promise<{ user_id: string; phone: string | null; password: string | null; password_source: string }[]>,
      adminAuth("users?per_page=1000"),
    ]);
    const users: { id: string; email?: string; user_metadata?: Record<string, unknown> }[] = listed.users || [];
    const accounts = mappings.map(row => {
      const identity = users.find(user => user.id === row.user_id);
      const login = logins.find(item => item.user_id === row.user_id);
      const email = identity?.email || "";
      return { user_id: row.user_id, role: row.role === "Principal" ? "Management" : row.role, person_id: row.person_id,
        student_ids: links.filter(link => link.user_id === row.user_id).map(link => link.student_id),
        name: metadataAccountName(identity?.user_metadata) || "", email: isLoginEmail(email) ? "" : email,
        phone: login?.phone ? formatPhone(login.phone) : "", password: login?.password || "",
        passwordSource: login?.password_source || "unknown" };
    }).sort((a, b) => (a.name || a.email).localeCompare(b.name || b.email));
    return done({ accounts, currentUserId: auth.userId }, auth);
  } catch { return json({ error: "Could not load school accounts." }, 503); }
}

// Parents and teachers get a mobile-number login. Staff accounts may use a
// mobile number or an email.
export async function POST(req: NextRequest) {
  if (shouldRelaySchool(req)) return relaySchool(req, "accounts");
  if (!configured() || (!bearerToken(req) && !sameOrigin(req))) return json({ error: "Request denied." }, 403);
  try {
    const auth = await management(req);
    if (!auth) return json({ error: "School management access required." }, 403);
    const { email, phone: rawPhone, password, role, person_id, student_ids, name } = await req.json();
    if (!roles.includes(role) || !validName(name)) return json({ error: "Enter a name and choose a role." }, 400);
    if (password !== undefined && password !== "" && (typeof password !== "string" || password.length < 6 || password.length > 128))
      return json({ error: "Passwords need 6 to 128 characters." }, 400);
    const phone = rawPhone ? normalizePhone(rawPhone) : null;
    if (rawPhone && !phone) return json({ error: phoneRule }, 400);
    if (["Parent", "Teacher"].includes(role) && !phone) return json({ error: "Parents and teachers sign in with a mobile number. " + phoneRule }, 400);
    const workspace = await readWorkspace("main");
    if (role === "Parent" && !validChildren(student_ids, workspace?.data.students))
      return json({ error: "Select valid active children." }, 400);
    if (role === "Teacher") {
      if (typeof person_id !== "string" || !person_id) return json({ error: "Select the teacher's school record." }, 400);
      if (!workspace?.data.teachers.some((p: { id: string; status: string }) => p.id === person_id && p.status !== "Inactive"))
        return json({ error: "The selected school record is inactive or missing." }, 400);
      const existing = await database(`school_accounts?role=eq.Teacher&person_id=eq.${enc(person_id)}&select=user_id`);
      if (existing.length) return json({ error: "This teacher already has a login." }, 409);
    }
    if (phone) {
      const made = await createLoginAccount({ role, name: name.trim(), phone, password: password || undefined,
        personId: role === "Teacher" ? person_id : null, studentIds: role === "Parent" ? student_ids : [] });
      return done({ ok: true, phone: formatPhone(phone), password: made.password }, auth, 201);
    }
    if (typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 320)
      return json({ error: "Enter a mobile number or a valid email." }, 400);
    const chosen = password || defaultPassword(name);
    const created = await adminAuth("users", { method: "POST", body: JSON.stringify({
      email: email.trim().toLowerCase(), password: chosen, email_confirm: true, user_metadata: { full_name: name.trim() } }) });
    const user = created.user || created;
    if (!user.id) throw Error("Could not create account.");
    try {
      await database("school_accounts", { method: "POST", headers: { Prefer: "return=minimal" },
        body: JSON.stringify({ user_id: user.id, role, person_id: null, student_ids: [] }) });
      await database("school_account_logins", { method: "POST", headers: { Prefer: "return=minimal" },
        body: JSON.stringify({ user_id: user.id, phone: null, password: chosen, password_source: password ? "admin" : "default" }) });
    } catch (error) {
      await database(`school_accounts?user_id=eq.${enc(user.id)}`, { method: "DELETE" }).catch(() => {});
      await adminAuth("users/" + enc(user.id), { method: "DELETE" }).catch(() => {});
      throw error;
    }
    return done({ ok: true, email: email.trim().toLowerCase(), password: chosen }, auth, 201);
  } catch (error) { return failure(error, "Account creation failed. The number or email may already be registered."); }
}

// Change an account's linked children, its mobile number, or reset its password.
export async function PATCH(req: NextRequest) {
  if (shouldRelaySchool(req)) return relaySchool(req, "accounts");
  if (!configured() || (!bearerToken(req) && !sameOrigin(req))) return json({ error: "Request denied." }, 403);
  try {
    const auth = await management(req);
    if (!auth) return json({ error: "School Admin access required." }, 403);
    const body = await req.json();
    const { userId } = body;
    if (typeof userId !== "string" || !/^[0-9a-f-]{36}$/i.test(userId)) return json({ error: "Choose an account." }, 400);
    const rows: { role: string }[] = await database(`school_accounts?user_id=eq.${enc(userId)}&select=role`);
    if (!rows.length) return json({ error: "Account not found." }, 404);
    if (body.action === "reset-password") {
      const users = await adminAuth("users/" + enc(userId));
      const name = metadataAccountName((users.user || users).user_metadata) || "school";
      const custom = typeof body.password === "string" && body.password !== "" ? body.password : null;
      const password = custom || defaultPassword(name);
      await setLoginPassword(userId, password, custom ? "admin" : "default");
      return done({ ok: true, password }, auth);
    }
    if (body.action === "set-phone") {
      if (["Parent", "Teacher"].includes(rows[0].role) && !body.phone) return json({ error: "Parents and teachers need a mobile number." }, 400);
      await setLoginPhone(userId, typeof body.phone === "string" ? body.phone : null);
      return done({ ok: true }, auth);
    }
    if (rows[0].role !== "Parent") return json({ error: "Only parent accounts have linked children." }, 400);
    const workspace = await readWorkspace("main");
    if (!validChildren(body.student_ids, workspace?.data.students)) return json({ error: "Select valid active children." }, 400);
    await setParentChildren(userId, body.student_ids);
    return done({ ok: true }, auth);
  } catch (error) { return failure(error, "Could not update this account."); }
}

export async function DELETE(req: NextRequest) {
  if (shouldRelaySchool(req)) return relaySchool(req, "accounts");
  if (!configured() || (!bearerToken(req) && !sameOrigin(req))) return json({ error: "Request denied." }, 403);
  try {
    const auth = await management(req);
    if (!auth) return json({ error: "School management access required." }, 403);
    const { userId } = await req.json();
    if (typeof userId !== "string" || !/^[0-9a-f-]{36}$/i.test(userId) || userId === auth.userId)
      return json({ error: "Choose another account." }, 400);
    const rows = await database(`school_accounts?user_id=eq.${enc(userId)}&select=user_id`);
    if (!rows.length) return json({ error: "Account not found." }, 404);
    // A mobile login's private address is renamed, so the number can sign up again.
    const identity = await adminAuth("users/" + enc(userId));
    const phoneLogin = isLoginEmail((identity.user || identity).email || "");
    await adminAuth("users/" + enc(userId), { method: "PUT", body: JSON.stringify({ ban_duration: "876000h",
      ...(phoneLogin ? { email: `revoked.${userId}@phone.tauheed-school.example` } : {}) }) });
    await database(`school_accounts?user_id=eq.${enc(userId)}`, { method: "DELETE" });
    // The number is free again for a new login.
    await database(`school_account_logins?user_id=eq.${enc(userId)}`, { method: "DELETE" });
    return done({ ok: true }, auth);
  } catch { return json({ error: "Could not revoke account access." }, 400); }
}
