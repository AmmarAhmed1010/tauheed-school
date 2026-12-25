import "server-only";
import { adminAuth, database } from "./supabase-server";
import { setParentChildren } from "./school-repository";
import { defaultPassword, formatPhone, normalizePhone } from "./phone";

// Parents and teachers sign in with a mobile number. Supabase Auth still needs
// an email, so each number gets a private address that nobody receives mail at.
export const loginEmail = (phone: string) => `p${phone.replace(/^\+/, "")}@phone.tauheed-school.example`;
export const isLoginEmail = (email: string) => /^p923\d{9}@phone\.tauheed-school\.example$/i.test(email);

export type LoginRow = { user_id: string; phone: string | null; password: string | null; password_source: "default" | "admin" | "changed" };
export type LoginResult = { phone: string; display: string; password?: string; created: boolean; linked: boolean; message: string };

const enc = encodeURIComponent;
export async function loginByPhone(phone: string): Promise<LoginRow | null> {
  const rows = await database(`school_account_logins?phone=eq.${enc(phone)}&select=user_id,phone,password,password_source`);
  return rows[0] || null;
}
export async function loginByUser(userId: string): Promise<LoginRow | null> {
  const rows = await database(`school_account_logins?user_id=eq.${enc(userId)}&select=user_id,phone,password,password_source`);
  return rows[0] || null;
}
async function saveLogin(userId: string, patch: Partial<Omit<LoginRow, "user_id">>) {
  await database("school_account_logins?on_conflict=user_id", {
    method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify({ user_id: userId, ...patch, updated_at: new Date().toISOString() }),
  });
}
async function accountRole(userId: string): Promise<{ role: string; person_id: string | null } | null> {
  const rows = await database(`school_accounts?user_id=eq.${enc(userId)}&select=role,person_id`);
  return rows[0] || null;
}

// Turns what was typed in the sign-in box into the email Supabase signs in with.
export async function signInEmail(identifier: string): Promise<string | null> {
  const typed = identifier.trim();
  if (typed.includes("@")) return typed.toLowerCase();
  const phone = normalizePhone(typed);
  if (!phone) return null;
  const login = await loginByPhone(phone);
  if (!login) return null;
  const user = await adminAuth("users/" + enc(login.user_id));
  return (user.user || user).email || null;
}

function checkPassword(password: string | undefined) {
  if (password === undefined || password === "") return;
  if (typeof password !== "string" || password.length < 6 || password.length > 128)
    throw new LoginError("Passwords need 6 to 128 characters.");
}
export class LoginError extends Error { name = "LoginError"; }

export async function createLoginAccount({ role, name, phone, password, personId, studentIds }: {
  role: "Parent" | "Teacher" | "Management" | "IT"; name: string; phone: string; password?: string;
  personId?: string | null; studentIds?: string[];
}): Promise<{ userId: string; password: string; source: "default" | "admin" }> {
  checkPassword(password);
  if (await loginByPhone(phone)) throw new LoginError(`${formatPhone(phone)} already has a school login.`);
  const chosen = password || defaultPassword(name);
  const created = await adminAuth("users", { method: "POST", body: JSON.stringify({
    email: loginEmail(phone), password: chosen, email_confirm: true, user_metadata: { full_name: name.trim().slice(0, 120) },
  }) });
  const user = created.user || created;
  if (!user.id) throw Error("Could not create the login.");
  try {
    await database("school_accounts", { method: "POST", headers: { Prefer: "return=minimal" },
      body: JSON.stringify({ user_id: user.id, role, person_id: role === "Teacher" ? personId : null,
        student_ids: role === "Parent" ? [...new Set(studentIds || [])] : [] }) });
    if (role === "Parent") await setParentChildren(user.id, [...new Set(studentIds || [])]);
    await saveLogin(user.id, { phone, password: chosen, password_source: password ? "admin" : "default" });
  } catch (error) {
    await database(`school_account_logins?user_id=eq.${enc(user.id)}`, { method: "DELETE" }).catch(() => {});
    await database(`school_accounts?user_id=eq.${enc(user.id)}`, { method: "DELETE" }).catch(() => {});
    await adminAuth("users/" + enc(user.id), { method: "DELETE" }).catch(() => {});
    throw error;
  }
  return { userId: user.id, password: chosen, source: password ? "admin" : "default" };
}

async function linkedChildren(userId: string): Promise<string[]> {
  const rows: { student_id: string }[] = await database(`parent_children?user_id=eq.${enc(userId)}&select=student_id`);
  return rows.map(row => row.student_id);
}

