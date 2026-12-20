import { NextRequest } from "next/server";
import { adminAuth, authenticate, configured, database, json, sameOrigin, setSession } from "@/lib/supabase-server";
import { relaySchool, shouldRelaySchool } from "@/lib/school-dev-relay";
import { readWorkspace, setParentChildren } from "@/lib/school-repository";
import { metadataAccountName } from "@/lib/school-account-names";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  if (shouldRelaySchool(req)) return relaySchool(req, "accounts");
  if (!configured() || !sameOrigin(req)) return json({ error: "Request denied." }, 403);
  try {
    const auth = await authenticate(req);
    if (!auth || auth.account.role !== "Management")
      return json({ error: "School management access required." }, 403);
    const { email, password, role, person_id, student_ids, name } = await req.json();
    if (typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
        email.length > 320 || typeof password !== "string" || password.length < 12 || password.length > 128 ||
        !["Management", "IT", "Teacher", "Parent"].includes(role) ||
        (name !== undefined && (typeof name !== "string" || !name.trim() || name.trim().length > 120 || /\p{Cc}/u.test(name))))
      return json({ error: "Enter a valid email, role and password of 12–128 characters." }, 400);
    const linked = role === "Teacher";
    if (role === "Parent") {
      const workspace = await readWorkspace("main");
      if (!validChildren(student_ids, workspace?.data.students))
        return json({ error: "Select valid active children." }, 400);
    }
    if (linked) {
      if (typeof person_id !== "string" || !person_id) return json({ error: "Select a school record." }, 400);
      const workspace = await readWorkspace("main");
      const people = workspace?.data.teachers;
      if (!people?.some((p: { id: string; status: string }) => p.id === person_id && p.status !== "Inactive"))
        return json({ error: "The selected school record is inactive or missing." }, 400);
      const existing = await database(`school_accounts?role=eq.${role}&person_id=eq.${encodeURIComponent(person_id)}&select=user_id`);
      if (existing.length) return json({ error: "This record already has an account." }, 409);
    }
    const created = await adminAuth("users", { method: "POST", body: JSON.stringify({
      email: email.trim().toLowerCase(), password, email_confirm: true,
      ...(name ? { user_metadata: { full_name: name.trim() } } : {}),
    }) });
    const user = created.user || created;
    if (!user.id) throw Error("Could not create account.");
    try {
      await database("school_accounts", { method: "POST", headers: { Prefer: "return=minimal" },
        body: JSON.stringify({ user_id: user.id, role, person_id: linked ? person_id : null,
          student_ids: role === "Parent" ? [...new Set(student_ids)] : [] }) });
      if (role === "Parent") await setParentChildren(user.id, [...new Set(student_ids as string[])]);
    } catch (e) {
      await database(`school_accounts?user_id=eq.${encodeURIComponent(user.id)}`, { method: "DELETE" });
      await adminAuth("users/" + encodeURIComponent(user.id), { method: "DELETE" });
      throw e;
    }
    const res = json({ ok: true }, 201);
    if (auth.session) setSession(res, auth.session);
    return res;
  } catch { return json({ error: "Account creation failed. The email may already be registered." }, 400); }
}

export async function GET(req: NextRequest) {
  if (shouldRelaySchool(req)) return relaySchool(req, "accounts");
  if (!configured()) return json({ error: "Request denied." }, 403);
  try {
    const auth = await authenticate(req);
    if (!auth || auth.account.role !== "Management")
      return json({ error: "School management access required." }, 403);
    const mappings = await database("school_accounts?select=user_id,role,person_id");
    const links: { user_id: string; student_id: string }[] = await database("parent_children?select=user_id,student_id");
    const accounts = [];
    for (const row of mappings) {
      const user = await adminAuth("users/" + encodeURIComponent(row.user_id));
      const identity = user.user || user;
      accounts.push({ ...row, student_ids: links.filter(l => l.user_id === row.user_id).map(l => l.student_id),
        email: identity.email || "", name: metadataAccountName(identity.user_metadata) || "" });
    }
    const res = json({ accounts, currentUserId: auth.userId });
    if (auth.session) setSession(res, auth.session);
    return res;
  } catch { return json({ error: "Could not load school accounts." }, 503); }
}

function validChildren(ids: unknown, students: { id: string; status: string }[] | undefined): ids is string[] {
  return Array.isArray(ids) && ids.length <= 100 &&
    ids.every(id => typeof id === "string" && students?.some(s => s.id === id && s.status === "Active"));
}

export async function PATCH(req: NextRequest) {
  if (shouldRelaySchool(req)) return relaySchool(req, "accounts");
  if (!configured() || !sameOrigin(req)) return json({ error: "Request denied." }, 403);
  try {
    const auth = await authenticate(req);
    if (!auth || auth.account.role !== "Management")
      return json({ error: "School Admin access required." }, 403);
    const { userId, student_ids } = await req.json();
    if (typeof userId !== "string" || !/^[0-9a-f-]{36}$/i.test(userId))
      return json({ error: "Choose a parent account." }, 400);
    const workspace = await readWorkspace("main");
    if (!validChildren(student_ids, workspace?.data.students))
      return json({ error: "Select valid active children." }, 400);
    await setParentChildren(userId, student_ids);
    const res = json({ ok: true });
    if (auth.session) setSession(res, auth.session);
    return res;
  } catch { return json({ error: "Could not update linked children." }, 400); }
}

export async function DELETE(req: NextRequest) {
  if (shouldRelaySchool(req)) return relaySchool(req, "accounts");
  if (!configured() || !sameOrigin(req)) return json({ error: "Request denied." }, 403);
  try {
    const auth = await authenticate(req);
    if (!auth || auth.account.role !== "Management")
      return json({ error: "School management access required." }, 403);
    const { userId } = await req.json();
    if (typeof userId !== "string" || !/^[0-9a-f-]{36}$/i.test(userId) || userId === auth.userId)
      return json({ error: "Choose another account." }, 400);
    const rows = await database(`school_accounts?user_id=eq.${encodeURIComponent(userId)}&select=user_id`);
    if (!rows.length) return json({ error: "Account not found." }, 404);
    await adminAuth("users/" + encodeURIComponent(userId), {
      method: "PUT", body: JSON.stringify({ ban_duration: "876000h" }),
    });
    await database(`school_accounts?user_id=eq.${encodeURIComponent(userId)}`, { method: "DELETE" });
    const res = json({ ok: true });
    if (auth.session) setSession(res, auth.session);
    return res;
  } catch { return json({ error: "Could not revoke account access." }, 400); }
}
