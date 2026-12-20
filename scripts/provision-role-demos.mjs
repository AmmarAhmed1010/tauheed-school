// Run only during an explicitly enabled production build.
// Demo accounts are scoped to the separate role-demo state.
if (process.env.VERCEL_ENV !== "production" ||
    process.env.SCHOOL_PROVISION_DEMO_ROLES !== "true" ||
    !process.env.SCHOOL_DEMO_PASSWORD) {
  console.log("Role demo provisioning skipped.");
  process.exit(0);
}
const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw Error("Supabase server configuration is missing.");
async function request(path, options = {}) {
  const res = await fetch(url + path, { ...options, headers: {
    apikey: key, ...(!key.startsWith("sb_secret_") ? { Authorization: "Bearer " + key } : {}),
    "Content-Type": "application/json", ...options.headers,
  } });
  if (!res.ok) throw Error("Supabase " + path.split("?")[0] + " returned " + res.status);
  const body = await res.text();
  return body ? JSON.parse(body) : null;
}
const { createManagementSeed } = await import("../lib/management.ts");
const { populateDemo } = await import("../lib/demo-population.ts");
const { ensureAcademic } = await import("../lib/academic.ts");
const data = ensureAcademic(populateDemo(createManagementSeed()));
const teacher = data.teachers.find(t => t.id === "t1");
const student = data.students.find(s => s.id === "s1");
if (!teacher || !student) throw Error("Demo seed identities are missing.");
teacher.email = "teacher.roles-demo@tauheed-school.example";
student.email = "student.roles-demo@tauheed-school.example";
await request("/rest/v1/rpc/school_initialize_workspace", {
  method: "POST", body: JSON.stringify({ p_school: "role-demo", p_data: data }),
});
const state = await request("/rest/v1/rpc/school_read_workspace", {
  method: "POST", body: JSON.stringify({ p_school: "role-demo" }),
});
if (!state?.data.teachers.some(t => t.id === "t1" && t.status !== "Inactive") ||
    !state?.data.students.some(s => s.id === "s1" && s.status === "Active"))
  throw Error("Demo identities are unavailable in the isolated state.");
for (const [role, person_id] of [
  ["Management", null], ["IT", null], ["Teacher", "t1"], ["Parent", null],
]) {
  const email = role.toLowerCase() + ".roles-demo@tauheed-school.example";
  let user;
  try {
    const created = await request("/auth/v1/admin/users", { method: "POST", body: JSON.stringify({
      email, password: process.env.SCHOOL_DEMO_PASSWORD, email_confirm: true,
      app_metadata: { school_demo_scope: "role-demo", school_demo_provision: "tauheed-roles-v1",
        school_demo_role: role, school_demo_person_id: person_id },
    }) });
    user = created.user || created;
  } catch {
    for (let page = 1; page <= 100 && !user; page++) {
      const list = await request(`/auth/v1/admin/users?page=${page}&per_page=1000`);
      user = list.users?.find(u => u.email?.toLowerCase() === email);
      if (!list.users || list.users.length < 1000) break;
    }
    if (!user || user.app_metadata?.school_demo_provision !== "tauheed-roles-v1" ||
        user.app_metadata?.school_demo_scope !== "role-demo")
      throw Error("An existing account conflicts with the demo account.");
    await request("/auth/v1/admin/users/" + user.id, {
      method: "PUT", body: JSON.stringify({ password: process.env.SCHOOL_DEMO_PASSWORD,
        app_metadata: { school_demo_scope: "role-demo", school_demo_provision: "tauheed-roles-v1",
          school_demo_role: role, school_demo_person_id: person_id } }),
    });
  }
  if (!user?.id || user.email?.toLowerCase() !== email) throw Error("Unexpected Auth response.");
  // Never add these users to school_accounts, which grants access to the main school.
  const mapping = await request(`/rest/v1/school_accounts?user_id=eq.${user.id}&select=user_id`);
  if (mapping.length) throw Error("A demo account unexpectedly has a main-school mapping.");
}
console.log("Four isolated role demo accounts are ready.");
