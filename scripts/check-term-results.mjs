import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { validateRecordCommand } from "../lib/records-validation.ts";

const db = new PGlite();
try {
  await db.exec("create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users(id uuid primary key);");
  for (const file of ["202612190001_school.sql", "202612200001_parent_roles.sql", "202612200002_master_schema.sql",
    "202612200003_master_functions.sql", "202612200004_on_demand_records.sql", "202612200005_single_school.sql",
    "202612200006_student_reports.sql", "202612200007_scan_payments_print.sql", "202612200008_parent_access.sql",
    "202612200009_fee_schedule.sql", "202612200010_report_publication.sql", "202612200011_term_results.sql"])
    await db.exec(await readFile(new URL("../supabase/migrations/" + file, import.meta.url), "utf8"));
  const actor = "00000000-0000-0000-0000-000000000001";
  await db.query("insert into auth.users values ($1)", [actor]);
  await db.exec(`
    insert into school_workspaces(id) values ('main');
    insert into school_branches(school_id,id,sort_index,name,address,active) values ('main','b',0,'School','',true);
    insert into school_teachers(school_id,id,sort_index,name,branch_id,status) values ('main','t',0,'Teacher','b','Active');
    insert into school_classes(school_id,id,sort_index,name,branch_id,teacher_id) values ('main','c',0,'Class 1','b','t');
    insert into school_students(school_id,id,sort_index,name,class_id,roll,status,monthly_fee,admission_date) values
      ('main','s',0,'Hammad','c','1','Active',5000,'2025-06-01'),
      ('main','away',0,'Other','c','2','Active',5000,'2025-06-01');
  `);
  const write = async (action, input, version = 0, role = "Management") => (await db.query(
    "select school_write_term_result('main',$1,$2::uuid,$3,$4,$5::jsonb) result",
    [role, actor, version, action, JSON.stringify(input)])).rows[0].result;
  const read = async (role, student = "s", children = []) => (await db.query(
    "select school_query_records('main',$1,null,'term-results',$2::jsonb,$3::text[]) result",
    [role, JSON.stringify({ id: student }), children])).rows[0].result;
  const save = (extra, version = 0) => write("result.save",
    { studentId: "s", term: "2026-T1", subject: "Mathematics", marksEarned: 80, totalMarks: 100, feedback: "", ...extra }, version);

  // Marks are validated against the paper total.
  await assert.rejects(save({ marksEarned: 101 }), /cannot exceed the total marks/);
  await assert.rejects(save({ totalMarks: 0 }), /valid total marks/);
  await assert.rejects(save({ totalMarks: -5 }), /valid total marks/);
  await assert.rejects(save({ marksEarned: -1 }), /valid marks earned/);
  await assert.rejects(save({ subject: "" }), /Enter a subject name/);
  await assert.rejects(save({ term: "2026-T4" }), /valid term/);
  await assert.rejects(save({ studentId: "missing" }), /Student results not found/);
  await assert.rejects(write("result.save", { studentId: "s", term: "2026-T1", subject: "Art",
    marksEarned: 10, totalMarks: 20 }, 0, "Teacher"), /management access required/);
  await assert.rejects(write("result.nonsense", { studentId: "s", term: "2026-T1" }), /Unknown result action/);

  // Entry, then a second subject, then totals.
  assert.equal((await save({})).created, 1);
  await write("result.save", { studentId: "s", term: "2026-T1", subject: "English",
    marksEarned: 45, totalMarks: 50, feedback: "Reads well" });
  const draft = await read("Management");
  assert.equal(draft.studentName, "Hammad");
  assert.equal(draft.className, "Class 1");
  assert.equal(draft.terms.length, 1);
  assert.equal(draft.terms[0].status, "Draft");
  assert.equal(Number(draft.terms[0].marksEarned), 125);
  assert.equal(Number(draft.terms[0].totalMarks), 150);
  assert.equal(Number(draft.terms[0].percentage), 83.33);
  assert.deepEqual(draft.terms[0].subjects.map(s => s.subject), ["English", "Mathematics"], "sorted by subject");

  // A draft is invisible to the parent, and is not an error.
  assert.deepEqual((await read("Parent", "s", ["s"])).terms, [], "drafts stay inside the school");

  // Publishing a term reveals it, and only it.
  await write("result.save", { studentId: "s", term: "2026-T2", subject: "Mathematics",
    marksEarned: 90, totalMarks: 100 });
  assert.equal((await write("result.publish", { studentId: "s", term: "2026-T1" })).created, 2);
  const seen = await read("Parent", "s", ["s"]);
  assert.deepEqual(seen.terms.map(t => t.term), ["2026-T1"], "only the published term");
  assert.equal(seen.terms[0].status, "Published");
  assert.equal(seen.terms[0].subjects.find(s => s.subject === "English").feedback, "Reads well");
  assert.deepEqual((await read("Management")).terms.map(t => t.term), ["2026-T2", "2026-T1"], "newest first");
  await assert.rejects(write("result.publish", { studentId: "s", term: "2026-T3" }),
    /at least one subject result/);

  // A new subject added to a published term is a draft until published again.
  await write("result.save", { studentId: "s", term: "2026-T1", subject: "Science",
    marksEarned: 30, totalMarks: 40 });
  assert.equal((await read("Management")).terms.find(t => t.term === "2026-T1").status, "Part published");
  assert.deepEqual((await read("Parent", "s", ["s"])).terms[0].subjects.map(s => s.subject),
    ["English", "Mathematics"], "the new draft subject stays hidden");

  // A correction to a published subject stays published, with a bumped version.
  const current = (await read("Management")).terms.find(t => t.term === "2026-T1")
    .subjects.find(s => s.subject === "Mathematics");
  assert.equal(Number(current.version), 2, "publishing bumped the version");
  await write("result.save", { studentId: "s", term: "2026-T1", subject: "Mathematics",
    marksEarned: 85, totalMarks: 100 }, Number(current.version));
  const fixed = (await read("Parent", "s", ["s"])).terms[0].subjects.find(s => s.subject === "Mathematics");
  assert.equal(Number(fixed.marksEarned), 85, "the correction reaches the parent");
  assert.equal(fixed.status, "Published");

  // Stale writes conflict rather than overwrite.
  const conflict = await write("result.save", { studentId: "s", term: "2026-T1", subject: "Mathematics",
    marksEarned: 10, totalMarks: 100 }, 1);
  assert.equal(conflict.conflict, true);
  assert.equal(Number((await read("Management")).terms.find(t => t.term === "2026-T1")
    .subjects.find(s => s.subject === "Mathematics").marksEarned), 85, "the stale write changed nothing");

  // Removing a subject.
  await assert.rejects(write("result.delete", { studentId: "s", term: "2026-T1", subject: "History" }),
    /Student results not found/);
  await write("result.delete", { studentId: "s", term: "2026-T1", subject: "Science" });
  assert.equal((await read("Management")).terms.find(t => t.term === "2026-T1").status, "Published");

  // Scope. A parent reads a linked child only; teachers and IT read nothing.
  await assert.rejects(read("Parent", "away", ["s"]), /Student results not found/);
  await assert.rejects(read("Parent", "s", []), /Student results not found/);
  await assert.rejects(read("Teacher"), /Result access required/);
  await assert.rejects(read("IT"), /Result access required/);

  // Commands validate before they reach the database.
  const entry = { action: "result.save", revision: 0, input: { studentId: "s", term: "2026-T1",
    subject: "Mathematics", marksEarned: 80, totalMarks: 100, feedback: "" } };
  assert.deepEqual(validateRecordCommand(entry), entry);
  assert.throws(() => validateRecordCommand({ ...entry, input: { ...entry.input, marksEarned: 101 } }), /cannot exceed/);
  assert.throws(() => validateRecordCommand({ ...entry, input: { ...entry.input, totalMarks: 0 } }), /valid total marks/);
  assert.throws(() => validateRecordCommand({ ...entry, input: { ...entry.input, marksEarned: "80" } }), /valid marks earned/);
  const publishing = { action: "result.publish", revision: 0, input: { studentId: "s", term: "2026-T1" } };
  assert.deepEqual(validateRecordCommand(publishing), publishing);
  assert.throws(() => validateRecordCommand({ ...publishing, input: { studentId: "s", term: "T1" } }), /valid term/);

  for (const signature of ["public.school_term_results_for(text,text,text,text[],text)",
    "public.school_write_term_result(text,text,uuid,bigint,text,jsonb)"])
    assert.equal((await db.query("select has_function_privilege('authenticated',$1,'execute') allowed", [signature])).rows[0].allowed, false);
  console.log("Passed term results: mark validation, drafts hidden from parents, publication, corrections, conflicts and role scope.");
} finally { await db.close(); }
