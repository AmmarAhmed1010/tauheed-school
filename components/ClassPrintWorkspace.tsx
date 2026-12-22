"use client";
import { useLayoutEffect, useRef, useState } from "react";
import { commandRecords, fetchRecords } from "@/lib/records-client";
import type { FeeDetail, SearchPage, SearchRecord } from "@/lib/school-records-types";
import type { StudentReport } from "@/lib/student-report";
import type { VoucherPrint } from "@/lib/fee-voucher-pdf";
import { reportOverflows, rollOrder, voucherPages } from "@/lib/class-print";
import { RecordPicker } from "./RecordControls";
import { PrintDocument } from "./PrintDocument";
import { ReportPrint } from "./StudentReports";
import { VoucherDocument } from "./VoucherDocument";

async function pages(kind: "class-students" | "fees", params: Record<string, string>) {
  const items: SearchRecord[] = [];
  let revision: number | undefined;
  for (let offset = 0; ; offset += 20) {
    const page = await fetchRecords<SearchPage>(kind, { ...params, offset, limit: 20 });
    if (revision !== undefined && revision !== page.revision) throw Error("Records changed. Load the preview again.");
    revision = page.revision;
    items.push(...page.items);
    if (!page.hasMore) break;
    if (items.length >= 5000) throw Error("This class exceeds the 5,000 record print limit.");
  }
  return { items: items.sort(rollOrder), revision: revision || 0 };
}
async function mapLimited<T, R>(items: T[], fn: (item: T) => Promise<R>) {
  const result: R[] = [];
  for (let i = 0; i < items.length; i += 6) result.push(...await Promise.all(items.slice(i, i + 6).map(fn)));
  return result;
}

export function ClassPrintWorkspace({ mode }: { mode: "reports" | "vouchers" }) {
  const [classroom, setClassroom] = useState<SearchRecord | null>(null);
  const [month, setMonth] = useState("");
  const [reports, setReports] = useState<StudentReport[]>([]);
  const [vouchers, setVouchers] = useState<VoucherPrint[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [overflow, setOverflow] = useState<string[]>([]);
  const preview = useRef<HTMLDivElement>(null);
  function reset() { setLoaded(false); setReports([]); setVouchers([]); setOverflow([]); setError(""); setNotice(""); }
  useLayoutEffect(() => {
    if (!loaded || mode !== "reports") return;
    const bad = Array.from(preview.current?.querySelectorAll<HTMLElement>(".class-report-page") || [])
      .filter(reportOverflows)
      .map(el => el.dataset.student || "Student");
    setOverflow(bad);
  }, [loaded, reports, mode]);
  async function load() {
    if (!classroom) return;
    reset(); setBusy(true);
    try {
      if (mode === "reports") {
        const roster = await pages("class-students", { id: classroom.id });
        const result = await mapLimited(roster.items, s => fetchRecords<StudentReport>("student-report", { id: s.id }));
        const latest = await fetchRecords<SearchPage>("class-students", { id: classroom.id, limit: 1 });
        if (latest.revision !== roster.revision) throw Error("Records changed. Load the preview again.");
        setReports(result);
      } else {
        const found = await pages("fees", { classId: classroom.id, month });
        const details = await mapLimited(found.items, s => fetchRecords<FeeDetail>("fee", { id: s.id }));
        if (new Set(details.map(d => d.student.id)).size !== details.length)
          throw Error("Multiple vouchers exist for one student in this month. Review the vouchers before printing.");
        setVouchers(details.map(d => ({ fee: d.record, student: d.student, className: d.className })));
      }
      setLoaded(true);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not load preview."); }
    finally { setBusy(false); }
  }
  async function generate(amount: number) {
    if (!classroom) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const page = await fetchRecords<SearchPage>("class-students", { id: classroom.id, limit: 1 });
      const result = await commandRecords({ revision: page.revision, action: "fees.issue", input: { classId: classroom.id, month, amount } });
      reset(); setNotice(result.created + " missing vouchers created. Load preview to review.");
    } catch (e) { setError(e instanceof Error ? e.message : "Could not generate vouchers."); }
    finally { setBusy(false); }
  }
  const count = mode === "reports" ? reports.length : vouchers.length;
  const sheets = mode === "reports" ? reports.map(report => <div className="class-report-page" data-student={report.studentName} key={report.studentId}>
    <ReportPrint data={report} /></div>) : voucherPages(vouchers).map(([first, second], i) =>
    <div className="class-voucher-page" key={i}>
      <div className="voucher-slot"><VoucherDocument {...first} /></div>
      <div className="voucher-slot">{second && <VoucherDocument {...second} />}</div>
    </div>);
  return <section className="class-print-workspace records-query-panel">
    <h2>{mode === "reports" ? "Print class reports" : "Print class vouchers"}</h2>
    <RecordPicker label="Class to print" value={classroom} onChange={value => { setClassroom(value); reset(); }} required />
    {mode === "vouchers" && <label className="field">Fee month<input type="month" value={month} onChange={e => { setMonth(e.target.value); reset(); }} /></label>}
    {mode === "vouchers" && <form onSubmit={e => { e.preventDefault(); const data = new FormData(e.currentTarget); void generate(Number(data.get("amount"))); }}>
      <label className="field">Fee amount for missing vouchers<input name="amount" type="number" min=".01" step=".01" required /></label>
      <button className="secondary" disabled={!classroom || !month || busy}>Generate missing vouchers</button>
    </form>}
    <div className="records-actions"><button className="primary" disabled={!classroom || (mode === "vouchers" && !month) || busy} onClick={() => void load()}>
      {busy ? "Loading…" : "Load print preview"}</button>
      {loaded && <button className="secondary" disabled={!count || !!overflow.length} onClick={() => setPrinting(true)}>Print class {mode}</button>}</div>
    {error && <p role="alert">{error}</p>}{notice && <p role="status">{notice}</p>}
    {loaded && <>
      <p role="status">{classroom?.name} {mode === "vouchers" && "· " + month} · {count} {mode} · {mode === "reports" ? count : Math.ceil(count / 2)} A4 pages</p>
      {!!overflow.length && <p role="alert">These reports exceed one readable page. Review them before printing: {overflow.join(", ")}.</p>}
      <div className="print-preview-scroll" ref={preview}>{sheets}</div>
    </>}
    {printing && <PrintDocument onDone={() => setPrinting(false)}>{sheets}</PrintDocument>}
  </section>;
}
