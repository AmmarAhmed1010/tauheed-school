// Explicit local test fixture, never imported by the production application.
// Run Next.js on 127.0.0.1:3000 first. This proxy uses an isolated in-memory DB.
import http from "node:http";
import net from "node:net";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import * as M from "./fixtures/management.ts";
import * as A from "../lib/academic.ts";
import { populateDemo } from "./fixtures/population.ts";
import { validateRecordCommand } from "../lib/records-validation.ts";
import { prepareStudentPhoto } from "../lib/student-photo.ts";

const db = new PGlite();
const port = Number(process.env.RECORDS_PREVIEW_PORT || 3101);
const upstreamPort = Number(process.env.RECORDS_PREVIEW_UPSTREAM_PORT || 3000);
const role = process.env.RECORDS_PREVIEW_ROLE || "Management";
if (!["Management", "IT", "Teacher"].includes(role)) throw Error("Choose Management, IT or Teacher for the isolated preview.");
const actor = "00000000-0000-0000-0000-000000000001";
const person = role === "Teacher" ? "t1" : null;
const metrics = { fullWorkspaceReads: 0, queries: {}, commands: {} };
await db.exec("create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users(id uuid primary key);");
for (const file of ["202612190001_school.sql", "202612200001_parent_roles.sql", "202612200002_master_schema.sql", "202612200003_master_functions.sql", "202612200004_on_demand_records.sql", "202612200005_single_school.sql", "202612200006_student_reports.sql", "202612200007_scan_payments_print.sql"])
  await db.exec(await readFile(new URL("../supabase/migrations/" + file, import.meta.url), "utf8"));
await db.query("insert into auth.users values ($1)", [actor]);
await db.query("select public.school_initialize_workspace('role-demo',$1::jsonb)", [JSON.stringify(A.ensureAcademic(populateDemo(M.createManagementSeed({}))))]);
let signedIn = true;
const json = (response, status, data) => { response.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" }); response.end(JSON.stringify(data)); };
const server = http.createServer(async (request, response) => {
  const url = new URL(request.url, `http://127.0.0.1:${port}`);
  try {
    if (url.pathname === "/__preview/metrics") return json(response, 200, metrics);
    if (url.pathname === "/api/school/session") {
      if (request.method === "DELETE") signedIn = false;
      if (request.method === "POST") signedIn = true;
      return json(response, 200, { configured: true, account: signedIn ? { role, person_id: person, state_id: "role-demo" } : null, ok: true });
    }
    if (url.pathname === "/api/school/records") {
      if (!signedIn) return json(response, 401, { error: "Sign in required." });
      if (request.method === "GET") {
        const kind = url.searchParams.get("kind");
        metrics.queries[kind] = (metrics.queries[kind] || 0) + 1;
        const params = Object.fromEntries([...url.searchParams].filter(([key]) => key !== "kind"));
        const special = {
          "student-report": ["select school_student_report('role-demo',$1,$2,$3) result", [role, person, params.id]],
          scan: ["select school_scan_lookup('role-demo',$1,$2,$3) result", [role, person, params.code]],
          photo: ["select school_photo('role-demo',$1,$2,$3) result", [role, person, params.id]],
          "fee-collection": ["select school_fee_collection('role-demo',$1,$2) result", [role, params.id]],
          "student-fees": ["select school_student_fees('role-demo',$1,$2) result", [role, params.id]],
        };
        const [sql, args] = special[kind] || ["select public.school_query_records('role-demo',$1,$2,$3,$4::jsonb) result", [role, person, kind, JSON.stringify(params)]];
        const result = await db.query(sql, args);
        return json(response, 200, result.rows[0].result);
      }
      if (request.method === "POST") {
        let text = ""; for await (const chunk of request) { text += chunk; if (text.length > 250000) throw Error("Request too large"); }
        const body = validateRecordCommand(JSON.parse(text));
        metrics.commands[body.action] = (metrics.commands[body.action] || 0) + 1;
        const result = (await db.query("select public.school_write_records('role-demo',$1,$2,$3,$4,$5,$6::jsonb) result",
          [role, person, actor, body.revision, body.action, JSON.stringify(body.input)])).rows[0].result;
        return json(response, result.conflict ? 409 : 200, result.conflict ? { ...result, error: "School records changed. Refresh this record before saving again." } : result);
      }
    }
    if (url.pathname === "/api/school/photo" && request.method === "POST") {
      if (!signedIn || role !== "Management") return json(response, 403, { error: "Access denied." });
      const chunks = []; let size = 0;
      for await (const chunk of request) { size += chunk.length; if (size > 5500000) throw Error("Photo too large"); chunks.push(chunk); }
      const form = await new Request(url, { method: "POST", headers: { "Content-Type": request.headers["content-type"] }, body: Buffer.concat(chunks) }).formData();
      const remove = form.get("remove") === "true";
      const image = remove ? null : (await prepareStudentPhoto(Buffer.from(await form.get("photo").arrayBuffer()))).toString("base64");
      await db.query("select school_photo('role-demo',$1,$2,$3,$4,$5,$6,$7::uuid)", [role, person, form.get("student"), image, remove, form.get("version"), actor]);
      return json(response, 200, { saved: true });
    }
    if (url.pathname === "/api/school/data") {
      metrics.fullWorkspaceReads++;
      return json(response, 503, { error: "This isolated preview covers the four on-demand sections. Other tools use the configured school service." });
    }
    const upstream = http.request({ hostname: "127.0.0.1", port: upstreamPort, path: request.url, method: request.method,
      headers: { ...request.headers, host: `127.0.0.1:${upstreamPort}` } }, result => {
      response.writeHead(result.statusCode, result.headers); result.pipe(response);
    });
    upstream.on("error", () => { if (!response.headersSent) json(response, 503, { error: "Start the Next.js development server on port 3000 first." }); });
    request.pipe(upstream);
  } catch (error) { json(response, 400, { error: error.message }); }
});
server.on("upgrade", (request, socket, head) => {
  const upstream = net.connect(upstreamPort, "127.0.0.1", () => {
    upstream.write(`${request.method} ${request.url} HTTP/${request.httpVersion}\r\n` +
      Object.entries({ ...request.headers, host: `127.0.0.1:${upstreamPort}` }).map(([key, value]) => `${key}: ${value}`).join("\r\n") + "\r\n\r\n");
    if (head.length) upstream.write(head); socket.pipe(upstream).pipe(socket);
  });
  upstream.on("error", () => socket.destroy()); socket.on("error", () => upstream.destroy());
});
server.listen(port, "127.0.0.1", () => console.log(`Isolated ${role} fixture preview: http://127.0.0.1:${port} (fictional records, no remote school access)`));
async function stop() { server.close(); await db.close(); process.exit(0); }
process.on("SIGINT", () => void stop()); process.on("SIGTERM", () => void stop());
