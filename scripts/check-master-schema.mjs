// Run with @electric-sql/pglite installed, or set PGLITE_MODULE to its dist/index.js.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import * as M from "./fixtures/management.ts";
import * as A from "../lib/academic.ts";
import { populateDemo } from "./fixtures/population.ts";
const modulePath = process.env.PGLITE_MODULE;
const { PGlite } = await import(modulePath ? pathToFileURL(modulePath).href : "@electric-sql/pglite");
const db = new PGlite();
try {
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create schema auth; create table auth.users(id uuid primary key);`);
  for (const file of ["202612190001_school.sql", "202612200001_parent_roles.sql",
    "202612200002_master_schema.sql", "202612200003_master_functions.sql"]) {
    await db.exec(await readFile(new URL("../supabase/migrations/" + file, import.meta.url), "utf8"));
  }
  assert.equal((await db.query("select has_table_privilege('anon','public.school_students','select') as allowed")).rows[0].allowed, false);
  assert.equal((await db.query("select has_function_privilege('authenticated','public.school_read_workspace(text)','execute') as allowed")).rows[0].allowed, false);
  const data = A.ensureAcademic(populateDemo(M.createManagementSeed()));
  const user = "00000000-0000-0000-0000-000000000001";
  await db.query("insert into auth.users values ($1)", [user]);
  await db.query("insert into public.school_accounts(user_id,role,student_ids) values ($1,'Parent',$2)", [user, ["s1","s2"]]);
  await db.query("insert into public.school_state(id,revision,data) values ('main',7,$1::jsonb)", [JSON.stringify(data)]);
  const demo = { version: 1, branches: [data.branches[0]], teachers: [], classes: [], students: [],
    subjects: [], registers: [], fees: [], expenses: [], books: [], loans: [], requests: [],
    notices: [], events: [], academic: { homework: [], submissions: [], exams: [], marks: [], lessons: [] } };
  await db.query("insert into public.school_state(id,revision,data) values ('role-demo',0,$1::jsonb), ('old-archive',0,$1::jsonb)", [JSON.stringify(demo)]);
  await db.exec(await readFile(new URL("../supabase/operations/master_preflight.sql", import.meta.url), "utf8"));
  const backfill = await db.query("select public.school_backfill_legacy() as result");
  await db.exec("alter table public.school_accounts validate constraint school_accounts_teacher_ref");
  assert.deepEqual(backfill.rows[0].result.copied, ["main", "role-demo"]);
  const read = async () => (await db.query("select public.school_read_workspace('main') as result")).rows[0].result;
  const initial = await read();
  assert.equal(initial.revision, 7);
  assert.equal((await db.query("select public.school_read_workspace('old-archive') as result")).rows[0].result, null);
  assert.deepEqual((await db.query("select public.school_read_workspace('role-demo') as result")).rows[0].result.data, demo);
  assert.deepEqual(initial.data, data, "Relational round trip must preserve the school snapshot");
  assert.equal((await db.query("select count(*)::int as n from public.parent_children")).rows[0].n, 2);
  const teacherUser = "00000000-0000-0000-0000-000000000002";
  await db.query("insert into auth.users values ($1)", [teacherUser]);
  await db.query("insert into public.school_accounts(user_id,role,person_id) values ($1,'Teacher','t1')", [teacherUser]);
  await assert.rejects(() => db.query("update public.school_accounts set person_id='missing' where user_id=$1", [teacherUser]));
  const next = structuredClone(data);
  next.students[0].name = "Updated student";
  next.classes[0].teacherId = "";
  next.academic.marks[0].score = 12;
  const commit = (revision, payload) => db.query(
    "select public.school_commit_workspace('main',$1,$2::jsonb,$3::uuid) as result",
    [revision, JSON.stringify(payload), user]);
  assert.equal((await commit(7, next)).rows[0].result.revision, 8);
  assert.equal((await read()).data.students[0].name, "Updated student");
  assert.deepEqual((await read()).data, next);
  assert.equal((await commit(7, data)).rows[0].result.conflict, true);
  const invalid = structuredClone(next);
  invalid.students[0].classId = "missing-class";
  await assert.rejects(() => commit(8, invalid));
  assert.equal((await read()).revision, 8, "Failed writes must roll back");
  await assert.rejects(() => db.query("select public.school_set_parent_children($1, $2)", [user, ["missing"]]));
  await db.query("select public.school_set_parent_children($1, $2)", [user, ["s2"]]);
  assert.equal((await db.query("select count(*)::int as n from public.parent_children")).rows[0].n, 1);
  assert.deepEqual((await db.query("select public.school_backfill_legacy() as result")).rows[0].result.copied, []);
  assert.equal((await read()).revision, 8, "Backfill must never overwrite newer records");
  await db.exec(await readFile(new URL("../supabase/migrations/202612200005_single_school.sql", import.meta.url), "utf8"));
  assert.equal((await read()).revision, 8, "Existing school records must be preserved");
  const pendingParent = "00000000-0000-0000-0000-000000000003";
  await db.query("insert into auth.users values ($1)", [pendingParent]);
  await db.query("insert into public.school_accounts(user_id,role) values ($1,'Parent')", [pendingParent]);
  await db.query("select public.school_set_parent_children($1, $2)", [pendingParent, ["s1"]]);
  await db.query("select public.school_set_parent_children($1, $2)", [pendingParent, []]);
  assert.equal((await db.query("select count(*)::int n from public.parent_children where user_id=$1", [pendingParent])).rows[0].n, 0);
  console.log("Passed relational migration, round trip, parent links, revision conflict and backfill checks.");
} finally { await db.close(); }
