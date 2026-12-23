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
    "202612200009_fee_schedule.sql", "202612200010_report_publication.sql"])
    await db.exec(await readFile(new URL("../supabase/migrations/" + file, import.meta.url), "utf8"));
  const actor = "00000000-0000-0000-0000-000000000001";
  await db.query("insert into auth.users values ($1)", [actor]);
  await db.exec(`
    insert into school_workspaces(id) values ('main');
    insert into school_branches(school_id,id,sort_index,name,address,active) values ('main','b',0,'School','',true);
    insert into school_teachers(school_id,id,sort_index,name,branch_id,status) values
      ('main','ct',0,'Class teacher','b','Active'),('main','math',0,'Math teacher','b','Active'),
      ('main','other',0,'Other teacher','b','Active');
    insert into school_classes(school_id,id,sort_index,name,branch_id,teacher_id) values
      ('main','c',0,'Class 1','b','ct'),('main','c2',0,'Class 2','b','other');
    insert into school_students(school_id,id,sort_index,name,class_id,roll,status,monthly_fee,admission_date) values
      ('main','s',0,'Hammad','c','1','Active',5000,'2025-06-01'),
      ('main','s2',0,'Ali','c','2','Active',5000,'2025-06-01'),
      ('main','gone',0,'Left','c','3','Inactive',5000,'2025-06-01'),
      ('main','away',0,'Other class','c2','1','Active',5000,'2025-06-01');
    insert into school_subjects(school_id,id,sort_index,name,class_id,teacher_id) values
      ('main','m',0,'Mathematics','c','math'),('main','e',0,'English','c','ct');
    insert into school_attendance_registers(school_id,id,sort_index,class_id,date) values
      ('main','r1',0,'c','2026-01-01'),('main','r2',0,'c','2026-01-02');
    insert into school_attendance_marks(school_id,id,sort_index,register_id,student_id,status) values
      ('main','a1',0,'r1','s','Present'),('main','a2',0,'r2','s','Absent');
  `);
  const publish = async (role, person, input) => (await db.query(
    "select school_publish_reports('main',$1,$2,$3::uuid,$4::jsonb) result",
    [role, person, actor, JSON.stringify(input)])).rows[0].result;
  const save = async (person, version, input) => (await db.query(
    "select school_save_student_report('main','Teacher',$1,$2::uuid,$3,$4::jsonb) result",
    [person, actor, version, JSON.stringify(input)])).rows[0].result;
  const ask = async (kind, params, role, person = null, children = []) => (await db.query(
    "select school_query_records('main',$1,$2,$3,$4::jsonb,$5::text[]) result",
    [role, person, kind, JSON.stringify(params), children])).rows[0].result;
  const rev = async () => (await db.query("select revision from school_workspaces where id='main'")).rows[0].revision;

  // Only the class teacher or School Admin publishes. A subject teacher of the
  // same class writes remarks but cannot publish it.
  await save("math", 0, { studentId: "s", section: "subject", subjectId: "m", rating: "Good", comment: "Improving" });
  await assert.rejects(publish("Teacher", "math", { classId: "c", term: "2026-T1" }), /class teacher or School Admin/);
  await assert.rejects(publish("Teacher", "other", { classId: "c", term: "2026-T1" }), /class teacher or School Admin/);
  await assert.rejects(publish("IT", null, { classId: "c", term: "2026-T1" }), /class teacher or School Admin/);
  await assert.rejects(publish("Parent", null, { classId: "c", term: "2026-T1" }), /class teacher or School Admin/);
  await assert.rejects(publish("Management", null, { classId: "c", term: "2026-1" }), /valid term/);
  await assert.rejects(publish("Management", null, { classId: "nope", term: "2026-T1" }), /Class not found/);

  // Publishing freezes the active students of the class, and only them.
  const before = await rev();
  const first = await publish("Teacher", "ct", { classId: "c", term: "2026-T1" });
  assert.equal(first.created, 2, "both active students, not the inactive one");
  assert.equal(Number(first.revision), Number(before) + 1);
  const terms = await ask("report-publications", { id: "s" }, "Management");
  assert.equal(terms.items.length, 1);
  assert.equal(terms.items[0].term, "2026-T1");
  assert.equal(terms.items[0].publisherName, "Class teacher");
  assert.equal(terms.canPublish, true);
  assert.equal(terms.classId, "c");
  assert.equal((await db.query("select count(*) n from school_report_publications where student_id='gone'")).rows[0].n, 0);

  // The snapshot is frozen: later edits do not change it, and a fresh publish does.
  const published = await ask("published-report", { id: "s", term: "2026-T1" }, "Management");
  assert.equal(published.record.subjects.find(s => s.subjectId === "m").comment, "Improving");
  assert.ok(!("canEdit" in published.record.classRemark), "editing flags are dropped");
  assert.ok(published.record.subjects.every(s => !("canEdit" in s)), "editing flags are dropped");
  assert.deepEqual(published.record.attendance, { present: 1, late: 0, absent: 1, excused: 0 });
  await save("math", 1, { studentId: "s", section: "subject", subjectId: "m", rating: "Excellent", comment: "Much better" });
  const stale = await ask("published-report", { id: "s", term: "2026-T1" }, "Management");
  assert.equal(stale.record.subjects.find(s => s.subjectId === "m").comment, "Improving", "the snapshot is frozen");
  const live = (await db.query("select school_student_report('main','Management',null,'s') result")).rows[0].result;
  assert.equal(live.subjects.find(s => s.subjectId === "m").comment, "Much better", "the live draft moves on");
  const again = await publish("Management", null, { classId: "c", term: "2026-T1" });
  assert.equal(again.created, 2);
  const refreshed = await ask("published-report", { id: "s", term: "2026-T1" }, "Management");
  assert.equal(refreshed.record.subjects.find(s => s.subjectId === "m").comment, "Much better", "re-publishing refreshes");
  assert.equal(refreshed.publisherName, "School Admin");
  assert.equal((await ask("report-publications", { id: "s" }, "Management")).items.length, 1, "one row per term");

  // With no term named, the most recent one is returned.
  await publish("Management", null, { classId: "c", term: "2026-T2" });
  assert.equal((await ask("published-report", { id: "s" }, "Management")).term, "2026-T2");
  assert.deepEqual((await ask("report-publications", { id: "s" }, "Management")).items.map(i => i.term),
    ["2026-T2", "2026-T1"], "newest first");
  await assert.rejects(ask("published-report", { id: "s", term: "2026-T3" }, "Management"), /No published report/);

  // Scope. A parent reads a linked child only; a teacher reads their own classes;
  // IT reads nothing.
  const forParent = await ask("published-report", { id: "s" }, "Parent", null, ["s"]);
  assert.equal(forParent.record.studentName, "Hammad");
  assert.equal((await ask("report-publications", { id: "s" }, "Parent", null, ["s"])).canPublish, false);
  await assert.rejects(ask("published-report", { id: "away" }, "Parent", null, ["s"]), /Student report not found/);
  await assert.rejects(ask("published-report", { id: "missing" }, "Parent", null, ["s"]), /Student report not found/);
  await assert.rejects(ask("report-publications", { id: "s" }, "Parent", null, []), /Student report not found/);
  assert.equal((await ask("report-publications", { id: "s" }, "Teacher", "ct")).canPublish, true);
  assert.equal((await ask("report-publications", { id: "s" }, "Teacher", "math")).canPublish, false,
    "a subject teacher sees the terms but cannot publish");
  await assert.rejects(ask("report-publications", { id: "s" }, "Teacher", "other"), /Student report not found/);
  await assert.rejects(ask("report-publications", { id: "s" }, "IT"), /Report access required/);
  await assert.rejects(ask("published-report", { id: "" }, "Management"), /Student report not found/);

  // Commands validate before they reach the database.
  const command = { action: "report.publish", revision: 1, input: { classId: "c", term: "2026-T1" } };
  assert.deepEqual(validateRecordCommand(command), command);
  assert.throws(() => validateRecordCommand({ ...command, input: { classId: "c", term: "2026-T4" } }), /valid term/);
  assert.throws(() => validateRecordCommand({ ...command, input: { term: "2026-T1" } }));

  for (const signature of ["public.school_publish_reports(text,text,text,uuid,jsonb)",
    "public.school_published_reports(text,text,text,text[],text,jsonb)"])
    assert.equal((await db.query("select has_function_privilege('authenticated',$1,'execute') allowed", [signature])).rows[0].allowed, false);
  console.log("Passed report publication: publisher roles, frozen snapshots, re-publishing, term ordering and parent scope.");
} finally { await db.close(); }
