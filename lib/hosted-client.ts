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
export function saveHosted(next: SchoolData, message = "School records saved.") {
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
      loadedAt = Date.now();
      window.dispatchEvent(new CustomEvent("school-snapshot", { detail: snapshot }));
      announce("", false);
      window.dispatchEvent(new CustomEvent("school-saved", { detail: message }));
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
  setItem(key: string, value: string, message?: string) {
    if (key !== "school-pk-management-v1") throw Error("Unknown school record key.");
    const next = JSON.parse(value) as SchoolData;
    if (JSON.stringify(snapshot) !== value) saveHosted(next, message);
  }
};
