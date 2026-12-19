import type { SchoolData } from "./academic";

// Hosted records stay in memory. The demo continues to use browser storage.
let hosted = false;
let snapshot: SchoolData | null = null;
let revision = 0;
let saving = false;
export function setHosted(value: boolean) { hosted = value; }
export function isHosted() { return hosted; }
export function hostedSnapshot() { return snapshot; }
export function clearHosted() { snapshot = null; revision = 0; }
function announce(message: string, busy: boolean) {
  window.dispatchEvent(new CustomEvent("school-sync", { detail: { message, busy } }));
}
export async function loadHosted() {
  const res = await fetch("/api/school/data", { cache: "no-store" });
  const body = await res.json();
  if (!res.ok) throw Error(body.error || "Could not load school records.");
  snapshot = body.data;
  revision = body.revision;
  return snapshot!;
}
export function saveHosted(next: SchoolData) {
  if (saving) throw Error("Please wait for the current save.");
  saving = true;
  announce("Saving to Supabase…", true);
  void (async () => {
    try {
      const res = await fetch("/api/school/data", { method: "POST",
        headers: { "Content-Type": "application/json" }, body: JSON.stringify({ data: next, revision }) });
      const body = await res.json();
      if (!res.ok) throw Error(body.error || "Could not save records.");
      snapshot = body.data;
      revision = body.revision;
      window.dispatchEvent(new CustomEvent("school-snapshot", { detail: snapshot }));
      announce("", false);
    } catch (e) {
      try {
        await loadHosted();
        window.dispatchEvent(new CustomEvent("school-snapshot", { detail: snapshot }));
      } catch { /* Keep the last confirmed snapshot. */ }
      announce(e instanceof Error ? e.message : "Could not save records.", false);
    } finally { saving = false; }
  })();
}
export const schoolStorage = {
  getItem(key: string) {
    if (!hosted) return localStorage.getItem(key);
    return key === "school-pk-management-v1" && snapshot ? JSON.stringify(snapshot) : null;
  },
  setItem(key: string, value: string) {
    if (!hosted) { localStorage.setItem(key, value); return; }
    if (key !== "school-pk-management-v1") throw Error("Local storage is disabled.");
    const next = JSON.parse(value) as SchoolData;
    if (JSON.stringify(snapshot) !== value) saveHosted(next);
  }
};