// A student's parent/guardian number is the parent's login. The same number on
// a second student links that child to the existing parent, which is how
// siblings share one account. A changed number moves the child to the parent
// who owns the new number.
export async function ensureParentLogin({ studentId, guardian, phone: raw, previousPhone, password }: {
  studentId: string; guardian: string; phone: string; previousPhone?: string | null; password?: string;
}): Promise<LoginResult | null> {
  const phone = normalizePhone(raw);
  if (!phone) return null;
  const display = formatPhone(phone);
  const previous = normalizePhone(previousPhone);
  if (previous && previous !== phone) {
    const old = await loginByPhone(previous);
    if (old && (await accountRole(old.user_id))?.role === "Parent") {
      const children = await linkedChildren(old.user_id);
      if (children.includes(studentId)) await setParentChildren(old.user_id, children.filter(id => id !== studentId));
    }
  }
  const existing = await loginByPhone(phone);
  if (existing) {
    const account = await accountRole(existing.user_id);
    if (account?.role !== "Parent")
      return { phone, display, created: false, linked: false,
        message: `${display} already signs in a ${account?.role === "Management" ? "School Admin" : account?.role || "school"} account, so no parent login was linked.` };
    const children = await linkedChildren(existing.user_id);
    if (!children.includes(studentId)) await setParentChildren(existing.user_id, [...children, studentId]);
    return { phone, display, created: false, linked: true,
      message: `Linked to the existing parent login ${display}.` };
  }
  const made = await createLoginAccount({ role: "Parent", name: guardian, phone, password, studentIds: [studentId] });
  return { phone, display, password: made.password, created: true, linked: true,
    message: `Parent login created: ${display}, password ${made.password}.` };
}

// A teacher's number is their login. A teacher who already has an account just
// has the number attached to it.
export async function ensureTeacherLogin({ teacherId, name, phone: raw, password }: {
  teacherId: string; name: string; phone: string; password?: string;
}): Promise<LoginResult | null> {
  const phone = normalizePhone(raw);
  if (!phone) return null;
  const display = formatPhone(phone);
  const owner = await loginByPhone(phone);
  const accounts: { user_id: string }[] = await database(`school_accounts?role=eq.Teacher&person_id=eq.${enc(teacherId)}&select=user_id`);
  const userId = accounts[0]?.user_id;
  if (userId) {
    if (owner && owner.user_id !== userId)
      return { phone, display, created: false, linked: false, message: `${display} already belongs to another login.` };
    if (!owner) {
      const login = await loginByUser(userId);
      await saveLogin(userId, { phone, ...(login ? {} : { password: null, password_source: "changed" as const }) });
    }
    return { phone, display, created: false, linked: true, message: `${name} signs in with ${display}.` };
  }
  if (owner) return { phone, display, created: false, linked: false, message: `${display} already belongs to another login.` };
  const made = await createLoginAccount({ role: "Teacher", name, phone, password, personId: teacherId });
  return { phone, display, password: made.password, created: true, linked: true,
    message: `Teacher login created: ${display}, password ${made.password}.` };
}

export async function setLoginPassword(userId: string, password: string, source: "default" | "admin") {
  checkPassword(password);
  await adminAuth("users/" + enc(userId), { method: "PUT", body: JSON.stringify({ password }) });
  await saveLogin(userId, { password, password_source: source });
}

// The person chose their own password, so the school no longer knows it.
export async function forgetPassword(userId: string) {
  await database(`school_account_logins?user_id=eq.${enc(userId)}`, { method: "PATCH",
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify({ password: null, password_source: "changed", updated_at: new Date().toISOString() }) });
}

export async function setLoginPhone(userId: string, raw: string | null) {
  if (raw === null || raw === "") {
    await database(`school_account_logins?user_id=eq.${enc(userId)}`, { method: "PATCH",
      headers: { Prefer: "return=minimal" }, body: JSON.stringify({ phone: null }) });
    return;
  }
  const phone = normalizePhone(raw);
  if (!phone) throw new LoginError("Enter a Pakistani mobile number, for example 0300-1234567.");
  const owner = await loginByPhone(phone);
  if (owner && owner.user_id !== userId) throw new LoginError(`${formatPhone(phone)} already belongs to another login.`);
  const login = await loginByUser(userId);
  await saveLogin(userId, { phone, ...(login ? {} : { password: null, password_source: "changed" as const }) });
}
