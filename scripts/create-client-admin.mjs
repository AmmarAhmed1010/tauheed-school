import { readFile, writeFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";
if (!process.argv.includes("--create-and-revoke-bootstrap"))
  throw Error("Pass --create-and-revoke-bootstrap to perform the handover.");
const parse = text => Object.fromEntries(text.split(/\r?\n/).filter(Boolean)
  .map(line => [line.slice(0, line.indexOf("=")), line.slice(line.indexOf("=") + 1)]));
const old = parse(await readFile(".env.demo-login", "utf8"));
let client;
try { client = parse(await readFile(".env.client-admin", "utf8")); }
catch (e) {
  if (e.code !== "ENOENT") throw e;
  client = { CLIENT_ADMIN_EMAIL: "admin@tauheed-school.example", CLIENT_ADMIN_PASSWORD: randomBytes(32).toString("base64url") };
  await writeFile(".env.client-admin", Object.entries(client).map(([k, v]) => k + "=" + v).join("\n"), { flag: "wx", mode: 0o600 });
}
const origin = "https://tauheed-school.vercel.app";
function browser() {
  const jar = new Map();
  return async (path, method = "GET", body) => {
    const res = await fetch(origin + "/api/school/" + path, { method, headers: {
      ...(jar.size ? { Cookie: [...jar].map(([k, v]) => k + "=" + v).join("; ") } : {}),
      ...(method !== "GET" ? { Origin: origin, "Content-Type": "application/json" } : {}),
    }, ...(body ? { body: JSON.stringify(body) } : {}) });
    for (const c of res.headers.getSetCookie()) {
      const p = c.split(";")[0], i = p.indexOf("="); jar.set(p.slice(0, i), p.slice(i + 1));
    }
    if (!res.ok) throw Object.assign(Error(path + " returned " + res.status), { status: res.status });
    return res.json();
  };
}
const newSession = browser();
let exists = false;
try {
  await newSession("session", "POST", { email: client.CLIENT_ADMIN_EMAIL, password: client.CLIENT_ADMIN_PASSWORD });
  exists = true;
} catch (e) { if (e.status !== 401) throw e; }
if (!exists) {
  const oldSession = browser();
  await oldSession("session", "POST", { email: old.TAUHEED_DEMO_EMAIL, password: old.TAUHEED_DEMO_PASSWORD });
  const current = await oldSession("session");
  if (current.account?.role !== "Management" || current.account.state_id) throw Error("Main management access required.");
  await oldSession("accounts", "POST", { email: client.CLIENT_ADMIN_EMAIL, password: client.CLIENT_ADMIN_PASSWORD, role: "Management" });
  await newSession("session", "POST", { email: client.CLIENT_ADMIN_EMAIL, password: client.CLIENT_ADMIN_PASSWORD });
}
const verified = await newSession("session");
if (verified.account?.role !== "Management" || verified.account.state_id) throw Error("Client admin verification failed.");
await newSession("data");
const list = await newSession("accounts");
const bootstrap = list.accounts.find(a => a.email?.toLowerCase() === old.TAUHEED_DEMO_EMAIL.toLowerCase());
if (bootstrap) {
  if (bootstrap.role !== "Management" || bootstrap.user_id === list.currentUserId) throw Error("Unexpected bootstrap account.");
  await newSession("accounts", "DELETE", { userId: bootstrap.user_id });
}
console.log("Client administrator verified. Bootstrap access revoked. Credentials saved in .env.client-admin.");
