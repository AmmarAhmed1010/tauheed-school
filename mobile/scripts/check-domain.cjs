const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
require.extensions[".ts"] = (module, filename) => {
  const source = fs.readFileSync(filename, "utf8");
  module._compile(ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
  }).outputText, filename);
};
const { makeDemo, demoAccount } = require("../src/data/demo.ts");
const { mutate } = require("../src/features/workspace/mutations.ts");
const { localDay, balance } = require("../src/types/school.ts");
const admin = demoAccount("Management");
const original = makeDemo("Management");
const day = localDay();
const marked = mutate(original, admin, "attendance", { classId: "c1", date: day, s1: "Present", s2: "Absent", s3: "Late" });
assert.equal(marked.registers[0].marks.s2, "Absent");
assert.equal(original.registers[0].marks.s2, "Present");
assert.throws(() => mutate(original, demoAccount("Parent"), "attendance", {}), /Access denied/);
const approved = mutate(original, admin, "approve", { id: "q1" });
assert.equal(approved.requests[0].status, "Approved");
assert.throws(() => mutate(original, admin, "decline", { id: "q1" }), /note/);
const paid = mutate(original, admin, "payment", { id: "f2", amount: "1250", date: day, reference: "Receipt 1" });
assert.equal(balance(paid.fees.find(f => f.id === "f2")), 3750);
assert.throws(() => mutate(original, admin, "payment", { id: "f2", amount: "5001", date: day, reference: "R" }));
const parent = makeDemo("Parent");
assert.equal(parent.students.length, 2);
assert.throws(() => mutate(parent, demoAccount("Parent"), "leave", { studentId: "s4", from: day, to: day, reason: "Visit" }));
const leave = mutate(parent, demoAccount("Parent"), "leave", { studentId: "s1", from: day, to: day, reason: "Visit" });
assert.equal(leave.requests[0].requesterId, "s1");
assert.equal(makeDemo("Teacher").classes.length, 1);
assert.equal(mutate(original, admin, "notice", { title: "Test", content: "Hello", audience: "Whole school" }).notices[0].title, "Test");
console.log("Mobile domain checks passed.");
