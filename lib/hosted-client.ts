import type { SchoolData } from "./academic";

// The in-memory snapshot is refreshed from Supabase after each save.
let snapshot: SchoolData | null = null;
let revision = 0;
let loadedAt = 0;
let saving = false;
export function isHosted() { return true; }
export function hostedSnapshot() { return snapshot; }
export function clearHosted() { snapshot = null; revision = 0; loadedAt = 0; }
function announce(message: string, busy: boolean) {
  window.dispatchEvent(new CustomEvent("school-sync", { detail: { message, busy } }));
}
export async function loadHosted(signal?: AbortSignal, expectedRevision?: number) {
  if (snapshot && expectedRevision !== undefined && revision === expectedRevision &&
      Date.now() - loadedAt < 15000 && !signal?.aborted) return snapshot;
  const res = await fetch("/api/school/data", { cache: "no-store", signal });
  const body = await res.json();
  if (!res.ok) throw Error(body.error || "Could not load school records.");
  if (signal?.aborted) throw new DOMException("Request aborted", "AbortError");
  snapshot = body.data;
  revision = body.revision;
  loadedAt = Date.now();
  return snapshot!;
}
export async function refreshHosted() {
  if (!snapshot || saving) return;
  const previous = snapshot;
  try {
    const res = await fetch("/api/school/data", { cache: "no-store" });
    if (saving || snapshot !== previous) return;
    if (res.status === 401) {
      window.dispatchEvent(new Event("school-session-expired"));
      return;
    }
    if (!res.ok) return;
    const body = await res.json();
    if (saving || snapshot !== previous ||
        (body.revision === revision && JSON.stringify(body.data) === JSON.stringify(previous))) return;
    snapshot = body.data;
    revision = body.revision;
    loadedAt = Date.now();
    window.dispatchEvent(new CustomEvent("school-snapshot", { detail: snapshot }));
  } catch { /* Keep the last confirmed records while offline. */ }
}
type Row = { id?: unknown };
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
// Replays this session's change on records that moved on meanwhile: rows added,
// edited or removed here are applied to the latest copy, and everything else,
// such as attendance a teacher saved a moment ago, is kept.
export function rebaseSchool(base: SchoolData, next: SchoolData, latest: SchoolData): SchoolData {
  const merged = { ...latest } as Record<string, unknown>;
  const was = base as unknown as Record<string, unknown>, now = next as unknown as Record<string, unknown>;
  for (const key of new Set([...Object.keys(was), ...Object.keys(now)])) {
    const before = was[key], after = now[key], current = merged[key];
    if (same(before, after)) continue;
    const rows = (value: unknown) => Array.isArray(value) && value.every(row => row && typeof row === "object" && typeof (row as Row).id === "string");
    if (!rows(before) || !rows(after) || !rows(current)) { merged[key] = after; continue; }
    const old = new Map((before as Row[]).map(row => [row.id, row]));
    const fresh = new Map((after as Row[]).map(row => [row.id, row]));
    let list = (current as Row[]).filter(row => !(old.has(row.id) && !fresh.has(row.id)));
    for (const row of after as Row[]) {
      if (same(old.get(row.id), row)) continue;
      const at = list.findIndex(item => item.id === row.id);
      if (at >= 0) list = list.map((item, index) => index === at ? row : item);
      else list = old.has(row.id) ? list : [row, ...list];
    }
    merged[key] = list;
  }
  return merged as unknown as SchoolData;
}
export function saveHosted(next: SchoolData, message = "School records saved.", extra?: { loginPasswords?: Record<string, string> }) {
  if (saving) throw Error("Please wait for the current save.");
  saving = true;
  const base = snapshot;
  announce("Saving to Supabase…", true);
  void (async () => {
    try {
      let data = next, res: Response | null = null, body: { data?: SchoolData; revision?: number; error?: string; logins?: unknown } = {};
      for (let attempt = 0; attempt < 4; attempt++) {
        res = await fetch("/api/school/data", { method: "POST",
          headers: { "Content-Type": "application/json" }, body: JSON.stringify({ data, revision, ...extra }) });
        body = await res.json();
        if (res.status !== 409 || !base) break;
        // Someone saved since this page loaded: take their copy and replay ours.
        const latest = await fetch("/api/school/data", { cache: "no-store" });
        const fresh = await latest.json();
        if (!latest.ok) break;
        data = rebaseSchool(base, next, fresh.data);
        revision = fresh.revision;
      }
      if (!res?.ok) throw Error(body.error || "Could not save records.");
      snapshot = body.data!;
      revision = body.revision!;
      loadedAt = Date.now();
      window.dispatchEvent(new CustomEvent("school-snapshot", { detail: snapshot }));
      announce("", false);
      window.dispatchEvent(new CustomEvent("school-saved", { detail: message }));
      // A new teacher's login is reported with the save, so the admin can pass it on.
      for (const login of Array.isArray(body.logins) ? body.logins : [])
        window.dispatchEvent(new CustomEvent("school-login-notice", { detail: login }));
    } catch (e) {
      try {
        await loadHosted();
        window.dispatchEvent(new CustomEvent("school-snapshot", { detail: snapshot }));
      } catch {
        window.dispatchEvent(new CustomEvent("school-snapshot", { detail: snapshot }));
      }
      announce(e instanceof Error ? e.message : "Could not save records.", false);
    } finally { saving = false; }
  })();
}
export const schoolStorage = {
  getItem(key: string) {
    return key === "school-pk-management-v1" && snapshot ? JSON.stringify(snapshot) : null;
  },
  setItem(key: string, value: string, message?: string, extra?: { loginPasswords?: Record<string, string> }) {
    if (key !== "school-pk-management-v1") throw Error("Unknown school record key.");
    const next = JSON.parse(value) as SchoolData;
    if (JSON.stringify(snapshot) !== value) saveHosted(next, message, extra);
  }
};
