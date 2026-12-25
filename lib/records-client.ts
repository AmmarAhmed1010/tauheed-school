"use client";
import { useCallback, useEffect, useState } from "react";
import type { CommandResult, RecordCommand, RecordKind, RecordParams } from "./school-records-types";
import { clearHosted } from "./hosted-client";

export class RecordRequestError extends Error {
  constructor(message: string, public status: number) { super(message); }
}
async function responseBody(response: Response) {
  let body;
  try { body = await response.json(); } catch { throw new RecordRequestError("The school record service is unavailable. Try again later.", 503); }
  if (!response.ok) {
    if (response.status === 401) window.dispatchEvent(new Event("school-session-expired"));
    throw new RecordRequestError(body.error || "Could not load school records.", response.status);
  }
  return body;
}
export async function fetchRecords<T>(kind: RecordKind, params: RecordParams = {}, signal?: AbortSignal): Promise<T> {
  const query = new URLSearchParams({ kind });
  for (const [key, value] of Object.entries(params)) if (String(value) !== "") query.set(key, String(value));
  return responseBody(await fetch("/api/school/records?" + query, { cache: "no-store", signal }));
}
export async function commandRecords(command: RecordCommand): Promise<CommandResult> {
  const result = await responseBody(await fetch("/api/school/records", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(command) }));
  clearHosted();
  if (command.action.startsWith("class.")) window.dispatchEvent(new Event("school-classes-changed"));
  return result;
}
export function useRecordQuery<T>(kind: RecordKind, params: RecordParams, enabled = true, keepPrevious = false) {
  const key = JSON.stringify(params);
  const [version, setVersion] = useState(0);
  const [state, setState] = useState<{ data: T | null; error: string; loading: boolean }>({ data: null, error: "", loading: enabled });
  useEffect(() => {
    const controller = new AbortController();
    if (!enabled) { setState({ data: null, error: "", loading: false }); return; }
    setState(previous => ({ data: keepPrevious ? previous.data : null, error: "", loading: true }));
    void fetchRecords<T>(kind, JSON.parse(key), controller.signal).then(data => {
      if (!controller.signal.aborted) setState({ data, error: "", loading: false });
    }).catch(error => {
      if (!controller.signal.aborted) setState(previous => ({ data: keepPrevious ? previous.data : null, error: error instanceof Error ? error.message : "Could not load records.", loading: false }));
    });
    return () => controller.abort();
  }, [kind, key, enabled, version, keepPrevious]);
  const refresh = useCallback(() => setVersion(value => value + 1), []);
  return { ...state, refresh };
}
export function useSearchText(value: string) {
  const [settled, setSettled] = useState(value.trim());
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value.trim()), 250);
    return () => clearTimeout(timer);
  }, [value]);
  return { query: value.trim() ? settled : "", ready: settled === value.trim() };
}
