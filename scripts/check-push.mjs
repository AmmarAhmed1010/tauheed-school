import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

const db = new PGlite();
try {
  await db.exec("create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users(id uuid primary key);");
  for (const file of ["202612190001_school.sql", "202612200001_parent_roles.sql", "202612200002_master_schema.sql",
    "202612200003_master_functions.sql", "202612200004_on_demand_records.sql", "202612200005_single_school.sql",
    "202612200006_student_reports.sql", "202612200007_scan_payments_print.sql", "202612200008_parent_access.sql",
    "202612200009_fee_schedule.sql", "202612200010_report_publication.sql", "202612200011_term_results.sql",
    "202612200012_notice_targets.sql", "202612200013_push_devices.sql",
    "202612200014_instant_push.sql", "202612200015_push_targeting.sql",
    "202612200016_attendance_upsert.sql"])
    await db.exec(await readFile(new URL("../supabase/migrations/" + file, import.meta.url), "utf8"));

  const ids = { parent: "00000000-0000-0000-0000-00000000000a", other: "00000000-0000-0000-0000-00000000000b",
    teacher: "00000000-0000-0000-0000-00000000000c", admin: "00000000-0000-0000-0000-00000000000d" };
  for (const id of Object.values(ids)) await db.query("insert into auth.users values ($1)", [id]);
  await db.exec(`
    insert into school_workspaces(id) values ('main');
    insert into school_branches(school_id,id,sort_index,name,address,active) values ('main','b',0,'School','',true);
    insert into school_teachers(school_id,id,sort_index,name,branch_id,status) values ('main','ct',0,'Class teacher','b','Active');
    insert into school_classes(school_id,id,sort_index,name,branch_id,teacher_id) values ('main','c',0,'Class 1','b','ct');
    insert into school_students(school_id,id,sort_index,name,class_id,roll,status,monthly_fee,admission_date) values
      ('main','s',0,'Hammad','c','1','Active',5000,'2025-06-01'),
      ('main','s2',0,'Zainab','c','2','Active',5000,'2025-06-01');
    insert into school_accounts(user_id,role,person_id) values
      ('${ids.parent}','Parent',null),('${ids.other}','Parent',null),
      ('${ids.teacher}','Teacher','ct'),('${ids.admin}','Management',null);
    insert into parent_children(user_id,student_id) values ('${ids.parent}','s'),('${ids.other}','s2');
  `);
  const register = async (user, token, platform = "android") => (await db.query(
    "select school_register_push_device('main',$1::uuid,$2,$3) result", [user, token, platform])).rows[0].result;
  const due = async (limit = 50) => (await db.query("select school_push_due('main',$1) result", [limit])).rows[0].result.items;
  const pending = async () => (await db.query("select count(*)::int n from school_push_outbox where settled_at is null")).rows[0].n;
  const day = (await db.query("select (now() at time zone 'Asia/Karachi')::date d")).rows[0].d.toISOString().slice(0, 10);

  // Registration.
  assert.deepEqual(await register(ids.parent, "ExponentPushToken[a]"), { registered: true });
  await register(ids.teacher, "ExponentPushToken[t]", "ios");
  // One install is one account: signing in as somebody else moves the token.
  await register(ids.other, "ExponentPushToken[a]");
  assert.equal((await db.query("select user_id from school_push_devices where token='ExponentPushToken[a]'")).rows[0].user_id, ids.other);
  await register(ids.parent, "ExponentPushToken[a]");
  assert.equal((await db.query("select count(*)::int n from school_push_devices")).rows[0].n, 2);
  await assert.rejects(register("00000000-0000-0000-0000-0000000000ff", "x"), /School account required/);
  await assert.rejects(register(ids.parent, ""), /device token is required/);
  await assert.rejects(register(ids.parent, "y", "blackberry"), /Unknown device platform/);

  // Attendance queues one message per register, to the parents of the children
  // actually marked absent or late.
  await db.exec(`
    insert into school_attendance_registers(school_id,id,sort_index,class_id,date) values ('main','r',0,'c','${day}');
    insert into school_attendance_marks(school_id,id,sort_index,register_id,student_id,status) values
      ('main','r:s',0,'r','s','Absent'),('main','r:s2',1,'r','s2','Present');
  `);
  assert.equal(await pending(), 1, "one message per register, not per mark");
  let batch = await due();
  assert.equal(batch.length, 1);
  assert.deepEqual(batch[0].tokens, ["ExponentPushToken[a]"], "only the absent child's parent");
  assert.match(batch[0].body, /absent or late/);
  await db.query("select school_push_settle('main',$1::bigint[],null)", [[batch[0].id]]);

  // Late counts too, and a re-save while a message is still waiting coalesces.
  await db.exec("update school_attendance_marks set status='Late' where id='r:s2'");
  await db.exec("update school_attendance_marks set status='Late' where id='r:s2'");
  assert.equal(await pending(), 1, "a repeat of the same event does not notify twice");
  // The message belongs to Zainab, so it reaches Zainab's parent and nobody
  // else. Addressing the whole register notified every absent child's parent
  // whenever any one mark was touched.
  await register(ids.other, "ExponentPushToken[b]");
  batch = await due();
  assert.deepEqual(batch[0].tokens, ["ExponentPushToken[b]"], "only the marked child's own parent");
  await db.query("select school_forget_push_device('main',$1::uuid,'ExponentPushToken[b]')", [ids.other]);
  await db.query("select school_push_settle('main',$1::bigint[],null)", [[batch[0].id]]);

  // Saving the same register again must not notify anybody either. The write
  // used to delete every mark and insert it afresh, which read as a brand new
  // absence for every child in the class.
  const save = marks => db.query(`select school_write_records('main','Teacher','ct',null,
    (select revision from school_workspaces where id='main'),'attendance.save',$1::jsonb)`,
    [JSON.stringify({ classId: 'c', date: day, marks })]);
  await save({ s: 'Absent', s2: 'Present' });
  const afterFirst = await pending();
  await save({ s: 'Absent', s2: 'Present' });
  assert.equal(await pending(), afterFirst, "saving the same register again notifies nobody");
  await save({ s: 'Absent', s2: 'Late' });
  assert.equal(await pending(), afterFirst + 1, "but a mark that changes does notify");
  await db.query("select school_push_settle('main',(select coalesce(array_agg(id),'{}') from school_push_outbox where settled_at is null),null)");

  // The snapshot path rewrites whole relations on every save, so a save that
  // has nothing to do with attendance still updates every mark. That must not
  // notify anybody: this is what flooded parents on the live site.
  await db.exec("update school_attendance_marks set status=status");
  assert.equal(await pending(), 0, "rewriting unchanged marks notifies nobody");
  await db.exec("update school_attendance_marks set register_id=register_id");
  assert.equal(await pending(), 0, "and neither does touching another column");

  // A publication notifies whoever the notice targets, resolved at send time.
  await db.query(`insert into school_notices(school_id,id,sort_index,title,content,audience,date,status)
    values('main','n',0,'Sports day','Bring kit','Whole school',$1,'Draft')`, [day]);
  assert.equal(await pending(), 0, "a draft notifies nobody");
  await db.exec("update school_notices set status='Published' where id='n'");
  assert.equal(await pending(), 1);
  await db.exec("insert into school_notice_targets(school_id,notice_id,kind,ref_id) values('main','n','all_staff','')");
  batch = await due();
  assert.deepEqual(batch[0].tokens, ["ExponentPushToken[t]"], "a staff notice reaches teachers");
  assert.equal(batch[0].title, "Sports day");
  await db.query("select school_push_settle('main',$1::bigint[],null)", [[batch[0].id]]);
  await db.exec("update school_notices set title='Sports day II' where id='n'");
  assert.equal(await pending(), 0, "editing a published notice does not notify again");

  // A linking change after the event is respected, because tokens resolve late.
  await db.exec("update school_attendance_marks set status='Absent' where id='r:s2'");
  await db.query("insert into parent_children(user_id,student_id) values ($1,'s2')", [ids.parent]);
  await db.query("delete from parent_children where user_id=$1", [ids.other]);
  batch = await due();
  assert.deepEqual(batch[0].tokens, ["ExponentPushToken[a]"]);
  await db.query("select school_push_settle('main',$1::bigint[],null)", [[batch[0].id]]);

  // A leave decision reaches whoever filed it. `person` holds a display name,
  // which is why this fixture spells it out: matching the account against that
  // column looked right here, where the fixture's id and name were both 'ct',
  // and never matched a single real request.
  await db.query(`insert into school_requests(school_id,id,sort_index,name,branch_id,person,from_date,to_date,reason,status,requester_role,requester_id)
    values('main','q',0,'Class teacher','b','Class teacher',$1,$1,'Unwell','Pending','Teacher','ct')`, [day]);
  assert.equal(await pending(), 0, "a pending request notifies nobody");
  await db.exec("update school_requests set status='Approved' where id='q'");
  batch = await due();
  assert.equal(batch.length, 1);
  assert.deepEqual(batch[0].tokens, ["ExponentPushToken[t]"]);
  assert.match(batch[0].body, /approved/);
  await db.query("select school_push_settle('main',$1::bigint[],null)", [[batch[0].id]]);

  // The case the school actually has: a parent files leave for a child, so the
  // decision answers the parent. Students have no logins of their own.
  await db.query(`insert into school_requests(school_id,id,sort_index,name,branch_id,person,from_date,to_date,reason,status,requester_role,requester_id)
    values('main','q2',0,'Student leave','b','Hammad',$1,$1,'Appointment','Pending','Parent','s')`, [day]);
  assert.equal(await pending(), 0, "a pending request notifies nobody");
  await db.exec("update school_requests set status='Rejected' where id='q2'");
  batch = await due();
  assert.deepEqual(batch[0].tokens, ["ExponentPushToken[a]"], "the parent who filed it hears back");
  assert.equal(batch[0].title, "Student leave rejected");
  await db.query("select school_push_settle('main',$1::bigint[],null)", [[batch[0].id]]);

  // The lease. Every write drains the outbox, so two requests can drain at the
  // same moment; without a lease they would both send the same message.
  await db.exec("update school_attendance_marks set status='Late' where id='r:s'");
  const stuck = (await due())[0].id;
  assert.equal((await due()).length, 0, "a claimed message is not offered to a second drain");
  const age = id => db.query("update school_push_outbox set claimed_at = now() - interval '2 hours' where id=$1", [id]);
  await age(stuck);
  assert.equal((await due())[0]?.id, stuck, "and is offered again once its lease runs out");

  // Giving up: a message is retried, then settled rather than kept for ever.
  for (let attempt = 0; attempt < 20; attempt++) { await age(stuck); await due(); }
  assert.equal(await pending(), 0, "a message that keeps failing is given up on");
  assert.match((await db.query("select last_error from school_push_outbox where id=$1", [stuck])).rows[0].last_error,
    /Gave up after 20 attempts/);

  // A failure is held, not retired. Settling one was the original fault: it
  // left the scheduled run with nothing to retry.
  await db.exec("update school_attendance_marks set status='Absent' where id='r:s'");
  const held = (await due())[0].id;
  await db.query("select school_push_fail('main',$1::bigint[],'Expo was unreachable')", [[held]]);
  assert.equal(await pending(), 1, "a failed message stays in the outbox");
  await age(held);
  assert.equal((await due())[0]?.id, held, "and the next drain offers it again");
  await db.query("select school_push_settle('main',$1::bigint[],null)", [[held]]);

  // An absence told to a parent the next morning is worse than silence.
  await db.exec("update school_attendance_marks set status='Late' where id='r:s'");
  await db.exec("update school_push_outbox set created_at = now() - interval '13 hours' where settled_at is null");
  assert.equal((await due()).length, 0);
  assert.equal(await pending(), 0, "a message older than twelve hours is abandoned");
  assert.match((await db.query("select last_error from school_push_outbox order by id desc limit 1")).rows[0].last_error,
    /Abandoned after 12 hours/);

  // Expo reports a dead token.
  assert.deepEqual((await db.query("select school_forget_push_tokens('main',$1::text[]) result",
    [["ExponentPushToken[t]"]])).rows[0].result, { removed: 1 });
  assert.deepEqual((await db.query("select school_forget_push_device('main',$1::uuid,'ExponentPushToken[a]') result",
    [ids.parent])).rows[0].result, { removed: 1 });
  assert.deepEqual((await db.query("select school_forget_push_device('main',$1::uuid,'ExponentPushToken[a]') result",
    [ids.other])).rows[0].result, { removed: 0 }, "a device is only given up by the account that holds it");

  // Deleting an account takes its devices with it.
  await register(ids.parent, "ExponentPushToken[z]");
  await db.query("delete from auth.users where id=$1", [ids.parent]);
  assert.equal((await db.query("select count(*)::int n from school_push_devices")).rows[0].n, 0);

  for (const signature of ["public.school_push_due(text,integer)",
    "public.school_register_push_device(text,uuid,text,text)",
    "public.school_queue_push(text,jsonb,text,text,jsonb)"])
    assert.equal((await db.query("select has_function_privilege('authenticated',$1,'execute') allowed", [signature])).rows[0].allowed, false);
  console.log("Passed push: device registration, attendance, notice and leave triggers, late token resolution, coalescing, claim leases, held failures and give-up.");
} finally { await db.close(); }
