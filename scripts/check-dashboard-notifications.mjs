import assert from "node:assert/strict";
import { dashboardNotices } from "../lib/dashboard-notifications.ts";

const notices = [
  { id: "1", title: "Staff", content: "Staff update", audience: "All staff", date: "2026-12-18", status: "Published" },
  { id: "2", title: "Families", content: "Family update", audience: "All families", date: "2026-12-19", status: "Published" },
  { id: "3", title: "School", content: "School update", audience: "Whole school", date: "2026-12-20", status: "Published" },
  { id: "4", title: "Draft", content: "Draft", audience: "Whole school", date: "2026-12-20", status: "Draft" },
  { id: "5", title: "Future", content: "Future", audience: "Whole school", date: "2026-12-21", status: "Published" },
];
const ids = role => dashboardNotices(notices, role, "2026-12-20").items.map(n => n.id);
assert.deepEqual(ids("Management"), ["3", "2", "1"]);
assert.deepEqual(ids("Teacher"), ["3", "1"]);
assert.deepEqual(ids("IT"), []);
assert.deepEqual(dashboardNotices([], undefined, "2026-12-20"), { items: [] });
assert.equal(dashboardNotices([{ ...notices[0], content: "x".repeat(300) }], "Management", "2026-12-20").items[0].content.length, 180);
console.log("Dashboard notification checks passed.");
