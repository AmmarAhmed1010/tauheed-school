// Runs only on the production Vercel build when explicitly enabled.
// Existing accounts and passwords are never changed.
if (process.env.VERCEL_ENV !== "production" ||
    process.env.SCHOOL_SEED_DEMO !== "true" ||
    !process.env.SCHOOL_DEMO_PASSWORD) {
  console.log("Demo account bootstrap skipped.");
  process.exit(0);
}
const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw Error("Supabase server configuration is missing.");
const email = "management.demo@tauheed-school.example";
const headers = { apikey: key, "Content-Type": "application/json" };
async function request(path, options = {}) {
  const res = await fetch(url + path, { ...options, headers: { ...headers, ...options.headers } });
  if (!res.ok) throw Error(`Supabase ${path.split("?")[0]} returned ${res.status}.`);
  const body = await res.text();
  return body ? JSON.parse(body) : null;
}
await request("/rest/v1/school_accounts?select=user_id&limit=1");
const publicKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (!publicKey) throw Error("Supabase publishable key is missing.");
const settings = await fetch(url + "/auth/v1/settings", { headers: { apikey: publicKey } });
if (!settings.ok) throw Error(`Supabase public key check returned ${settings.status}.`);
const created = await request("/auth/v1/admin/users", {
  method: "POST",
  body: JSON.stringify({ email, password: process.env.SCHOOL_DEMO_PASSWORD,
    email_confirm: true, app_metadata: { school_demo_bootstrap: "tauheed-v1" } })
}).catch(async () => {
  // A previous build may already have created the dedicated demo account.
  const list = await request("/auth/v1/admin/users?page=1&per_page=1000");
  const user = list.users?.find(u => u.email === email &&
    u.app_metadata?.school_demo_bootstrap === "tauheed-v1");
  if (!user) throw Error("Could not create or identify the dedicated demo account.");
  return user;
});
const user = created.user || created;
if (!user.id || user.email !== email) throw Error("Unexpected demo account response.");
await request("/rest/v1/school_accounts?on_conflict=user_id", {
  method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=minimal" },
  body: JSON.stringify({ user_id: user.id, role: "Management", person_id: null })
});
console.log("Dedicated demo management account is ready.");
