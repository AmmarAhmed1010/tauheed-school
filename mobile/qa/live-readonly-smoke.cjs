// Read-only production smoke test. Never sends school record mutations.
// Requires the existing ignored .env.school-accounts file.
const fs = require("node:fs");
const path = require("node:path");
const env = Object.fromEntries(fs.readFileSync(path.resolve(__dirname, "../../.env.school-accounts"), "utf8")
  .split(/\r?\n/).filter(line => /^\w+=/.test(line)).map(line => {
    const split = line.indexOf("=");
    return [line.slice(0, split), line.slice(split + 1).replace(/^["']|["']$/g, "")];
  }));
const origin = "https://tauheed-school.vercel.app";
async function main() {
  let failures = 0;
  for (const [key, role] of [["TEACHER", "Teacher"], ["PARENT", "Parent"], ["ADMIN", "Management"]]) {
    try {
      const login = await fetch(origin + "/api/school/mobile-session", { method: "POST",
        headers: { "Content-Type": "application/json" }, body: JSON.stringify({
          email: env[key + "_EMAIL"], password: env[key + "_PASSWORD"]
        }) });
      const result = await login.json();
      if (!login.ok || result.account?.role !== role || !result.session?.accessToken) throw Error("login status " + login.status);
      const headers = { Authorization: "Bearer " + result.session.accessToken };
      const response = await fetch(origin + "/api/school/data", { headers });
      const snapshot = await response.json();
      if (!response.ok || !snapshot.data || !Number.isInteger(snapshot.revision)) throw Error("snapshot status " + response.status);
      const records = await fetch(origin + "/api/school/records?kind=bootstrap", { headers });
      let tokenName = false;
      try {
        const claims = JSON.parse(Buffer.from(result.session.accessToken.split(".")[1], "base64url").toString("utf8"));
        tokenName = !!claims.user_metadata?.full_name;
      } catch {}
      let report = "n/a";
      if (role !== "Parent") {
        const probe = await fetch(origin + "/api/school/records?kind=student-report&id=qa-readonly-nonexistent", { headers });
        const error = await probe.json().catch(() => ({}));
        report = probe.status + "/" + (error.error || "ok");
      }
      console.log(key + " login=" + login.status + " name=" + (result.account.name ? "present" : "missing") +
        " tokenName=" + (tokenName ? "present" : "missing") + " snapshot=" + response.status +
        " revision=" + snapshot.revision + " records=" + records.status + " report=" + report);
      if (role !== "Parent" && !records.ok) failures++;
    } catch (e) { failures++; console.error(key + " FAILED " + e.message); }
  }
  if (failures) process.exitCode = 1;
}
main().catch(e => { console.error(e.message); process.exitCode = 1; });
