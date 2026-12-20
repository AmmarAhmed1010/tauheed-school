// Populate missing Auth profile names for the explicitly provisioned accounts.
// Run without --apply to inspect the intended changes first.
import { readFile } from "node:fs/promises";

const accounts = JSON.parse(await readFile(new URL("../lib/provisioned-school-accounts.json", import.meta.url), "utf8"));
const credentials = Object.fromEntries((await readFile(new URL("../.env.school-accounts", import.meta.url), "utf8"))
  .split(/\r?\n/).filter(line => line && !line.startsWith("#") && line.includes("="))
  .map(line => { const i = line.indexOf("="); return [line.slice(0, i), line.slice(i + 1)]; }));
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const base = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
if (!key || !(key.startsWith("sb_publishable_") || (() => {
  try { return JSON.parse(Buffer.from(key.split(".")[1], "base64url").toString()).role === "anon"; } catch { return false; }
})())) throw Error("A public Supabase key is required.");
const url = new URL(base || "https://invalid.invalid");
if (url.protocol !== "https:" || !/^[a-z0-9]+\.supabase\.co$/.test(url.hostname) || url.pathname !== "/" || url.search || url.hash)
  throw Error("A valid Supabase project URL is required.");

for (const account of accounts) {
  try {
    const email = credentials[account.key + "_EMAIL"];
    const password = credentials[account.key + "_PASSWORD"];
    if (email?.toLowerCase() !== account.email || !password) throw Error("credentials do not match the provisioned account");
    const login = await fetch("https://tauheed-school.vercel.app/api/school/mobile-session", {
      method: "POST", redirect: "error", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password }),
    });
    if (!login.ok) throw Error(`school sign-in failed (${login.status})`);
    const session = await login.json();
    if (session.account?.role !== account.role || !session.session?.accessToken) throw Error("unexpected school account");
    const token = session.session.accessToken;
    const claims = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString("utf8"));
    if (claims.iss !== base + "/auth/v1" || claims.email?.toLowerCase() !== account.email) throw Error("Auth identity does not match");
    const headers = { apikey: key, Authorization: "Bearer " + token, "Content-Type": "application/json" };
    const profile = await fetch(base + "/auth/v1/user", { headers, redirect: "error" });
    if (!profile.ok) throw Error(`profile read failed (${profile.status})`);
    const user = await profile.json();
    if (user.email?.toLowerCase() !== account.email) throw Error("profile email does not match");
    const current = [user.user_metadata?.full_name, user.user_metadata?.name].find(value => typeof value === "string" && value.trim())?.trim();
    if (current && current !== account.name) throw Error("a different name is already saved; left unchanged");
    if (user.user_metadata?.full_name === account.name) { console.log(account.role + ": already named."); continue; }
    if (!process.argv.includes("--apply")) { console.log(account.role + ": name can be saved."); continue; }
    const update = await fetch(base + "/auth/v1/user", {
      method: "PUT", headers, redirect: "error", body: JSON.stringify({ data: { full_name: account.name } }),
    });
    if (!update.ok) throw Error(`profile update failed (${update.status})`);
    const saved = await update.json();
    if (saved.user_metadata?.full_name !== account.name) throw Error("profile name could not be verified");
    console.log(account.role + ": name saved and verified.");
  } catch (error) {
    console.error(account.role + ": " + (error instanceof Error ? error.message : "update failed"));
    process.exitCode = 1;
  }
}
