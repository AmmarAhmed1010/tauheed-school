import assert from "node:assert/strict";
import * as M from "./fixtures/management.ts";
import * as A from "../lib/academic.ts";
import { populateDemo, classSizes } from "./fixtures/population.ts";
import { bookCover, libraryCatalog } from "../lib/library-catalog.ts";
const base = A.ensureAcademic(M.createManagementSeed({ preserved: true }));
const original = JSON.stringify(base),
  d = populateDemo(base);
assert.equal(
  JSON.stringify(base),
  original,
  "Expansion must not modify existing data",
);
assert.deepEqual(
  d.classes.slice(0, 10).map((c) => c.name),
  Array.from({ length: 10 }, (_, i) => `Class ${i + 1}`),
);
assert.deepEqual(
  d.classes
    .slice(0, 10)
    .map((c) => d.students.filter((s) => s.classId === c.id).length),
  classSizes,
);
assert.ok(new Set(classSizes).size > 5);
assert.ok(classSizes.every((n) => n >= 30));
assert.ok(d.books.length >= 100);
assert.ok(libraryCatalog.length >= 100);
assert.equal(
  new Set(d.books.map((b) => b.title.toLowerCase())).size,
  d.books.length,
);
for (const c of d.classes) {
  const students = d.students.filter((s) => s.classId === c.id);
  assert.equal(new Set(students.map((s) => s.roll)).size, students.length);
  assert.ok(d.subjects.filter((s) => s.classId === c.id).length >= 6);
  for (const s of d.subjects.filter((s) => s.classId === c.id))
    assert.equal(
      d.teachers.find((t) => t.id === s.teacherId)?.branchId,
      c.branchId,
    );
}
for (const f of base.fees)
  assert.deepEqual(
    d.fees.find((x) => x.id === f.id),
    f,
  );
for (const register of base.registers)
  for (const [student, mark] of Object.entries(register.marks))
    assert.equal(
      d.registers.find((r) => r.id === register.id).marks[student],
      mark,
    );
assert.equal(
  JSON.stringify(populateDemo(d)),
  JSON.stringify(d),
  "Repeated loads must not duplicate demo data",
);
assert.ok(
  d.branches.every((b) => b.capacity && b.phone && b.principal && b.address),
);
assert.ok(bookCover(d.books[0]).startsWith("data:image/svg+xml;"));
assert.ok(
  decodeURIComponent(
    bookCover({ title: "A <book> & a friend", author: "A. Writer" }),
  ).includes("&lt;book&gt;"),
);
const appointments = new Set();
for (const l of d.academic.lessons) {
  const key = [l.teacherId, l.weekday, l.start].join("|");
  assert.ok(!appointments.has(key), `Teacher is double-booked: ${key}`);
  appointments.add(key);
}
const custom = M.addClass(d, {
  name: "Reception",
  branchId: "b1",
  teacherId: "t1",
});
assert.ok(populateDemo(custom).classes.some((c) => c.name === "Reception"));
const updated = M.saveBranch(
  d,
  { ...d.branches[0], principal: "Updated principal" },
  "b1",
);
assert.equal(updated.branches[0].principal, "Updated principal");
assert.equal(
  d.branches[0].principal,
  base.branches[0].principal || "Dr. Farah Siddiqui",
);
assert.throws(() => M.saveBranch(d, { ...d.branches[0], capacity: -1 }, "b1"));
const s = d.subjects[0],
  teacher = d.teachers.find(
    (t) =>
      t.branchId === d.classes.find((c) => c.id === s.classId).branchId &&
      t.id !== s.teacherId,
  );
const assigned = M.saveSubject(d, { ...s, teacherId: teacher.id }, s.id);
assert.equal(
  assigned.subjects.find((x) => x.id === s.id).teacherId,
  teacher.id,
);
assert.equal(assigned.subjects.length, d.subjects.length);
assert.throws(() =>
  M.saveSubject(
    d,
    { ...s, teacherId: d.teachers.find((t) => t.branchId === "b2").id },
    s.id,
  ),
);
console.log(
  `Passed expanded demo checks: ${d.classes.length} classes, ${d.students.length} students, ${d.books.length} books, branch details, subject assignments, conflict-free timetables and safe repeat migration.`,
);
