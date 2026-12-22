"use client";
import { useRef, useState, type FormEvent } from "react";
import { fetchRecords } from "@/lib/records-client";
import type { RecordRole, ScanResult } from "@/lib/school-records-types";
import { FeeRecordDialog, StudentRecordDialog } from "./RecordDetails";

export function ScanWorkspace({ role, onChanged }: { role: RecordRole; onChanged: () => void }) {
  const [code, setCode] = useState("");
  const [selected, setSelected] = useState<ScanResult | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const pending = useRef(false);
  async function resolve(value: string) {
    if (pending.current) return false;
    const normalized = value.trim().toUpperCase();
    if (!/^[SV][0-9A-Z]{8,13}$/.test(normalized)) { setMessage("Invalid code. Enter a student or voucher scan identifier."); return false; }
    pending.current = true; setBusy(true); setMessage("");
    try {
      const result = await fetchRecords<ScanResult>("scan", { code: normalized });
      if (selected?.kind === result.kind && selected.id === result.id) setMessage("This record is already open.");
      else { setSelected(result); setMessage(result.kind === "student" ? "Student found." : "Voucher found. Review before confirming payment."); }
      return true;
    } catch (error) { setMessage(error instanceof Error ? error.message : "Code could not be resolved."); return false; }
    finally { pending.current = false; setBusy(false); }
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (await resolve(code)) setCode("");
  }
  function close() { setSelected(null); requestAnimationFrame(() => input.current?.focus()); }
  const next = <ScanNext onResolve={resolve} message={message} busy={busy} />;
  return <><div className="pagehead"><div><h1>Scan records</h1><p>Scan a Code 128 barcode or enter its identifier.</p></div></div>
    <form className="records-query-panel" onSubmit={event => void submit(event)}>
      <label className="field">Scan identifier<input ref={input} value={code} onChange={e => setCode(e.target.value)}
        autoComplete="off" spellCheck={false} placeholder="S… or V…" maxLength={14} /></label>
      <button className="primary" disabled={busy} type="submit">{busy ? "Looking up…" : "Find record"}</button>
      {message && <p role="status">{message}</p>}
    </form>
    {selected?.kind === "student" && <StudentRecordDialog key={selected.id} id={selected.id} role={role} campus="" onClose={close}
      onChanged={onChanged} scanNext={next} />}
    {selected?.kind === "fee" && <FeeRecordDialog key={selected.id} id={selected.id} onClose={close} onChanged={onChanged} scanNext={next} />}
  </>;
}

function ScanNext({ onResolve, message, busy }: { onResolve: (code: string) => Promise<boolean>; message: string; busy: boolean }) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");
  return <section className="no-print">
    {!open ? <button type="button" className="secondary" onClick={() => setOpen(true)}>Scan another code</button> :
      <form onSubmit={event => { event.preventDefault(); void onResolve(value).then(ok => { if (ok) setValue(""); }); }}>
        <label className="field">Next scan identifier<input autoFocus value={value} onChange={e => setValue(e.target.value)} autoComplete="off" /></label>
        <button className="secondary" disabled={busy}>Find record</button>
        <button type="button" className="secondary" onClick={() => setOpen(false)}>Cancel scan</button>
        <p role="status">{message}</p>
      </form>}
  </section>;
}
