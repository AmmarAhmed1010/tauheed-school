import { namedDemo } from "../lib/named-role-demo.ts";

// Explicit production operation. All records stay in the isolated role-demo workspace.
if (process.env.VERCEL_ENV !== "production" || !process.argv.includes("--provision")) {
  console.log("Named demo provisioning skipped.");
  process.exit(0);
}
const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const password = process.env.SCHOOL_NAMED_DEMO_PASSWORD;
if (!url || !key || !password || password.length < 8)
  throw Error("Production Supabase configuration and a demo password are required.");

async function request(path, options = {}) {
  const response = await fetch(url + path, {
    ...options, headers: {
      apikey: key, ...(!key.startsWith("sb_secret_") ? { Authorization: "Bearer " + key } : {}),
      "Content-Type": "application/json", ...options.headers,
    },
  });
  if (!response.ok) throw Error("Supabase request failed (" + response.status + ") for " + path.split("?")[0]);
  const body = await response.text();
  return body ? JSON.parse(body) : null;
}

const legacy = process.argv.includes("--legacy-state");
async function readDemo() {
  if (legacy) {
    const rows = await request("/rest/v1/school_state?id=eq.role-demo&select=revision,data");
    return rows[0];
  }
  return request("/rest/v1/rpc/school_read_workspace", {
    method: "POST", body: JSON.stringify({ p_school: "role-demo" }),
  });
}
async function saveDemo(row) {
  if (legacy) {
    const rows = await request("/rest/v1/school_state?id=eq.role-demo&revision=eq." + row.revision + "&select=revision", {
      method: "PATCH", headers: { Prefer: "return=representation" },
      body: JSON.stringify({ data: row.data, revision: row.revision + 1, updated_at: new Date().toISOString() }),
    });
    return rows.length > 0;
  }
  const result = await request("/rest/v1/rpc/school_commit_workspace", {
    method: "POST", body: JSON.stringify({ p_school: "role-demo", p_revision: row.revision, p_data: row.data, p_actor: null }),
  });
  return !result?.conflict;
}
let saved = false;
for (let attempt = 0; attempt < 3 && !saved; attempt++) {
  const row = await readDemo();
  const d = row?.data;
  if (!d || !Array.isArray(d.branches) || !Array.isArray(d.students) ||
      !Array.isArray(d.teachers) || !Array.isArray(d.classes) || !Array.isArray(d.subjects))
    throw Error("The isolated demo workspace is unavailable.");
  const branch = d.branches.find(b => b.id === "b1" && b.active) || d.branches.find(b => b.active);
  if (!branch) throw Error("The isolated demo workspace needs an active campus.");
  const teacher = namedDemo.accounts.find(a => a.role === "Teacher");
  const expected = [
    [d.teachers, { id: namedDemo.teacherId, name: teacher.name, branchId: branch.id, subject: "Mathematics",
      phone: "", email: teacher.email, status: "Active", note: "Fictional demo teacher" }],
    [d.classes, { id: namedDemo.classId, name: "Class 7 Demo", branchId: branch.id, teacherId: namedDemo.teacherId }],
    [d.subjects, { id: namedDemo.subjectId, name: "Mathematics", classId: namedDemo.classId,
      teacherId: namedDemo.teacherId, books: "Class 7 Mathematics" }],
    ...namedDemo.children.map(child => [d.students, { ...child, classId: namedDemo.classId, guardian: "Faisal Ahmed",
      fatherName: "Faisal Ahmed", phone: "", status: "Active", note: "Fictional demo student" }]),
  ];
  let changed = false;
  for (const [records, record] of expected) {
    const existing = records.find(r => r.id === record.id);
    if (existing) {
      if (existing.name !== record.name) throw Error("A named demo record ID is already in use.");
    } else {
      records.push(record);
      changed = true;
    }
  }
  saved = !changed || await saveDemo(row);
}
if (!saved) throw Error("The demo workspace changed concurrently. Retry provisioning.");

for (const account of namedDemo.accounts) {
  const metadata = { school_demo_scope: "role-demo", school_demo_provision: "tauheed-named-roles-v1",
    school_demo_role: account.role, school_demo_person_id: account.personId };
  let user;
  try {
    const created = await request("/auth/v1/admin/users", { method: "POST", body: JSON.stringify({
      email: account.email, password, email_confirm: true, user_metadata: { full_name: account.name }, app_metadata: metadata,
    }) });
    user = created.user || created;
  } catch {
    for (let page = 1; page <= 100 && !user; page++) {
      const list = await request("/auth/v1/admin/users?page=" + page + "&per_page=1000");
      user = list.users?.find(u => u.email?.toLowerCase() === account.email);
      if (!list.users || list.users.length < 1000) break;
    }
    if (!user || user.app_metadata?.school_demo_provision !== metadata.school_demo_provision ||
        user.app_metadata?.school_demo_scope !== "role-demo" || user.app_metadata?.school_demo_role !== account.role ||
        user.app_metadata?.school_demo_person_id !== account.personId)
      throw Error("An existing account conflicts with the named demo account.");
  }
  if (!user?.id || user.email?.toLowerCase() !== account.email) throw Error("Unexpected Auth response.");
  const mapping = await request("/rest/v1/school_accounts?user_id=eq." + encodeURIComponent(user.id) + "&select=user_id");
  if (mapping.length) throw Error("A demo account unexpectedly has a main-school mapping.");
}
console.log("Three named accounts are ready in the isolated role-demo workspace.");
