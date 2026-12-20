import assert from "node:assert/strict";
import * as M from "./fixtures/management.ts";
import * as A from "../lib/academic.ts";
import * as V from "../lib/presentation.ts";
const d = A.ensureAcademic(M.createManagementSeed({}));
const day = M.today();
d.registers = [
  {
    id: "qa-register",
    classId: "c1",
    date: day,
    marks: { s1: "Present", s2: "Late" },
  },
];
assert.equal(V.attendanceSeries(d, { classIds: ["c1"] }).rate, 100);
assert.equal(V.attendanceSeries(d, { classIds: ["c1"] }).present, 2);
assert.equal(V.attendanceSeries(d, { classIds: ["c2"] }).rate, null);
assert.equal(V.attendanceSeries(d, { classIds: [] }).total, 0);
assert.equal(V.attendanceSeries(d, { studentId: "s1" }).marked, 1);
assert.equal(V.attendanceSeries(d, { studentId: "s3" }).marked, 0);
const fees = V.collectionSeries(d.fees);
assert.equal(
  fees.total,
  Math.round(d.fees.reduce((n, f) => n + f.amount, 0) * 100) / 100,
);
assert.equal(fees.paid + fees.balance, fees.total);
assert.equal(V.collectionSeries([]).rate, null);
assert.equal(
  V.expenseSeries(d.expenses).reduce((n, b) => n + b.value, 0),
  d.expenses.reduce((n, e) => n + e.amount, 0),
);
const feb = V.calendarCells("2028-02");
assert.equal(feb.length, 42);
assert.equal(feb[0], "2028-01-31");
assert.ok(feb.includes("2028-02-29"));
assert.equal(new Set(feb).size, 42);
assert.throws(() => V.calendarCells("2026-13"));
assert.equal(V.lessonSlots(d.academic.lessons).length, 1);
assert.ok(
  V.studentResults(d, "s1").every((r) => r.score >= 0 && r.score <= r.max),
);
assert.deepEqual(V.studentResults(d, "missing"), []);
const hidden = A.ensureAcademic(M.createManagementSeed({}));
hidden.academic.exams.forEach((e) => (e.published = false));
assert.ok(V.studentResults(hidden, "s1").every((r) => r.type !== "Exam"));
console.log(
  "Passed presentation checks: scoped attendance, missing-data states, fee and expense totals, leap-year calendar, timetable slots and private results.",
);
