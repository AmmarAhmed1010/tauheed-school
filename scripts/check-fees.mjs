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
    "202612200009_fee_schedule.sql"])
    await db.exec(await readFile(new URL("../supabase/migrations/" + file, import.meta.url), "utf8"));
  const actor = "00000000-0000-0000-0000-000000000001";
  await db.query("insert into auth.users values ($1)", [actor]);
  await db.exec(`
    insert into school_workspaces(id) values ('main');
    insert into school_branches(school_id,id,sort_index,name,address,active) values ('main','b',0,'School','',true);
    insert into school_teachers(school_id,id,sort_index,name,branch_id,status) values ('main','t',0,'Teacher','b','Active');
    insert into school_classes(school_id,id,sort_index,name,branch_id,teacher_id) values ('main','c',0,'Class 1','b','t');
    insert into school_students(school_id,id,sort_index,name,class_id,roll,guardian,phone,status,monthly_fee,admission_date) values
      ('main','s1',0,'Hammad','c','1','Guardian','0300','Active',5000,'2026-01-15'),
      ('main','s2',0,'Ali','c','2','Guardian','0300','Active',3000,'2025-06-01'),
      ('main','s3',0,'Left','c','3','Guardian','0300','Inactive',3000,'2025-06-01'),
      ('main','s4',0,'Unpriced','c','4','Guardian','0300','Active',null,'2025-06-01'),
      ('main','s5',0,'Joiner','c','5','Guardian','0300','Active',4000,'2026-03-04');
  `);
  const rev = async () => (await db.query("select revision from school_workspaces where id='main'")).rows[0].revision;
  const generate = async (month, role = "Management") => (await db.query(
    "select school_generate_vouchers('main',$1,$2::uuid,$3) result", [role, actor, month])).rows[0].result;
  const write = async (action, input, revision, role = "Management") => (await db.query(
    "select school_write_records('main',$1,null,$2::uuid,$3,$4,$5::jsonb) result",
    [role, actor, revision, action, JSON.stringify(input)])).rows[0].result;
  const query = async (kind, params = {}, role = "Management", person = null) => (await db.query(
    "select school_query_records('main',$1,$2,$3,$4::jsonb) result",
    [role, person, kind, JSON.stringify(params)])).rows[0].result;
  const parent = async (kind, params, children) => (await db.query(
    "select school_query_records('main','Parent',null,$1,$2::jsonb,$3::text[]) result",
    [kind, JSON.stringify(params), children])).rows[0].result;
  const fees = async month => (await query("fees", { month })).items;
  const voucher = async (student, month) => (await db.query(
    "select id, amount, due_date from school_fees where school_id='main' and student_id=$1 and month=$2",
    [student, month])).rows[0];

  // Automatic generation: one voucher per active, priced student.
  const february = await generate("2026-02");
  assert.equal(february.created, 2, "only s1 and s2 are active, priced and already admitted");
  assert.equal((await voucher("s1", "2026-02")).due_date.toISOString().slice(0, 10), "2026-02-10");
  assert.equal(Number((await voucher("s2", "2026-02")).amount), 3000);
  assert.equal(await voucher("s3", "2026-02"), undefined, "inactive students get no voucher");
  assert.equal(await voucher("s4", "2026-02"), undefined, "a student with no monthly fee is skipped");
  assert.equal(await voucher("s5", "2026-02"), undefined, "a student admitted later is skipped");

  // Retrying a run must not duplicate, and must not bump the revision.
  const settled = await rev();
  assert.equal((await generate("2026-02")).created, 0);
  assert.equal(await rev(), settled);
  assert.equal((await db.query("select count(*)::int n from school_fees where school_id='main' and month='2026-02'")).rows[0].n, 2);

  // Joining after the 1st: the first payment falls due ten days after admission.
  assert.equal((await generate("2026-03")).created, 3);
  assert.equal((await voucher("s5", "2026-03")).due_date.toISOString().slice(0, 10), "2026-03-14",
    "a student admitted on the 4th is due on the 14th");
  assert.equal((await voucher("s1", "2026-03")).due_date.toISOString().slice(0, 10), "2026-03-10");
  // The month a student joined uses the admission schedule.
  assert.equal((await generate("2026-01")).created, 2);
  assert.equal((await voucher("s1", "2026-01")).due_date.toISOString().slice(0, 10), "2026-01-25");

  await assert.rejects(generate("2026-02", "IT"), /management access required/);
  await assert.rejects(generate("2026-2"), /valid month/);

  // Partial payments.
  const target = (await voucher("s1", "2026-02")).id;
  const pay = (amount, requestId, revision, role = "Management") =>
    write("fee.pay", { id: target, requestId, amount, date: "2026-02-05", reference: "Cash" }, revision, role);
  const first = await pay(2000, "00000000-0000-0000-0000-00000000aa01", await rev());
  assert.equal(first.created, 1);
  assert.equal(first.receipt.amount, 2000);
  assert.equal(Number(first.receipt.balance), 3000);
  let listed = (await fees("2026-02")).find(f => f.id === target);
  assert.equal(listed.status, "Part paid");
  assert.equal(Number(listed.balance), 3000);

  await assert.rejects(pay(99999, "00000000-0000-0000-0000-00000000aa02", await rev()), /exceeds the outstanding balance/);
  const second = await pay(3000, "00000000-0000-0000-0000-00000000aa03", await rev());
  assert.equal(Number(second.receipt.balance), 0);
  listed = (await fees("2026-02")).find(f => f.id === target);
  assert.equal(listed.status, "Paid");
  await assert.rejects(pay(100, "00000000-0000-0000-0000-00000000aa04", await rev()), /already paid/);

  // Reversal keeps the original entry and nets the voucher back out.
  const reverse = (paymentId, requestId, revision, reason = "Cheque returned", role = "Management") =>
    write("fee.reverse", { paymentId, requestId, reason }, revision, role);
  await assert.rejects(reverse("00000000-0000-0000-0000-00000000aa01", "00000000-0000-0000-0000-00000000bb01", await rev(), "Cheque returned", "IT"),
    /management access required/);
  await assert.rejects(reverse("00000000-0000-0000-0000-00000000aa01", "00000000-0000-0000-0000-00000000bb01", await rev(), ""), /reason/);
  const reversed = await reverse("00000000-0000-0000-0000-00000000aa01", "00000000-0000-0000-0000-00000000bb01", await rev());
  assert.equal(reversed.id, target);
  listed = (await fees("2026-02")).find(f => f.id === target);
  assert.equal(listed.status, "Part paid", "reversing one of two payments leaves the voucher part paid");
  assert.equal(Number(listed.balance), 2000);
  const rows = (await db.query("select id, amount from school_fee_payments where school_id='main' and fee_id=$1 order by amount", [target])).rows;
  assert.deepEqual(rows.map(r => Number(r.amount)), [-2000, 2000, 3000], "the original payment is preserved beside its contra entry");
  assert.equal((await db.query("select reason from school_payment_reversals where school_id='main' and payment_id=$1",
    ["00000000-0000-0000-0000-00000000aa01"])).rows[0].reason, "Cheque returned");
  // The original receipt is untouched.
  assert.equal((await db.query("select count(*)::int n from school_payment_receipts where school_id='main' and fee_id=$1", [target])).rows[0].n, 2);

  const replayed = await reverse("00000000-0000-0000-0000-00000000aa01", "00000000-0000-0000-0000-00000000bb01", await rev());
  assert.equal(replayed.replayed, true);
  assert.equal(Number((await fees("2026-02")).find(f => f.id === target).balance), 2000, "a replayed reversal does not reverse twice");
  await assert.rejects(reverse("00000000-0000-0000-0000-00000000aa01", "00000000-0000-0000-0000-00000000bb02", await rev()), /already reversed/);
  await assert.rejects(reverse("00000000-0000-0000-0000-00000000bb01", "00000000-0000-0000-0000-00000000bb03", await rev()), /already a reversal/);
  await assert.rejects(reverse("missing", "00000000-0000-0000-0000-00000000bb04", await rev()), /Payment not found/);

  // Fee setup travels with the admission.
  const admission = { name: "New student", classId: "c", roll: "9", guardian: "Guardian", phone: "0300", status: "Active" };
  await assert.rejects(write("student.create", admission, await rev()), /monthly fee/);
  await assert.rejects(write("student.create", { ...admission, monthlyFee: -1, admissionDate: "2026-02-01" }, await rev()), /valid monthly fee/);
  await assert.rejects(write("student.create", { ...admission, monthlyFee: 100, admissionDate: "2099-01-01" }, await rev()), /not in the future/);
  const admitted = await write("student.create", { ...admission, monthlyFee: 1200.5, admissionDate: "2026-02-01" }, await rev());
  const saved = (await db.query("select monthly_fee, admission_date from school_students where school_id='main' and id=$1", [admitted.id])).rows[0];
  assert.equal(Number(saved.monthly_fee), 1200.5);
  assert.equal(saved.admission_date.toISOString().slice(0, 10), "2026-02-01");

  // Changing the amount leaves issued vouchers alone.
  const before = Number((await voucher("s2", "2026-02")).amount);
  await write("student.update", { id: "s2", name: "Ali", classId: "c", roll: "2", guardian: "Guardian", phone: "0300",
    status: "Active", monthlyFee: 7500, admissionDate: "2025-06-01" }, await rev());
  assert.equal(Number((await voucher("s2", "2026-02")).amount), before, "an existing voucher keeps its amount");
  assert.equal((await generate("2026-04")).created, 4);
  assert.equal(Number((await voucher("s2", "2026-04")).amount), 7500, "the next voucher uses the new amount");

  // An edit may carry the fee without the admission date, and vice versa.
  await write("student.update", { id: "s2", name: "Ali", classId: "c", roll: "2", guardian: "Guardian",
    phone: "0300", status: "Active", monthlyFee: 8000 }, await rev());
  const onlyFee = (await db.query("select monthly_fee,admission_date from school_students where school_id='main' and id='s2'")).rows[0];
  assert.equal(Number(onlyFee.monthly_fee), 8000);
  assert.equal(onlyFee.admission_date.toISOString().slice(0, 10), "2025-06-01", "the admission date is left alone");
  await write("student.update", { id: "s2", name: "Ali", classId: "c", roll: "2", guardian: "Guardian",
    phone: "0300", status: "Active", admissionDate: "2025-07-01" }, await rev());
  assert.equal(Number((await db.query("select monthly_fee from school_students where school_id='main' and id='s2'")).rows[0].monthly_fee), 8000,
    "the fee is left alone");

  // Fee setup is School Admin only.
  assert.equal(Number((await query("student", { id: "s1" })).record.monthlyFee), 5000);
  assert.ok(!("monthlyFee" in (await query("student", { id: "s1" }, "Teacher", "t")).record));
  assert.ok(!("monthlyFee" in (await query("student", { id: "s1" }, "IT")).record));
  const listedStudents = (await query("students", { q: "Hammad" })).items;
  assert.equal(Number(listedStudents.find(s => s.id === "s1").monthlyFee), 5000);

  // Parents read their own child's vouchers and receipts, and nothing else.
  const mine = await parent("student-fees", { id: "s1" }, ["s1"]);
  assert.ok(mine.length >= 3 && mine.every(f => f.dueDate));
  assert.ok(mine.some(f => f.payments.some(p => p.amount < 0)), "a reversal is visible in the family's history");
  await assert.rejects(parent("student-fees", { id: "s2" }, ["s1"]), /Student not found/);
  const one = await parent("fee", { id: target }, ["s1"]);
  assert.equal(one.record.id, target);
  assert.ok(!("monthlyFee" in one.student));
  await assert.rejects(parent("fee", { id: target }, ["s2"]), /Voucher not found/);
  const collection = await parent("fee-collection", { id: target }, ["s1"]);
  assert.equal(collection.receipts.length, 2);
  await assert.rejects(parent("fee-collection", { id: target }, ["s2"]), /Voucher not found/);
  await assert.rejects(parent("fee-summary", {}, ["s1"]), /Access denied/);

  // Commands validate before they reach the database.
  const reversal = { action: "fee.reverse", revision: 1, input: { paymentId: "p", requestId: "00000000-0000-0000-0000-00000000bb01", reason: "Wrong voucher" } };
  assert.deepEqual(validateRecordCommand(reversal), reversal);
  assert.throws(() => validateRecordCommand({ ...reversal, input: { ...reversal.input, reason: "" } }));
  const run = { action: "fees.generate", revision: 1, input: { month: "2026-05" } };
  assert.deepEqual(validateRecordCommand(run), run);
  assert.throws(() => validateRecordCommand({ ...run, input: { month: "2026-5" } }), /valid month/);

  // The legacy whole-workspace snapshot carries the new columns, and a whole-row
  // save through it can never blank them.
  const snapshot = (await db.query("select school_read_workspace('main') data")).rows[0].data.data;
  const snapStudent = snapshot.students.find(s => s.id === "s1");
  assert.equal(Number(snapStudent.monthlyFee), 5000);
  assert.equal(snapStudent.admissionDate, "2026-01-15");
  assert.equal(snapshot.fees.find(f => f.studentId === "s2" && f.month === "2026-02").dueDate, "2026-02-10");
  await db.query("select school_sync_relation('main','school_students',$1::jsonb)",
    [JSON.stringify(snapshot.students.map(s => ({ ...s, monthlyFee: null, admissionDate: null })))]);
  assert.equal(Number((await db.query("select monthly_fee from school_students where school_id='main' and id='s1'")).rows[0].monthly_fee), 5000);
  assert.equal((await db.query("select admission_date from school_students where school_id='main' and id='s1'")).rows[0].admission_date.toISOString().slice(0, 10), "2026-01-15");

  assert.equal((await db.query("select has_function_privilege('authenticated','public.school_generate_vouchers(text,text,uuid,text)','execute') allowed")).rows[0].allowed, false);
  console.log("Passed fees: monthly generation, retry safety, admission due dates, partial payments, overpayment rejection, reversal and replay, fee setup scope, snapshot round trip and parent voucher access.");
} finally { await db.close(); }
