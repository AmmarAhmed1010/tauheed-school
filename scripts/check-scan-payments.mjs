import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import sharp from "sharp";
import { prepareStudentPhoto } from "../lib/student-photo.ts";
import { rollOrder, voucherPages, reportOverflows } from "../lib/class-print.ts";

const db = new PGlite();
const actor = "00000000-0000-0000-0000-000000000001";
const request = "00000000-0000-0000-0000-000000000002";
try {
  await db.exec("create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users(id uuid primary key);");
  for (const file of ["202612190001_school.sql","202612200001_parent_roles.sql","202612200002_master_schema.sql",
    "202612200003_master_functions.sql","202612200004_on_demand_records.sql","202612200005_single_school.sql","202612200006_student_reports.sql"])
    await db.exec(await readFile(new URL("../supabase/migrations/" + file, import.meta.url), "utf8"));
  await db.exec(`
    insert into school_workspaces(id,metadata) values ('main','{"version":1,"academic":{}}');
    insert into school_branches(school_id,id,sort_index,name,address,active) values ('main','b',0,'Tauheed School','School address',true);
    insert into school_teachers(school_id,id,sort_index,name,branch_id,status) values ('main','t',0,'Teacher','b','Active'),('main','other',0,'Other','b','Active');
    insert into school_classes(school_id,id,sort_index,name,branch_id,teacher_id) values ('main','c',0,'Class 1','b','t'),('main','c2',0,'Class 2','b','other');
    insert into school_students(school_id,id,sort_index,name,class_id,roll,status) values
      ('main','s',0,'Student One','c','1','Active'),('main','s2',0,'Student Two','c2','2','Active');
    insert into school_fees(school_id,id,sort_index,student_id,month,amount) values
      ('main','f',0,'s','2026-12',100),('main','old',0,'s','2026-11',50);
    insert into school_fee_payments(school_id,id,sort_index,fee_id,amount,date,reference)
      values ('main','historical',0,'f',25,'2026-12-01','Old partial');
  `);
  await db.exec(await readFile(new URL("../supabase/migrations/202612200007_scan_payments_print.sql", import.meta.url), "utf8"));
  async function one(sql, args = []) { return (await db.query(sql, args)).rows[0].result; }
  const codes = (await db.query("select id,scan_code from school_students union all select id,scan_code from school_fees")).rows;
  assert.equal(new Set(codes.map(x => x.scan_code)).size, 4);
  const student = codes.find(x => x.id === "s").scan_code, voucher = codes.find(x => x.id === "f").scan_code;
  await db.exec("update school_students set name='Updated name' where id='s'");
  assert.equal((await db.query("select scan_code from school_students where id='s'")).rows[0].scan_code, student);
  await assert.rejects(db.exec("update school_students set scan_code='S000000ZZ' where id='s'"), /cannot change/);
  const scan = (role, person, code) => one("select school_scan_lookup('main',$1,$2,$3) result", [role, person, code]);
  assert.deepEqual(await scan("Management", null, student), { kind: "student", id: "s" });
  assert.deepEqual(await scan("Management", null, voucher), { kind: "fee", id: "f" });
  assert.equal((await scan("Teacher", "t", student)).id, "s");
  await assert.rejects(scan("Teacher", "other", student), /access denied/);
  await assert.rejects(scan("Teacher", "t", voucher), /access required/);
  await assert.rejects(scan("Parent", null, student), /access denied/);
  await assert.rejects(scan("Management", null, "SZZZZZZZZ"), /not found/);
  await assert.rejects(scan("Management", null, "invalid"), /Invalid/);
  const collection = () => one("select school_fee_collection('main','Management','f') result");
  assert.equal((await collection()).receipts.length, 1);
  assert.equal((await collection()).otherDues, 50);
  const pay = (amount, req = request, revision = 0, role = "Management") => one(
    "select school_write_records('main',$1,null,$2::uuid,$3,'fee.pay',$4::jsonb) result",
    [role, actor, revision, JSON.stringify({ id: "f", requestId: req, amount, date: "2026-12-01", reference: "Cash", cashier: "Cashier" })]);
  await assert.rejects(pay(74), /equal/);
  await assert.rejects(pay(76), /equal/);
  await assert.rejects(pay(75, request, 0, "Teacher"), /access required/);
  const saved = await pay(75);
  assert.equal(saved.receipt.cashier, "Cashier");
  assert.equal(saved.receipt.balance, 0);
  assert.equal(saved.receipt.otherDues, 50);
  assert.equal(saved.receipt.schoolAddress, "School address");
  const replay = await pay(75);
  assert.equal(replay.replayed, true);
  assert.equal(replay.receipt.number, saved.receipt.number);
  await assert.rejects(pay(74), /does not match/);
  const next = "00000000-0000-0000-0000-000000000003";
  assert.equal((await pay(75, next, 0)).conflict, true);
  await assert.rejects(pay(75, next, 1), /already paid/);
  assert.equal((await collection()).receipts.length, 2);
  assert.equal((await db.query("select count(*)::int n from school_fee_payments where fee_id='f'")).rows[0].n, 2);
  assert.equal((await collection()).receipts.find(r => r.number === saved.receipt.number).amount, 75);
  assert.equal((await db.query("select coalesce(sum(amount),0)::int n from school_fee_payments where fee_id='old'")).rows[0].n, 0);
  const png = await sharp({ create: { width: 800, height: 900, channels: 3, background: "#476982" } }).png().toBuffer();
  await assert.rejects(prepareStudentPhoto(Buffer.from("not an image")));
  await assert.rejects(prepareStudentPhoto(await sharp(png).resize(20,20).png().toBuffer()));
  const jpeg = await prepareStudentPhoto(png);
  assert.equal((await sharp(jpeg).metadata()).width, 600);
  const photo = async (role, person, image = null, remove = false, version) => {
    if ((image || remove) && version === undefined)
      version = (await one("select school_photo('main','Management',null,'s') result")).version;
    return one("select school_photo('main',$1,$2,'s',$3,$4,$5,$6::uuid) result",
      [role, person, image, remove, version || null, actor]);
  };
  await assert.rejects(photo("Teacher", "t", jpeg.toString("base64")), /management access/);
  await photo("Management", null, jpeg.toString("base64"));
  await assert.rejects(photo("Management", null, jpeg.toString("base64"), false, ""), /Photo changed/);
  assert.ok((await photo("Teacher", "t")).image);
  await assert.rejects(photo("Teacher", "other"), /not found/);
  const replacement = await prepareStudentPhoto(await sharp(png).modulate({ brightness: .6 }).png().toBuffer());
  await photo("Management", null, replacement.toString("base64"));
  assert.notEqual((await photo("Management", null)).image, jpeg.toString("base64"));
  await photo("Management", null, null, true);
  assert.equal((await photo("Management", null)).image, null);
  const snapshot = await one("select school_read_workspace('main') result");
  const altered = structuredClone(snapshot.data);
  altered.fees[0].payments.push({ id: "bypass", amount: 1, date: "2026-12-01", reference: "Cash" });
  await assert.rejects(one("select school_commit_workspace('main',$1,$2::jsonb,$3::uuid) result",
    [snapshot.revision, JSON.stringify(altered), actor]), /fee collection/);
  snapshot.data.students.find(s => s.id === "s").name = "Legacy edit";
  const shape = (await db.query("select jsonb_typeof($1::jsonb) kind, $1::jsonb->>'version' version, jsonb_typeof($1::jsonb->'academic') academic", [JSON.stringify(snapshot.data)])).rows[0];
  assert.deepEqual(shape, { kind: "object", version: "1", academic: "object" });
  await one("select school_commit_workspace('main',$1,$2::jsonb,$3::uuid) result",
    [snapshot.revision, JSON.stringify(snapshot.data), actor]);
  assert.equal((await scan("Management", null, student)).id, "s");
  assert.equal((await scan("Management", null, voucher)).id, "f");
  for (const table of ["school_payment_receipts","school_student_photos"])
    assert.equal((await db.query("select has_table_privilege('authenticated',$1,'select') allowed", [table])).rows[0].allowed, false);
  assert.equal((await db.query("select has_function_privilege('authenticated','school_confirm_payment(text,text,uuid,bigint,jsonb)','execute') allowed")).rows[0].allowed, false);
  const ordered = [{id:"c",roll:"10"},{id:"a",roll:"1"},{id:"b",roll:"2"}].sort(rollOrder);
  assert.deepEqual(voucherPages(ordered).map(p => p.map(x => x?.id)), [["a","b"],["c",undefined]]);
  assert.equal(voucherPages(Array.from({length:30},(_,i)=>i)).length, 15);
  assert.equal(reportOverflows({scrollHeight:102,clientHeight:100,scrollWidth:100,clientWidth:100}), true);
  assert.equal(reportOverflows({scrollHeight:100,clientHeight:100,scrollWidth:100,clientWidth:100}), false);
  console.log("Scan permissions, full payments, replay, receipts, photos and print ordering passed.");
} finally { await db.close(); }
