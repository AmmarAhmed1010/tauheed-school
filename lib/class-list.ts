"use client";
import { useEffect, useState } from "react";
import { fetchRecords } from "./records-client";
import type { Bootstrap, SearchPage, SearchRecord } from "./school-records-types";

// Every class the signed-in account can see, loaded once and kept for a minute,
// so choosing a class is a tap (few classes) or an instant local search.
let cached: { at: number; items: SearchRecord[] } | null = null;
let pending: Promise<SearchRecord[]> | null = null;
export function forgetClassList() { cached = null; pending = null; }
if (typeof window !== "undefined") window.addEventListener("school-classes-changed", forgetClassList);

async function load() {
  const boot = await fetchRecords<Bootstrap>("bootstrap", {});
  const items: SearchRecord[] = [];
  for (const branch of boot.branches.filter(b => b.active !== false)) {
    for (let offset = 0; offset < 400; offset += 20) {
      const page = await fetchRecords<SearchPage>("classes", { campus: branch.id, limit: 20, offset });
      items.push(...page.items);
      if (!page.hasMore) break;
    }
  }
  return items.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
}
export function useClassList(enabled = true) {
  const fresh = cached && Date.now() - cached.at < 60000 ? cached.items : null;
  const [state, setState] = useState<{ items: SearchRecord[] | null; error: string }>({ items: fresh, error: "" });
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (fresh || !enabled) return;
    let live = true;
    pending ||= load().then(items => { cached = { at: Date.now(), items }; return items; }).finally(() => { pending = null; });
    pending.then(items => { if (live) setState({ items, error: "" }); })
      .catch(error => { if (live) setState({ items: null, error: error instanceof Error ? error.message : "Could not load classes." }); });
    return () => { live = false; };
  }, [fresh, enabled, retry]);
  return { ...state, refresh: () => { forgetClassList(); setState({ items: null, error: "" }); setRetry(n => n + 1); } };
}
