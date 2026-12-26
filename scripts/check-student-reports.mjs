import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { validateRecordCommand } from "../lib/records-validation.ts";
import { attendanceRate, classRatingAreas, reportRatings } from "../lib/student-report.ts";
import * as mobileReport from "../mobile/src/types/student-report.ts";

const db = new PGlite();
try {
  assert.deepEqual(mobileReport.reportRatings, reportRatings);
  assert.deepEqual(mobileReport.classRatingAreas, classRatingAreas);
  await db.exec("create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users(id uuid primary key);");
  for (const file of ["202612190001_school.sql", "202612200001_parent_roles.sql", "202612200002_master_schema.sql",
    "202612200003_master_functions.sql", "202612200004_on_demand_records.sql", "202612200005_single_school.sql", "202612200006_student_reports.sql", "202612260018_it_student_remarks.sql"])
    await db.exec(await readFile(new URL("../supabase/migrations/" + file, import.meta.url), "utf8"));
  await db.exec(`
    insert into school_workspaces(id) values ('main');
    insert into school_branches(school_id,id,sort_index,name,address,active) values ('main','b',0,'School','',true);
    insert into school_teachers(school_id,id,sort_index,name,branch_id,status) values
      ('main','ct',0,'Class teacher','b','Active'),('main','math',0,'Math teacher','b','Active'),('main','other',0,'Other teacher','b','Active');
    insert into school_classes(school_id,id,sort_index,name,branch_id,teacher_id) values
      ('main','c',0,'Class 1','b','ct'),('main','c2',0,'Class 2','b','other'),('main','c3',0,'Class 3','b',null);
    insert into school_students(school_id,id,sort_index,name,class_id,roll,status) values
      ('main','s',0,'Hammad','c','1','Active'),('main','s2',0,'Ali','c2','1','Active'),
      ('main','s3',0,'Bilal','c3','1','Active'),('main','s4',0,'Omar','c','2','Inactive');
    insert into school_subjects(school_id,id,sort_index,name,class_id,teacher_id) values
      ('main','m',0,'Mathematics','c','math'),('main','e',0,'English','c','ct');
    insert into school_attendance_registers(school_id,id,sort_index,class_id,date) values
      ('main','r1',0,'c','2026-01-01'),('main','r2',0,'c','2026-01-02'),('main','r3',0,'c','2026-01-03'),('main','r4',0,'c','2026-01-04');
    insert into school_attendance_marks(school_id,id,sort_index,register_id,student_id,status) values
      ('main','a1',0,'r1','s','Present'),('main','a2',0,'r2','s','Late'),('main','a3',0,'r3','s','Absent'),('main','a4',0,'r4','s','Excused');
  `);
  const actor = "00000000-0000-0000-0000-000000000001";
  const query = async (role, person, student = "s") => (await db.query("select school_student_report('main',$1,$2,$3) result", [role, person, student])).rows[0].result;
  const save = async (person, version, input, role = "Teacher") => (await db.query(
    "select school_save_student_report('main',$1,$2,$3::uuid,$4,$5::jsonb) result", [role, person, actor, version, JSON.stringify(input)])).rows[0].result;
  const initial = await query("Teacher", "ct");
  assert.equal(initial.studentName, "Hammad");
  assert.deepEqual(initial.attendance, { present: 1, late: 1, absent: 1, excused: 1 });
  assert.equal(attendanceRate(initial.attendance), 67);
  assert.equal(attendanceRate({ present: 0, late: 0, absent: 0, excused: 1 }), null);
  assert.equal(initial.classRemark.canEdit, true);
  assert.equal(initial.subjects.find(s => s.subjectId === "e").canEdit, true);
  assert.equal(initial.subjects.find(s => s.subjectId === "m").canEdit, false);
  const math = await query("Teacher", "math");
  assert.equal(math.classRemark.canEdit, false);
  assert.equal(math.subjects.find(s => s.subjectId === "m").canEdit, true);
  assert.equal((await query("Management", null)).classRemark.canEdit, false);
  await assert.rejects(query("Teacher", "other"), /not found/);
  await assert.rejects(query("Teacher", "ct", "s2"), /not found/);
  const subject = { studentId: "s", section: "subject", subjectId: "m", rating: "Excellent", comment: "Strong work" };
  const classRemark = { studentId: "s", section: "class", ratings: { cleanliness: "Good", homework: "Excellent", punctuality: "Very good", behavior: "Good", participation: "Satisfactory" }, comment: "Keep it up" };
  assert.equal(validateRecordCommand({ revision: 0, action: "report.save", input: subject }).input, subject);
  assert.throws(() => validateRecordCommand({ revision: 0, action: "report.save", input: { ...classRemark, ratings: { unknown: "Good" } } }));
  await assert.rejects(save("ct", 0, subject), /assigned subject teacher/);
  await assert.rejects(save("math", 0, classRemark), /class teacher/);
  await assert.rejects(save("ct", 0, classRemark, "Management"), /teacher access/);
  await assert.rejects(save("math", 0, { ...subject, rating: "Unknown" }), /valid rating/);
  await assert.rejects(save("ct", 0, { ...classRemark, ratings: { unknown: "Good" } }), /valid class ratings/);
  assert.equal((await save("math", 0, subject)).revision, 1);
  assert.equal((await save("ct", 0, classRemark)).revision, 1, "Independent sections can be saved concurrently");
  assert.equal((await save("math", 0, subject)).conflict, true);
  assert.equal((await save("math", 1, { ...subject, rating: "Good" })).revision, 2);
  const final = await query("Teacher", "ct");
  assert.equal(final.subjects.find(s => s.subjectId === "m").rating, "Good");
  assert.deepEqual(final.classRemark.ratings, classRemark.ratings);
  assert.equal((await db.query("select revision from school_workspaces where id='main'")).rows[0].revision, 3);
  // IT enters every remark for the teachers, in any class, but each stays the
  // assigned teacher's remark.
  const it = await query("IT", null);
  assert.equal(it.classRemark.canEdit, true);
  assert.ok(it.subjects.every(subject => subject.canEdit), "IT may enter every subject remark");
  assert.equal((await query("IT", null, "s2")).studentName, "Ali", "IT sees every class");
  assert.equal((await query("IT", null, "s4")).classRemark.canEdit, false, "Inactive students stay locked");
  assert.equal((await query("IT", null, "s3")).classRemark.canEdit, false, "No class teacher, nothing to enter");
  assert.equal((await save(null, 2, { ...subject, rating: "Very good" }, "IT")).revision, 3);
  assert.equal((await save(null, 1, { ...classRemark, comment: "Entered by IT" }, "IT")).revision, 2);
  assert.equal((await save(null, 2, subject, "IT")).conflict, true, "IT is told when a teacher saved first");
  assert.equal((await save("math", 2, subject)).conflict, true, "A teacher is told when IT saved first");
  const owners = (await db.query("select (select teacher_id from school_subject_remarks where subject_id='m') subject, (select teacher_id from school_class_remarks where student_id='s') class")).rows[0];
  assert.deepEqual(owners, { subject: "math", class: "ct" }, "Remarks entered by IT stay with the teacher");
  const audit = (await db.query("select count(*)::int n from school_audit_events where action='report.save' and actor_id=$1", [actor])).rows[0].n;
  assert.equal(audit, 5, "Every save is audited with the account that made it");
  await assert.rejects(save(null, 0, { ...classRemark, studentId: "s3" }, "IT"), /class teacher/);
  await assert.rejects(save(null, 0, { ...subject, studentId: "s4" }, "IT"), /not found/);
  await assert.rejects(save(null, 0, { ...subject, subjectId: "nope" }, "IT"), /Subject not found/);
  await assert.rejects(save("ct", 0, classRemark, "Parent"), /teacher access/);
  assert.equal((await query("Teacher", "math")).subjects.find(s => s.subjectId === "e").canEdit, false, "Teachers keep their own limits");
  assert.equal((await db.query("select has_function_privilege('authenticated','school_student_report(text,text,text,text)','execute') allowed")).rows[0].allowed, false);
  assert.equal((await db.query("select has_table_privilege('authenticated','school_subject_remarks','select') allowed")).rows[0].allowed, false);
  console.log("Student report permissions (teachers and IT), ratings, attendance, independent saves and conflicts passed.");
} finally { await db.close(); }
