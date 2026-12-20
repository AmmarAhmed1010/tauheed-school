// One-time, guarded production handover. Never resets a changed school state.
if (process.env.VERCEL_ENV !== "production" || process.env.SCHOOL_PREPARE_HANDOVER !== "true") {
  console.log("Client handover preparation skipped.");
  process.exit(0);
}
const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key || process.env.SCHOOL_SEED_DEMO === "true") throw Error("Handover configuration is unsafe.");
async function request(path, options = {}) {
  const res = await fetch(url + "/rest/v1/" + path, { ...options, headers: {
    apikey: key, ...(!key.startsWith("sb_secret_") ? { Authorization: "Bearer " + key } : {}),
    "Content-Type": "application/json", ...options.headers,
  } });
  if (!res.ok) throw Error("Handover database request failed (" + res.status + ").");
  const body = await res.text();
  return body ? JSON.parse(body) : null;
}
function normalized(value, stripIds = false) {
  if (Array.isArray(value)) return value.map(v => normalized(v, stripIds));
  if (value && typeof value === "object") return Object.fromEntries(Object.keys(value).sort()
    .filter(k => !stripIds || k !== "id").map(k => [k, normalized(value[k], stripIds)]));
  return value;
}
const equal = (a, b, stripIds = false) => JSON.stringify(normalized(a, stripIds)) === JSON.stringify(normalized(b, stripIds));
const archiveId = "handover-backup-20261219-r2";
const master = await request("school_workspaces?id=eq.main&select=id");
if (master.length) throw Error("Relational backend is active. Legacy handover is disabled.");
const rows = await request("school_state?id=eq.main&select=revision,data");
const row = rows[0];
if (!row) throw Error("Main school state is missing.");
const archive = await request(`school_state?id=eq.${archiveId}&select=revision,data`);
if (archive[0] && row.revision !== 2) {
  console.log("Handover already archived; current school state was left untouched.");
  process.exit(0);
}
const { createManagementSeed } = await import("../lib/management.ts");
const { populateDemo } = await import("../lib/demo-population.ts");
const seed = populateDemo(createManagementSeed());
if (row.revision !== 2 || row.data.demoEdition !== 7 || !equal(row.data, seed, true))
  throw Error("School data differs from the verified sample baseline. Handover stopped.");
if (archive[0] && !equal(archive[0].data, row.data)) throw Error("Backup conflict.");
if (!archive[0]) await request("school_state?on_conflict=id", {
  method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=minimal" },
  body: JSON.stringify({ id: archiveId, revision: row.revision, data: row.data }),
});
const saved = await request(`school_state?id=eq.${archiveId}&select=data`);
if (!saved[0] || !equal(saved[0].data, row.data)) throw Error("Backup verification failed.");
const empty = { version: 1, branches: [], teachers: [], classes: [], students: [], subjects: [],
  registers: [], fees: [], expenses: [], books: [], loans: [], requests: [], notices: [], events: [],
  academic: { homework: [], submissions: [], exams: [], marks: [], lessons: [] } };
const updated = await request("school_state?id=eq.main&revision=eq.2&select=revision,data", {
  method: "PATCH", headers: { Prefer: "return=representation" },
  body: JSON.stringify({ revision: 3, data: empty, updated_at: new Date().toISOString() }),
});
if (updated.length !== 1 || !equal(updated[0].data, empty)) throw Error("Concurrent update prevented handover.");
console.log("Verified sample backup saved and main school workspace cleared.");
