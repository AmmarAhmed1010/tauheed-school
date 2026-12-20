// Create the three requested school accounts through the authenticated school API.
// Credentials are written only to the ignored local environment file.
import { readFile, writeFile } from "node:fs/promises";
import { randomBytes, randomUUID } from "node:crypto";

if (!process.argv.includes("--apply")) throw Error("Pass --apply to create school accounts.");
const origin = "https://tauheed-school.vercel.app";
const credentialsPath = ".env.school-accounts";
function parseEnv(text) {
  return Object.fromEntries(text.split(/\r?\n/).filter(line => line && !line.startsWith("#")).map(line => {
    const i = line.indexOf("=");
    return [line.slice(0, i), line.slice(i + 1)];
  }));
}
const owner = parseEnv(await readFile(".env.client-admin", "utf8"));
const people = [
  { key: "TEACHER", name: "Ahsan Malik", role: "Teacher", email: "ahsan.malik@tauheed-school.example" },
  { key: "PARENT", name: "Sana Iqbal", role: "Parent", email: "sana.iqbal@tauheed-school.example" },
  { key: "ADMIN", name: "Amina Farooq", role: "Management", email: "amina.farooq@tauheed-school.example" },
];
let secrets;
try { secrets = parseEnv(await readFile(credentialsPath, "utf8")); }
catch (e) {
  if (e.code !== "ENOENT") throw e;
  secrets = Object.fromEntries(people.map(p => [p.key + "_PASSWORD", randomBytes(24).toString("base64url")]));
  const lines = people.flatMap(p => [
    "# " + p.name + " · " + p.role, p.key + "_EMAIL=" + p.email, p.key + "_PASSWORD=" + secrets[p.key + "_PASSWORD"],
  ]);
  await writeFile(credentialsPath, lines.join("\n") + "\n", { flag: "wx", mode: 0o600 });
}
for (const p of people) if (!secrets[p.key + "_PASSWORD"] || secrets[p.key + "_PASSWORD"].length < 12)
  throw Error("Missing or invalid local password for " + p.role);
const cookies = new Map();
async function call(path, method = "GET", body, authenticated = true) {
  const response = await fetch(origin + "/api/school/" + path, {
    method, redirect: "error",
    headers: {
      ...(authenticated && cookies.size ? { Cookie: [...cookies].map(([k, v]) => k + "=" + v).join("; ") } : {}),
      ...(method !== "GET" ? { Origin: origin } : {}),
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (authenticated) for (const cookie of response.headers.getSetCookie()) {
    const pair = cookie.split(";")[0], i = pair.indexOf("=");
    cookies.set(pair.slice(0, i), pair.slice(i + 1));
  }
  const result = await response.json();
  if (!response.ok) throw Error(path + " (" + response.status + "): " + (result.error || "Request failed."));
  return result;
}
await call("session", "POST", {
  email: owner.CLIENT_ADMIN_EMAIL, password: owner.CLIENT_ADMIN_PASSWORD,
});
const session = await call("session");
if (session.account?.role !== "Management" || session.account.state_id) throw Error("Main school admin access required.");
const accounts = (await call("accounts")).accounts;
if (!Array.isArray(accounts)) throw Error("Cannot list school accounts.");
const state = await call("data");
if (!Array.isArray(state.data?.branches) || !Array.isArray(state.data?.teachers)) throw Error("Invalid school records.");
if (state.data.branches.length > 1) throw Error("Multiple school records exist. No changes made.");
const branch = state.data.branches[0];
if (!branch || !branch.active) throw Error("Initialize the single school record before provisioning accounts.");
const teacher = people[0];
let record = state.data.teachers.find(t => t.email?.toLowerCase() === teacher.email);
if (record && record.status !== "Active") throw Error("The teacher record is inactive.");
let changed = false;
if (!record) {
  record = { id: randomUUID(), name: teacher.name, subject: "", branchId: branch.id,
    email: teacher.email, phone: "", status: "Active", note: "" };
  state.data.teachers.push(record); changed = true;
}
if (changed) await call("data", "POST", state);
for (const p of people) {
  try {
    const existing = accounts.find(a => a.email?.toLowerCase() === p.email);
    if (existing && (existing.role !== p.role || (p.role === "Teacher" && existing.person_id !== record.id)))
      throw Error("An existing account has different access. It was left unchanged.");
    if (!existing) await call("accounts", "POST", { name: p.name, email: p.email, password: secrets[p.key + "_PASSWORD"],
      role: p.role, person_id: p.role === "Teacher" ? record.id : null, student_ids: [] });
    const login = await call("mobile-session", "POST", {
      email: p.email, password: secrets[p.key + "_PASSWORD"],
    }, false);
    if (login.account?.role !== p.role) throw Error("Sign-in returned an unexpected role.");
    console.log(p.role + ": created or already present; sign-in verified.");
  } catch (e) {
    console.error(p.role + ": " + e.message);
    process.exitCode = 1;
  }
}
