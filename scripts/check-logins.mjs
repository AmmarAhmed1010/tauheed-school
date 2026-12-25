import assert from "node:assert/strict";
import { defaultPassword, formatPhone, normalizePhone, typePhone } from "../lib/phone.ts";
import { rebaseSchool } from "../lib/hosted-client.ts";

// Pakistani mobile numbers are stored one way however they are typed.
for (const typed of ["03001234567", "0300-1234567", "0300 123 4567", "+92 300 1234567", "923001234567", "00923001234567", "(0300) 1234567"])
  assert.equal(normalizePhone(typed), "+923001234567", typed);
for (const bad of ["", "12345", "04001234567", "0300123456", "030012345678", "+44 7700 900123", "555-1234", null, 3001234567])
  assert.equal(normalizePhone(bad), null, String(bad));
assert.equal(formatPhone("+923001234567"), "0300-1234567");
assert.equal(formatPhone("not a number"), "not a number");
assert.equal(typePhone("03001"), "0300-1");
assert.equal(typePhone("+92 300 1234567"), "0300-1234567");

// Default passwords: the name in lower case, letters and digits only, then 1234.
assert.equal(defaultPassword("Sana Khan"), "sanakhan1234");
assert.equal(defaultPassword("  Muhammad  Ali-Raza "), "muhammadaliraza1234");
assert.equal(defaultPassword("Zoë O'Brien"), "zoeobrien1234");
assert.equal(defaultPassword("محمد"), "school1234");
assert.ok(defaultPassword("Al").length >= 6);

// A snapshot save replays this session's change on records saved meanwhile.
const base = { requests: [{ id: "r1", status: "Pending" }, { id: "r2", status: "Pending" }], teachers: [{ id: "t1", name: "A" }], title: "Old" };
const next = { requests: [{ id: "r3", status: "Pending" }, { id: "r1", status: "Approved" }], teachers: [{ id: "t1", name: "A" }], title: "New" };
const latest = { requests: [{ id: "r1", status: "Pending" }, { id: "r2", status: "Pending" }, { id: "r9", status: "Pending" }],
  teachers: [{ id: "t1", name: "A" }, { id: "t2", name: "B" }], title: "Old", fees: [{ id: "f1" }] };
const merged = rebaseSchool(base, next, latest);
assert.deepEqual(merged.requests.map(r => `${r.id}:${r.status}`).sort(), ["r1:Approved", "r3:Pending", "r9:Pending"]);
assert.deepEqual(merged.teachers.map(t => t.id), ["t1", "t2"], "records saved elsewhere are kept");
assert.deepEqual(merged.fees, [{ id: "f1" }], "untouched collections come from the latest copy");
assert.equal(merged.title, "New");

console.log("Passed logins: Pakistani number formats, display and typing, default passwords, and snapshot saves replayed on newer records.");
