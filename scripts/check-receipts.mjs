import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import sharp from "sharp";
import { BarcodeFormat, BinaryBitmap, DecodeHintType, HybridBinarizer, RGBLuminanceSource, MultiFormatReader } from "@zxing/library";
import { monthLabel } from "../lib/management.ts";
import { amountInWords, receiptFooter, receiptPaper, receiptSections, receiptStatus, receivedBy } from "../lib/receipt.ts";
import { scanBarcode } from "../lib/scan-barcode.ts";
import { scanBarcode as phoneBarcode, barcodeSvg } from "../mobile/src/features/workspace/scan-barcode.ts";

// Read as a counter scanner set to Code 128 does. With every format on, this
// software reader can find a false EAN-8 inside Code 128 bars, which a hardware
// scanner's quiet-zone checks reject.
function decode(rgba, width, height) {
  const gray = new Uint8ClampedArray(width * height);
  for (let i = 0; i < gray.length; i++) gray[i] = (rgba[i * 4] + 2 * rgba[i * 4 + 1] + rgba[i * 4 + 2]) / 4;
  const reader = new MultiFormatReader();
  reader.setHints(new Map([[DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.CODE_128]]]));
  return reader.decodeWithState(new BinaryBitmap(new HybridBinarizer(new RGBLuminanceSource(gray, width, height)))).getText();
}
// Draw the vector bars straight at the printer's pixel size, as a print
// driver does, then read them back.
async function raster(svg, width, height) {
  const sized = svg.replace(/^<svg /, `<svg width="${width}" height="${height}" `).replace(/ style="[^"]*"/, "");
  return decode(await sharp(Buffer.from(sized)).flatten({ background: "#fff" }).ensureAlpha().raw().toBuffer(), width, height);
}
// The same bars with softened edges, starting part of a dot off the grid, as
// a print path that smooths shapes draws them.
async function softened(code, moduleMm, dpi, offset) {
  const barcode = scanBarcode(code), scale = moduleMm / 25.4 * dpi;
  const width = Math.ceil(barcode.width * scale + 2), height = Math.round(9 / 25.4 * dpi);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="${width}" height="${height}" fill="white"/><g transform="translate(${offset} 0) scale(${scale} ${height})"><path d="${barcode.path}" fill="black"/></g></svg>`;
  return decode(await sharp(Buffer.from(svg)).flatten({ background: "#fff" }).ensureAlpha().raw().toBuffer(), width, height);
}

// Amounts in words, the way Pakistani receipts write them.
assert.equal(amountInWords(3500), "Rupees Three Thousand Five Hundred Only");
assert.equal(amountInWords(100), "Rupees One Hundred Only");
assert.equal(amountInWords(19), "Rupees Nineteen Only");
assert.equal(amountInWords(0.5), "Rupees Zero and Fifty Paisa Only");
assert.equal(amountInWords(125000), "Rupees One Lakh Twenty Five Thousand Only");
assert.equal(amountInWords(10000000), "Rupees One Crore Only");
assert.equal(amountInWords(1234567.89), "Rupees Twelve Lakh Thirty Four Thousand Five Hundred Sixty Seven and Eighty Nine Paisa Only");
assert.equal(amountInWords(2250.1), "Rupees Two Thousand Two Hundred Fifty and Ten Paisa Only");
assert.equal(amountInWords(999999999999.99),
  "Rupees Ninety Nine Thousand Nine Hundred Ninety Nine Crore Ninety Nine Lakh Ninety Nine Thousand Nine Hundred Ninety Nine and Ninety Nine Paisa Only");
assert.equal(monthLabel("2026-12"), "December 2026");
assert.equal(monthLabel("2026-01"), "January 2026");
assert.equal(monthLabel("Term 1"), "Term 1");
assert.equal(receivedBy("Historical record"), "School office");
assert.equal(receivedBy("00000000-0000-0000-0000-000000000001"), "School office");
assert.equal(receivedBy("Umer Farooq"), "Umer Farooq");

// The new snapshot fields, from the database, for a part payment and the rest.
const db = new PGlite();
try {
  await db.exec("create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users(id uuid primary key);");
  for (const file of ["202612190001_school.sql", "202612200001_parent_roles.sql", "202612200002_master_schema.sql",
    "202612200003_master_functions.sql", "202612200004_on_demand_records.sql", "202612200005_single_school.sql",
    "202612200006_student_reports.sql", "202612200007_scan_payments_print.sql", "202612200008_parent_access.sql",
    "202612200009_fee_schedule.sql", "202612260019_thermal_receipts.sql"])
    await db.exec(await readFile(new URL("../supabase/migrations/" + file, import.meta.url), "utf8"));
  const actor = "00000000-0000-0000-0000-000000000001";
  await db.query("insert into auth.users values ($1)", [actor]);
  await db.exec(`
    insert into school_workspaces(id) values ('main');
    insert into school_branches(school_id,id,sort_index,name,address,phone,active) values ('main','b',0,'Main campus','North district, Karachi','021-34920010',true);
    insert into school_teachers(school_id,id,sort_index,name,branch_id,status) values ('main','t',0,'Teacher','b','Active');
    insert into school_classes(school_id,id,sort_index,name,branch_id,teacher_id) values ('main','c',0,'Class 8 A','b','t');
    insert into school_students(school_id,id,sort_index,name,class_id,roll,guardian,father_name,phone,status) values
      ('main','s1',0,'Amina Khan','c','12','Sana Khan','Imran Khan','03000000101','Active'),
      ('main','s2',0,'Ali Raza','c','13','Hina Raza',null,'03000000102','Active');
    insert into school_fees(school_id,id,sort_index,student_id,month,amount) values
      ('main','f1',0,'s1','2026-12',3500),('main','f0',0,'s1','2026-11',1000),('main','f2',0,'s2','2026-12',2000);
  `);
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Karachi" }).format(new Date());
  const rev = async () => (await db.query("select revision from school_workspaces where id='main'")).rows[0].revision;
  let request = 10;
  const pay = async (fee, amount, reference = "Cash") => (await db.query(
    "select school_write_records('main','Management',null,$1::uuid,$2,'fee.pay',$3::jsonb) result",
    [actor, await rev(), JSON.stringify({ id: fee, requestId: `00000000-0000-0000-0000-0000000000${request++}`, amount, date: day,
      reference, cashier: "Umer Farooq" })])).rows[0].result.receipt;
  const codes = Object.fromEntries((await db.query("select id,scan_code from school_students union all select id,scan_code from school_fees")).rows
    .map(row => [row.id, row.scan_code]));

  const part = await pay("f1", 1500, "Bank deposit · 4471");
  assert.equal(part.campus, "Main campus");
  assert.equal(part.schoolAddress, "North district, Karachi");
  assert.equal(part.studentCode, codes.s1);
  assert.equal(part.voucher, codes.f1);
  assert.equal(part.fatherName, "Imran Khan");
  assert.equal(part.guardian, "Sana Khan");
  assert.equal(Number(part.feeAmount), 3500);
  assert.equal(Number(part.paidBefore), 0);
  assert.equal(Number(part.amount), 1500);
  assert.equal(Number(part.balance), 2000);
  assert.equal(Number(part.otherDues), 1000);
  assert.equal(part.dueDate, "2026-12-10");
  assert.equal(part.cashier, "Umer Farooq");
  assert.equal(receiptStatus(part), "PART PAYMENT");

  const rest = await pay("f1", 2000);
  assert.equal(Number(rest.paidBefore), 1500);
  assert.equal(Number(rest.balance), 0);
  assert.equal(receiptStatus(rest), "PAID IN FULL");
  const restRows = receiptSections(rest).flat();
  const value = label => restRows.find(row => row.label === label)?.value;
  assert.equal(value("Father's name"), "Imran Khan");
  assert.equal(value("Fee month"), "December 2026");
  assert.equal(value("Due date"), "10 Dec 2026");
  assert.equal(value("Voucher total"), "Rs 3,500");
  assert.equal(value("Paid before"), "Rs 1,500");
  assert.equal(value("PAID NOW"), "Rs 2,000");
  assert.equal(value("Balance left"), "Rs 0");
  assert.equal(value("Status"), "PAID IN FULL");
  assert.equal(value("Other unpaid fees"), "Rs 1,000");
  assert.equal(value("Student code"), codes.s1);
  assert.deepEqual(receiptFooter(rest), [{ label: "Payment method", value: "Cash" }, { label: "Received by", value: "Umer Farooq" }]);

  // Without a father's name the parent or guardian is shown instead.
  const other = await pay("f2", 2000);
  const otherRows = receiptSections(other).flat();
  assert.equal(otherRows.find(row => row.label === "Father's name"), undefined);
  assert.equal(otherRows.find(row => row.label === "Parent/guardian")?.value, "Hina Raza");
  assert.equal(otherRows.find(row => row.label === "Other unpaid fees"), undefined);

  // The collection returns the stored snapshot unchanged.
  const collection = (await db.query("select school_fee_collection('main','Management','f1') result")).rows[0].result;
  assert.deepEqual(collection.receipts.map(r => r.number), [part.number, rest.number]);
  assert.equal(collection.receipts[0].fatherName, "Imran Khan");
} finally { await db.close(); }

// A receipt saved before migration 019 prints only the details it has.
const older = { number: "R00000002", paymentId: "p", feeId: "f", voucher: "V0000001A", studentName: "Amina Khan", className: "Class 8 A",
  roll: "12", month: "2026-12", amount: 2250, reference: "Demo receipt 016", date: "2026-12-22", recordedAt: "2026-12-22T07:00:00+00:00",
  cashier: "Historical record", balance: 1250, otherDues: 0 };
const olderLabels = receiptSections(older).flat().map(row => row.label);
for (const missing of ["Father's name", "Parent/guardian", "Student code", "Due date", "Voucher total", "Paid before", "Other unpaid fees"])
  assert.ok(!olderLabels.includes(missing), missing);
assert.deepEqual(olderLabels.slice(0, 3), ["Receipt no.", "Paid on", "Recorded"]);
assert.ok(olderLabels.includes("PAID NOW") && olderLabels.includes("Status"));
assert.equal(receiptFooter(older)[1].value, "School office");

// The receipt barcode, drawn at the printed size and read back at a thermal
// head's 203 dpi, at 180 and at 300 dpi, for both paper widths.
for (const code of ["V0000001A", "V000000NG", "VZZZZZZZZ", "S0000009Q"]) {
  const barcode = scanBarcode(code);
  for (const width of [80, 58]) {
    const { print, module } = receiptPaper[width];
    assert.ok(barcode.width * module <= print, `${code} fits ${width} mm paper`);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${barcode.width} 1" preserveAspectRatio="none"><rect width="${barcode.width}" height="1" fill="white"/><path d="${barcode.path}" fill="black"/></svg>`;
    for (const dpi of [180, 203, 300]) {
      const px = mm => Math.round(mm / 25.4 * dpi);
      assert.equal(await raster(svg, px(barcode.width * module), px(10)), code, `${code} at ${width} mm, ${dpi} dpi`);
      if (dpi !== 300) for (const offset of [0, 0.25, 0.5, 0.75])
        assert.equal(await softened(code, module, dpi, offset), code, `${code} softened at ${width} mm, ${dpi} dpi, offset ${offset}`);
    }
  }
  // The phone app draws exactly the same bars, and its printed card reads back.
  assert.deepEqual(phoneBarcode(code), barcode);
  const card = barcodeSvg(code, 0.45, 10);
  assert.equal(await raster(card, Math.round(barcode.width * 0.45 / 25.4 * 300), 118), code);
}
assert.throws(() => phoneBarcode("student-1"), /Invalid/);
console.log("Receipt snapshot, wording and thermal barcode checks passed.");
