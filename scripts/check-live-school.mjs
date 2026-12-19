import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";

// Uses the dedicated demo Management account. The optional write probe creates
// one draft notice and removes only that notice using the current revision.
const origin = process.argv.includes("--local") ? "http://localhost:3100" :
  process.argv.includes("--secondary") ? "https://school-demo-olive.vercel.app" : "https://tauheed-school.vercel.app";
let credentials;
try { credentials = await readFile(".env.client-admin", "utf8"); }
catch { credentials = await readFile(".env.demo-login", "utf8"); }
const env = Object.fromEntries(credentials
  .split(/\r?\n/).filter(line => line && !line.startsWith("#")).map(line => {
    const i = line.indexOf("=");
    return [line.slice(0, i), line.slice(i + 1)];
  }));
const cookies = new Map();
async function call(path, method = "GET", body) {
  const res = await fetch(origin + "/api/school/" + path, {
    method, headers: {
      ...(cookies.size ? { Cookie: [...cookies].map(([k, v]) => k + "=" + v).join("; ") } : {}),
      ...(method !== "GET" ? { Origin: origin } : {}),
      ...(body ? { "Content-Type": "application/json" } : {}),
    }, ...(body ? { body: JSON.stringify(body) } : {}),
  });
  for (const cookie of res.headers.getSetCookie()) {
    const pair = cookie.split(";")[0], i = pair.indexOf("=");
    cookies.set(pair.slice(0, i), pair.slice(i + 1));
  }
  if (!res.ok) throw Object.assign(Error(path + " returned " + res.status), { status: res.status });
  return res.json();
}
await call("session", "POST", {
  email: env.CLIENT_ADMIN_EMAIL || env.TAUHEED_DEMO_EMAIL,
  password: env.CLIENT_ADMIN_PASSWORD || env.TAUHEED_DEMO_PASSWORD,
});
const session = await call("session");
if (session.account?.role !== "Management") throw Error("Management access required.");
const accounts = await call("accounts");
if (!Array.isArray(accounts.accounts) || !accounts.currentUserId) throw Error("Account management unavailable.");
const state = await call("data");
const modules = ["teachers", "students", "classes", "registers", "requests", "notices", "events", "fees"];
for (const key of modules) if (!Array.isArray(state.data[key])) throw Error("Missing module: " + key);
console.log("Read modules:", modules.map(key => key + "=" + state.data[key].length).join(", "));
if (process.argv.includes("--write-probe")) {
  const id = randomUUID();
  try {
    state.data.notices.push({ id, title: "Temporary integration check", content: "Draft write verification",
      audience: "All staff", date: new Date().toISOString().slice(0, 10), status: "Draft" });
    await call("data", "POST", state);
    const saved = await call("data");
    if (!saved.data.notices.some(n => n.id === id)) throw Error("Draft was not persisted.");
    console.log("Draft write verified.");
  } finally {
    let removed = false;
    for (let attempt = 0; attempt < 5 && !removed; attempt++) {
      const latest = await call("data");
      if (!latest.data.notices.some(n => n.id === id)) { removed = true; break; }
      latest.data.notices = latest.data.notices.filter(n => n.id !== id);
      try { await call("data", "POST", latest); removed = true; }
      catch (e) { if (e.status !== 409) throw e; }
    }
    if (!removed) throw Error("Temporary draft needs cleanup: " + id);
    console.log("Temporary draft removed.");
  }
}
