// Local-only Supabase protocol adapter for end-to-end tests. No network calls are made.
// Run from the repository root with: node mobile/qa/local-supabase.cjs
const http = require("node:http");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

const root = path.resolve(__dirname, "../..");
require.extensions[".ts"] = (mod, file) => mod._compile(ts.transpileModule(
  fs.readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022 } }).outputText, file);
const { makeFixture } = require("../scripts/fixtures/domain.ts");
const password = "QaSchool123456!";
const ids = ["Management", "Teacher", "Parent", "IT", "OtherTeacher", "OtherParent"];
const users = new Map(ids.map((kind, index) => {
  const id = "00000000-0000-0000-0000-" + String(index + 1).padStart(12, "0");
  const name = ["Amina QA", "Ayesha QA", "Sana QA", "Imran QA", "Hamza QA", "Maryam QA"][index];
  return [id, { id, email: kind.toLowerCase() + "@qa.invalid", password, name, kind }];
}));
const refreshTokens = new Map();
const secret = crypto.randomBytes(32);
const sign = value => crypto.createHmac("sha256", secret).update(value).digest("base64url");
const publicUser = u => ({ id: u.id, email: u.email, email_confirmed_at: "2026-01-01T00:00:00Z",
  user_metadata: { full_name: u.name }, app_metadata: {} });
