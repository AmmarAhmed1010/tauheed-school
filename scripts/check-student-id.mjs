import assert from "node:assert/strict";
import { studentQr as webQr } from "../lib/student-qr.ts";
import { studentQr as mobileQr } from "../mobile/src/features/workspace/student-qr.ts";

for (const id of ["24f560d2-985a-4c09-883d-702dc1cd2311", "mobile-example-123"]) {
  const web = webQr(id);
  const mobile = mobileQr(id);
  assert.equal(web.payload, `tauheed:student:v1:${id}`);
  assert.equal(web.modules.length, web.size ** 2);
  assert.equal(web.dimension, web.size + 8);
  assert.ok(web.size >= 21 && (web.size - 21) % 4 === 0);
  assert.ok(web.path.length > 0);
  assert.deepEqual(mobile.modules, web.modules);
  assert.equal(mobile.path, web.path);
  assert.equal(webQr(id).path, web.path);
}
assert.notEqual(webQr("student-a").path, webQr("student-b").path);
console.log("Student ID QR checks passed.");
