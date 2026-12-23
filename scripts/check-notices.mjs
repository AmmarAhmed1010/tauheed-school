import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { validateRecordCommand } from "../lib/records-validation.ts";
import { noticeTargetKinds } from "../lib/school-records-types.ts";

const db = new PGlite();
try {
  await db.exec("create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users(id uuid primary key);");
  for (const file of ["202612190001_school.sql", "202612200001_parent_roles.sql", "202612200002_master_schema.sql",
    "202612200003_master_functions.sql", "202612200004_on_demand_records.sql", "202612200005_single_school.sql",
    "202612200006_student_reports.sql", "202612200007_scan_payments_print.sql", "202612200008_parent_access.sql",
    "202612200009_fee_schedule.sql", "202612200010_report_publication.sql", "202612200011_term_results.sql",
    "202612200012_notice_targets.sql"])
    await db.exec(await readFile(new URL("../supabase/migrations/" + file, import.meta.url), "utf8"));
  const actor = "00000000-0000-0000-0000-000000000001";
  await db.query("insert into auth.users values ($1)", [actor]);
  const day = (await db.query("select (now() at time zone 'Asia/Karachi')::date d")).rows[0].d
    .toISOString().slice(0, 10);
  await db.exec(`
    insert into school_workspaces(id) values ('main');
    insert into school_branches(school_id,id,sort_index,name,address,active) values ('main','b',0,'School','',true);
    insert into school_teachers(school_id,id,sort_index,name,branch_id,status) values
      ('main','ct',0,'Class teacher','b','Active'),('main','other',0,'Other teacher','b','Active'),
      ('main','gone',0,'Former teacher','b','Inactive');
    insert into school_classes(school_id,id,sort_index,name,branch_id,teacher_id) values
      ('main','c',0,'Class 1','b','ct'),('main','c2',0,'Class 2','b','other');
    insert into school_students(school_id,id,sort_index,name,class_id,roll,status,monthly_fee,admission_date) values
      ('main','s',0,'Hammad','c','1','Active',5000,'2025-06-01'),
      ('main','sib',0,'Sibling','c2','1','Active',5000,'2025-06-01'),
      ('main','away',0,'Other child','c2','2','Active',5000,'2025-06-01');
  `);
  // The audience column is the only targeting that exists before the migration,
  // so each seeded notice is inserted with one and backfilled by hand here.
  const notice = async (id, audience, status = "Published", date = day) => {
    await db.query("insert into school_notices(school_id,id,sort_index,title,content,audience,date,status) values('main',$1,0,$2,'Body',$3,$4,$5)",
      [id, "Notice " + id, audience, date, status]);
    await db.query(`insert into school_notice_targets(school_id,notice_id,kind,ref_id) values('main',$1,
      case $2 when 'All families' then 'all_families' when 'All students' then 'all_students'
        when 'All staff' then 'all_staff' else 'whole_school' end,'')`, [id, audience]);
  };
  const feed = async (role, person = null, children = [], limit = 50) => (await db.query(
    "select school_notice_feed('main',$1,$2,$3::text[],$4) result", [role, person, children, limit])).rows[0].result.items;
  const titles = async (...args) => (await feed(...args)).map(n => n.id).sort();
  const setAudience = async (noticeId, targets, role = "Management") => (await db.query(
    "select school_set_notice_audience('main',$1,$2::uuid,$3::jsonb) result",
    [role, actor, JSON.stringify({ noticeId, targets })])).rows[0].result;

  // Existing notices keep working through the backfill.
  await notice("fam", "All families");
  await notice("staff", "All staff");
  await notice("all", "Whole school");
  await notice("pupils", "All students");
  await notice("draft", "Whole school", "Draft");
  await notice("later", "Whole school", "Published", "2099-01-01");
  assert.deepEqual(await titles("Parent", null, ["s"]), ["all", "fam", "pupils"],
    "a student broadcast reaches families, because students have no logins");
  assert.deepEqual(await titles("Teacher", "ct"), ["all", "staff"]);
  assert.deepEqual(await titles("IT"), [], "IT has no notice board");
  assert.ok((await titles("Management")).includes("draft") === false, "drafts stay unpublished");
  assert.ok((await titles("Management")).includes("later") === false, "a future notice waits");

  // Every classification resolves.
  await notice("mine", "Whole school");
  await setAudience("mine", [{ kind: "teacher", refId: "ct" }]);
  assert.ok((await titles("Teacher", "ct")).includes("mine"));
  assert.ok(!(await titles("Teacher", "other")).includes("mine"));
  assert.ok(!(await titles("Parent", null, ["s"])).includes("mine"));

  await notice("klass", "Whole school");
  await setAudience("klass", [{ kind: "class", refId: "c" }]);
  assert.ok((await titles("Teacher", "ct")).includes("klass"), "the class teacher");
  assert.ok(!(await titles("Teacher", "other")).includes("klass"), "a teacher of another class");
  assert.ok((await titles("Parent", null, ["s"])).includes("klass"), "a parent of a child in the class");
  assert.ok(!(await titles("Parent", null, ["away"])).includes("klass"));

  await notice("one", "Whole school");
  await setAudience("one", [{ kind: "student", refId: "s" }]);
  assert.ok((await titles("Parent", null, ["s"])).includes("one"));
  assert.ok(!(await titles("Parent", null, ["away"])).includes("one"));
  assert.ok((await titles("Teacher", "ct")).includes("one"), "the teacher who can see that student");
  assert.ok(!(await titles("Teacher", "other")).includes("one"));

  // A notice about one child is attributed to that child, not the whole family.
  const forFamily = await feed("Parent", null, ["s", "sib"]);
  assert.deepEqual(forFamily.find(n => n.id === "one").studentIds, ["s"]);
  assert.deepEqual(forFamily.find(n => n.id === "klass").studentIds, ["s"]);
  assert.deepEqual(forFamily.find(n => n.id === "all").studentIds, [],
    "a broadcast belongs to the family, not to a child");
  assert.deepEqual((await feed("Teacher", "ct")).find(n => n.id === "one").studentIds, [],
    "child attribution is for parents only");

  // A mixed audience, and replacing one.
  await notice("mixed", "Whole school");
  assert.equal((await setAudience("mixed", [{ kind: "all_staff", refId: "" },
    { kind: "student", refId: "s" }])).created, 2);
  assert.ok((await titles("Teacher", "other")).includes("mixed"));
  assert.ok((await titles("Parent", null, ["s"])).includes("mixed"));
  await setAudience("mixed", [{ kind: "class", refId: "c2" }]);
  assert.ok(!(await titles("Teacher", "ct")).includes("mixed"), "the old audience is replaced, not added to");
  assert.ok((await titles("Parent", null, ["away"])).includes("mixed"));

  // Guards.
  await assert.rejects(setAudience("mixed", []), /at least one audience/);
  await assert.rejects(setAudience("mixed", [{ kind: "class", refId: "nope" }]), /current class, student or teacher/);
  await assert.rejects(setAudience("mixed", [{ kind: "student", refId: "nope" }]), /current class, student or teacher/);
  await assert.rejects(setAudience("mixed", [{ kind: "teacher", refId: "nope" }]), /current class, student or teacher/);
  await assert.rejects(setAudience("mixed", [{ kind: "nonsense", refId: "" }]), /valid audience/);
  await assert.rejects(setAudience("mixed", [{ kind: "class", refId: "" }]), /Choose who this notice is for/);
  await assert.rejects(setAudience("missing", [{ kind: "all_staff", refId: "" }]), /Notice not found/);
  await assert.rejects(setAudience("mixed", [{ kind: "all_staff", refId: "" }], "Teacher"), /management access required/);
  await assert.rejects(setAudience("mixed", [{ kind: "all_staff", refId: "" }], "IT"), /management access required/);
  await assert.rejects(feed("Teacher", "gone"), /Active teacher access required/);
  await assert.rejects(feed("Student"), /School access required/);

  // The builder reads back what it wrote.
  const audience = (await db.query("select school_notice_audience('main','Management','klass') result")).rows[0].result;
  assert.deepEqual(audience.targets, [{ kind: "class", refId: "c", name: "Class 1" }]);
  await assert.rejects(db.query("select school_notice_audience('main','Teacher','klass')"), /management access required/);

  // The dashboard asks for three.
  assert.equal((await feed("Management", null, [], 3)).length, 3);

  // Commands validate before they reach the database.
  const command = { action: "notice.audience", revision: 0,
    input: { noticeId: "klass", targets: [{ kind: "class", refId: "c" }, { kind: "all_staff", refId: "" }] } };
  assert.deepEqual(validateRecordCommand(command), command);
  assert.throws(() => validateRecordCommand({ ...command, input: { noticeId: "klass", targets: [] } }), /at least one/);
  assert.throws(() => validateRecordCommand({ ...command, input: { noticeId: "klass", targets: [{ kind: "nope", refId: "" }] } }), /valid audience/);
  assert.throws(() => validateRecordCommand({ ...command, input: { noticeId: "klass", targets: [{ kind: "class", refId: "" }] } }), /who this notice is for/);
  assert.throws(() => validateRecordCommand({ ...command, input: { noticeId: "klass", targets: [{ kind: "all_staff", refId: "x" }] } }), /who this notice is for/);

  // Every classification the client offers is one the database accepts.
  for (const kind of noticeTargetKinds) {
    const named = { class: "c", student: "s", teacher: "ct" }[kind] || "";
    assert.equal((await setAudience("klass", [{ kind, refId: named }])).created, 1, kind);
  }

  for (const signature of ["public.school_notice_feed(text,text,text,text[],integer)",
    "public.school_set_notice_audience(text,text,uuid,jsonb)"])
    assert.equal((await db.query("select has_function_privilege('authenticated',$1,'execute') allowed", [signature])).rows[0].allowed, false);
  console.log("Passed notices: audience backfill, every classification, per-child attribution, audience replacement and role scope.");
} finally { await db.close(); }