function session(u) {
  const payload = Buffer.from(JSON.stringify({ sub: u.id, exp: Math.floor(Date.now() / 1000) + 3600 })).toString("base64url");
  const unsigned = "eyJhbGciOiJIUzI1NiJ9." + payload;
  const refresh = crypto.randomBytes(32).toString("base64url");
  refreshTokens.set(refresh, u.id);
  return { access_token: unsigned + "." + sign(unsigned), refresh_token: refresh, expires_in: 3600, user: publicUser(u) };
}
function current(req) {
  const token = (req.headers.authorization || "").replace(/^Bearer /, "");
  const parts = token.split(".");
  if (parts.length !== 3 || sign(parts.slice(0, 2).join(".")) !== parts[2]) return null;
  try {
    const claims = JSON.parse(Buffer.from(parts[1], "base64url"));
    return claims.exp > Date.now() / 1000 ? users.get(claims.sub) : null;
  } catch { return null; }
}
const rpc = {
  school_read_workspace: ["p_school:text"],
  school_commit_workspace: ["p_school:text", "p_revision:bigint", "p_data:jsonb", "p_actor:uuid"],
  school_find_teacher: ["p_email:text"],
  school_set_parent_children: ["p_user:uuid", "p_students:text[]"],
  school_query_records: ["p_school:text", "p_role:text", "p_person:text", "p_kind:text", "p_params:jsonb", "p_children:text[]"],
  school_write_records: ["p_school:text", "p_role:text", "p_person:text", "p_actor:uuid", "p_revision:bigint", "p_action:text", "p_input:jsonb"],
  school_student_report: ["p_school:text", "p_role:text", "p_person:text", "p_student:text"],
  school_save_student_report: ["p_school:text", "p_role:text", "p_person:text", "p_actor:uuid", "p_version:bigint", "p_input:jsonb"],
  school_publish_reports: ["p_school:text", "p_role:text", "p_person:text", "p_actor:uuid", "p_input:jsonb"],
  school_write_term_result: ["p_school:text", "p_role:text", "p_actor:uuid", "p_version:bigint", "p_action:text", "p_input:jsonb"],
  school_notice_feed: ["p_school:text", "p_role:text", "p_person:text", "p_children:text[]", "p_limit:integer"],
  school_notice_audience: ["p_school:text", "p_role:text", "p_notice:text"],
  school_set_notice_audience: ["p_school:text", "p_role:text", "p_actor:uuid", "p_input:jsonb"],
  school_register_push_device: ["p_school:text", "p_user:uuid", "p_token:text", "p_platform:text"],
  school_forget_push_device: ["p_school:text", "p_user:uuid", "p_token:text"],
  school_push_due: ["p_school:text", "p_limit:integer"],
  school_push_settle: ["p_school:text", "p_ids:bigint[]", "p_error:text"],
  school_push_fail: ["p_school:text", "p_ids:bigint[]", "p_error:text"],
  school_forget_push_tokens: ["p_school:text", "p_tokens:text[]"],
  school_generate_vouchers: ["p_school:text", "p_role:text", "p_actor:uuid", "p_month:text"],
  school_fee_collection: ["p_school:text", "p_role:text", "p_fee:text"],
  school_student_fees: ["p_school:text", "p_role:text", "p_student:text"],
  school_scan_lookup: ["p_school:text", "p_role:text", "p_person:text", "p_code:text"],
  school_photo: ["p_school:text", "p_role:text", "p_person:text", "p_student:text", "p_image:text",
    "p_remove:boolean", "p_version:text", "p_actor:uuid"],
};
const tables = ["school_accounts", "parent_children", "school_teachers", "school_notices"];
const ident = s => {
  if (!/^[a-z_][a-z0-9_]*$/.test(s)) throw Error("Invalid identifier");
  return '"' + s + '"';
};
function send(res, status, body) {
  res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  res.end(body === undefined ? "" : JSON.stringify(body));
}
async function body(req) {
  let data = "";
  for await (const chunk of req) {
    data += chunk;
    if (data.length > 2_000_000) throw Error("Request too large");
  }
  return data ? JSON.parse(data) : {};
}
async function main() {
  const { PGlite } = await import("@electric-sql/pglite");
  const db = new PGlite();
  await db.exec("create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users(id uuid primary key);");
  for (const file of fs.readdirSync(path.join(root, "supabase/migrations")).filter(f => f.endsWith(".sql")).sort()) {
    await db.exec(fs.readFileSync(path.join(root, "supabase/migrations", file), "utf8"));
  }
  for (const u of users.values()) await db.query("insert into auth.users values ($1)", [u.id]);
  await db.query("select public.school_initialize_workspace('main',$1::jsonb)", [JSON.stringify(makeFixture("Management"))]);
  const links = [{ role: "Management" }, { role: "Teacher", person: "t1" },
    { role: "Parent", children: ["s1", "s2"] }, { role: "IT" },
    { role: "Teacher", person: "t2" }, { role: "Parent", children: ["s4"] }];
  for (const [i, u] of [...users.values()].entries()) {
    const link = links[i];
    await db.query("insert into public.school_accounts(user_id,role,person_id,student_ids) values ($1,$2,$3,$4)",
      [u.id, link.role, link.person || null, link.children || []]);
    if (link.children) await db.query("select public.school_set_parent_children($1,$2)", [u.id, link.children]);
  }
  const columns = {};
  for (const table of tables) {
    columns[table] = new Set((await db.query("select column_name from information_schema.columns where table_schema='public' and table_name=$1", [table])).rows.map(r => r.column_name));
  }
  function column(table, name) {
    if (!columns[table]?.has(name)) throw Error("Unknown column");
    return ident(name);
  }
  async function tableRequest(req, res, url, table) {
    if (!tables.includes(table)) return send(res, 404, { message: "Unknown table" });
    const values = [], where = [];
    const bind = value => { values.push(value); return "$" + values.length; };
    for (const [key, value] of url.searchParams) {
      if (["select", "order", "limit", "on_conflict"].includes(key)) continue;
      const col = column(table, key);
      if (value.startsWith("eq.")) where.push(col + "=" + bind(value.slice(3)));
      else if (value.startsWith("neq.")) where.push(col + "<>" + bind(value.slice(4)));
      else if (value.startsWith("lte.")) where.push(col + "<=" + bind(value.slice(4)));
      else if (value.startsWith("in.(") && value.endsWith(")")) {
        const list = JSON.parse("[" + value.slice(4, -1) + "]");
        where.push(col + "=any(" + bind(list) + "::text[])");
      } else throw Error("Unsupported filter");
    }
    const condition = where.length ? " where " + where.join(" and ") : "";
    if (req.method === "GET") {
      const select = url.searchParams.get("select") || "*";
      const fields = select === "*" ? "*" : select.split(",").map(s => column(table, s)).join(",");
      const order = url.searchParams.get("order");
      const sort = order ? " order by " + order.split(",").map(part => {
        const [name, direction] = part.split(".");
        return column(table, name) + (direction === "desc" ? " desc" : " asc");
      }).join(",") : "";
      const limit = url.searchParams.get("limit");
      const cap = limit && /^\d{1,4}$/.test(limit) ? " limit " + limit : "";
      return send(res, 200, (await db.query("select " + fields + " from public." + ident(table) + condition + sort + cap, values)).rows);
    }
    if (req.method === "DELETE") {
      if (!condition) throw Error("Unfiltered delete denied");
      await db.query("delete from public." + ident(table) + condition, values);
      return send(res, 200, null);
    }
    if (req.method === "POST") {
      const data = await body(req), keys = Object.keys(data);
      const names = keys.map(k => column(table, k)).join(",");
      const placeholders = keys.map(k => bind(data[k])).join(",");
      const ignore = (req.headers.prefer || "").includes("ignore-duplicates") ? " on conflict do nothing" : "";
      await db.query("insert into public." + ident(table) + "(" + names + ") values (" + placeholders + ")" + ignore, values);
      return send(res, 201, null);
    }
    return send(res, 405, {});
  }
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, "http://127.0.0.1:3103"), route = url.pathname;
      if (route === "/health") return send(res, 200, { ready: true });
      if (route.startsWith("/rest/v1/") || route.startsWith("/auth/v1/admin/")) {
        if (req.headers.apikey !== "qa-local-service") return send(res, 403, { message: "Service key required" });
      }
      if (route === "/auth/v1/token" && req.method === "POST") {
        const b = await body(req);
        const u = url.searchParams.get("grant_type") === "refresh_token"
          ? users.get(refreshTokens.get(b.refresh_token))
          : [...users.values()].find(x => x.email === String(b.email).toLowerCase() && x.password === b.password);
        return u ? send(res, 200, session(u)) : send(res, 401, { message: "Invalid credentials" });
      }
      if (route === "/auth/v1/user") {
        const u = current(req);
        if (!u) return send(res, 401, {});
        if (req.method === "PUT") {
          const b = await body(req);
          if (b.data?.full_name) u.name = b.data.full_name;
          if (b.password) u.password = b.password;
        }
        return send(res, 200, publicUser(u));
      }
      if (route.startsWith("/auth/v1/admin/users")) {
        const id = route.split("/")[5], u = users.get(id);
        if (req.method === "GET" && u) return send(res, 200, { user: publicUser(u) });
        if (req.method === "POST" && !id) {
          const b = await body(req);
          if ([...users.values()].some(x => x.email === b.email)) return send(res, 422, {});
          const created = { id: crypto.randomUUID(), email: b.email, password: b.password, name: b.user_metadata?.full_name || "" };
          await db.query("insert into auth.users values ($1)", [created.id]);
          users.set(created.id, created);
          return send(res, 200, { user: publicUser(created) });
        }
        if (req.method === "PUT" && u) { if ((await body(req)).ban_duration) u.password = crypto.randomUUID(); return send(res, 200, { user: publicUser(u) }); }
        if (req.method === "DELETE" && u) { await db.query("delete from auth.users where id=$1", [id]); users.delete(id); return send(res, 200, null); }
        return send(res, 404, {});
      }
      if (route.startsWith("/rest/v1/rpc/") && req.method === "POST") {
        const name = route.slice("/rest/v1/rpc/".length), args = rpc[name];
        if (!args) return send(res, 404, {});
        const b = await body(req);
        const values = args.map(spec => {
          const [key, type] = spec.split(":");
          return type === "jsonb" ? JSON.stringify(b[key] ?? {}) : b[key] ?? null;
        });
        const signature = args.map((spec, i) => spec.split(":")[0] + " => $" + (i + 1) + "::" + spec.split(":")[1]).join(",");
        const result = await db.query("select public." + ident(name) + "(" + signature + ") as result", values);
        return send(res, 200, result.rows[0]?.result ?? null);
      }
      if (route.startsWith("/rest/v1/")) return await tableRequest(req, res, url, route.slice("/rest/v1/".length));
      return send(res, 404, {});
    } catch (error) {
      return send(res, 400, { code: error.code || "P0001", message: error.message || "Local test error" });
    }
  });
  server.listen(3103, "127.0.0.1", () => console.log("Local test Supabase adapter listening on 127.0.0.1:3103"));
}
main().catch(error => { console.error(error); process.exitCode = 1; });
