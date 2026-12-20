import test from "node:test";
import assert from "node:assert/strict";
import { deploymentOrigin, requireSha, smokeOrigin, validateDeployment } from "./release-utils.mjs";

const sha = "a".repeat(40);
const ready = { projectId: "prj_ABC123", target: "production", readyState: "READY", meta: { releaseSha: sha } };

test("deployment URLs must be HTTPS Vercel origins", () => {
  assert.equal(deploymentOrigin("https://example-123.vercel.app"), "https://example-123.vercel.app");
  for (const value of ["http://example.vercel.app", "https://example.vercel.app.evil.test",
    "https://user@example.vercel.app", "https://example.vercel.app/path",
    "https://example.vercel.app?redirect=1", "https://example.vercel.app:444"]) {
    assert.throws(() => deploymentOrigin(value));
  }
});

test("production smoke tests only accept the configured domains", () => {
  assert.equal(smokeOrigin("https://tauheed-school.vercel.app", "live"), "https://tauheed-school.vercel.app");
  assert.throws(() => smokeOrigin("https://other.vercel.app", "live"));
  assert.throws(() => smokeOrigin("https://other.vercel.app", "unknown"));
});

test("only the intended ready production build can be promoted", () => {
  validateDeployment(ready, "prj_ABC123", sha);
  for (const changed of [{ projectId: "prj_OTHER" }, { target: null }, { readyState: "ERROR" },
    { meta: { releaseSha: "b".repeat(40) } }]) {
    assert.throws(() => validateDeployment({ ...ready, ...changed }, "prj_ABC123", sha));
  }
  assert.throws(() => requireSha("main"));
});
