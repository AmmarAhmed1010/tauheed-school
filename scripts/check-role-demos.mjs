const password = process.env.SCHOOL_DEMO_TEST_PASSWORD;
if (!password) throw Error("Set SCHOOL_DEMO_TEST_PASSWORD for this check.");
const roles = ["Management", "Principal", "IT", "Teacher", "Student"];
async function check(origin, role) {
  const jar = new Map();
  async function call(path, method = "GET", body) {
    const res = await fetch(origin + "/api/school/" + path, {
      method, headers: {
        ...(jar.size ? { Cookie: [...jar].map(([k, v]) => k + "=" + v).join("; ") } : {}),
        ...(method !== "GET" ? { Origin: origin } : {}),
        ...(body ? { "Content-Type": "application/json" } : {}),
      }, ...(body ? { body: JSON.stringify(body) } : {}),
    });
    for (const cookie of res.headers.getSetCookie()) {
      const pair = cookie.split(";")[0], i = pair.indexOf("=");
      jar.set(pair.slice(0, i), pair.slice(i + 1));
    }
    if (!res.ok) throw Error(role + " " + path + " returned " + res.status);
    return res.json();
  }
  await call("session", "POST", { email: role.toLowerCase() + ".roles-demo@tauheed-school.example", password });
  const { account } = await call("session");
  if (account?.role !== role || account.state_id !== "role-demo") throw Error(role + " scope mismatch");
  const records = await call("data");
  if (!Array.isArray(records.data?.students)) throw Error(role + " data unavailable");
  console.log(origin, role, "verified in isolated demo");
}
const origin = process.argv[2] || "https://tauheed-school.vercel.app";
for (const role of roles) await check(origin, role);
