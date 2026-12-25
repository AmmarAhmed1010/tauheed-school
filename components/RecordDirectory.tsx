"use client";
import { useEffect, useState } from "react";
import { AlertCircle, BookMarked, ChevronRight, CircleDollarSign, Download, GraduationCap, Plus, ReceiptText, Search, Users, Wallet } from "lucide-react";
import { fetchRecords, useRecordQuery, useSearchText } from "@/lib/records-client";
import { currency, today, type Branch } from "@/lib/management";
import type { Bootstrap, CommandResult, FeeSummary, RecordRole, SearchPage, SearchRecord } from "@/lib/school-records-types";
import { Badge } from "./SchoolBadge";
import { RecordFeedback, RecordPicker, SearchInput } from "./RecordControls";
import { RecordModal } from "./RecordModal";
import { ClassRecordDialog, FeeRecordDialog, StudentRecordDialog } from "./RecordDetails";
import { ClassRecordForm, StudentRecordForm } from "./RecordForms";
import { ClassPrintWorkspace } from "./ClassPrintWorkspace";
import { StatTiles } from "./StatTiles";
import { useClassList } from "@/lib/class-list";

export type DirectoryKind = "students" | "classes" | "fees";
export type DirectoryState = { search: string; classroom: SearchRecord | null; month: string; status: string; offset: number };
export const emptyDirectory = (): DirectoryState => ({ search: "", classroom: null, month: "", status: "", offset: 0 });

export function RecordDirectory({ kind, role, bootstrap, campus, state, onState, onChanged, initialRecordId }: {
  kind: DirectoryKind; role: RecordRole; bootstrap: Bootstrap; campus: string;
  state: DirectoryState; onState: (state: DirectoryState) => void; onChanged: () => void;
  initialRecordId: string;
}) {
  const [selected, setSelected] = useState("");
  useEffect(() => { if (initialRecordId) setSelected(initialRecordId); }, [initialRecordId]);
  const [create, setCreate] = useState(false);
  const [message, setMessage] = useState("");
  const [formVersion, setFormVersion] = useState(0);
  const [exporting, setExporting] = useState(false);
  const { query, ready } = useSearchText(state.search);
  const requested = !!(state.search.trim() || state.classroom || state.month || state.status || kind === "classes");
  // Classes are listed straight away from the cached list and filtered as you type.
  const classList = useClassList(kind === "classes");
  const result = useRecordQuery<SearchPage>(kind, { q: query, campus, classId: state.classroom?.id || "", month: state.month, status: state.status, offset: state.offset, limit: 20 }, requested && ready && kind !== "classes");
  const needle = state.search.trim().toLowerCase();
  const shown = kind === "classes"
    ? { loading: !classList.items && !classList.error, error: classList.error, refresh: classList.refresh, hasMore: false,
      items: classList.items?.filter(item => !needle || [item.name, item.id, item.teacherName || ""].some(field => field.toLowerCase().includes(needle))) }
    : { loading: !ready || result.loading, error: result.error, refresh: result.refresh, hasMore: !!result.data?.hasMore, items: result.data?.items };
  const fewClasses = kind === "classes" && !!classList.items && classList.items.length <= 8;
  const summary = useRecordQuery<FeeSummary>("fee-summary", { campus, month: state.month }, kind === "fees");
  const title = kind === "students" ? "Students" : kind === "classes" ? (role === "Teacher" ? "My classes" : "Classes") : "School fees";
  const addLabel = kind === "students" ? "Admit student" : kind === "classes" ? "Create class" : "Issue fee vouchers";
  function update(patch: Partial<DirectoryState>) { onState({ ...state, ...patch, offset: patch.offset ?? 0 }); }
  function changed() { if (kind === "classes") classList.refresh(); else result.refresh(); summary.refresh(); onChanged(); }
  async function exportMatches() {
    setExporting(true); setMessage("");
    try {
      const rows: SearchRecord[] = [];
      let exportRevision: number | undefined;
      for (let offset = 0; ; offset += 20) {
        const page = await fetchRecords<SearchPage>(kind, { q: query, campus, classId: state.classroom?.id || "", month: state.month, status: state.status, offset, limit: 20 });
        if (exportRevision !== undefined && exportRevision !== page.revision) throw Error("School records changed during the export. Please try again.");
        exportRevision = page.revision;
        rows.push(...page.items);
        if (!page.hasMore) break;
        if (rows.length >= 5000) throw Error("More than 5,000 matching records. Narrow the search or select a class before exporting.");
      }
      const columns: (keyof SearchRecord)[] = kind === "fees" ? ["id", "name", "className", "roll", "month", "dueDate", "amount", "paid", "balance", "status"]
        : kind === "students" ? ["id", "name", "className", "roll", "status"] : ["id", "name", "campusName", "teacherName", "studentCount"];
      const cell = (value: unknown) => '"' + (typeof value === "string" && /^[=+@\-\t\r]/.test(value) ? "'" : "") + String(value ?? "").replaceAll('"', '""') + '"';
      const text = [columns.map(cell).join(","), ...rows.map(row => columns.map(column => cell(row[column])).join(","))].join("\r\n");
      const url = URL.createObjectURL(new Blob(["\uFEFF" + text], { type: "text/csv;charset=utf-8" }));
      const link = document.createElement("a"); link.href = url; link.download = `school-${kind}-${today()}.csv`; link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000); setMessage(`Exported ${rows.length} matching records.`);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not export these results."); }
    finally { setExporting(false); }
  }
  function reloadForm() {
    if (window.confirm("Discard this draft and reload the latest school information?")) { onChanged(); setFormVersion(n => n + 1); }
  }
  return <>
    <div className="pagehead"><div><h1>{title}</h1><p>{kind === "classes" ? "Browse classes or search by name." : kind === "students" ? "Search for a student or browse a selected class." : "Find a student or enter a voucher number."}</p></div>
      {role === "Management" && kind !== "fees" && <button type="button" className="primary" onClick={() => { setCreate(true); setMessage(""); }}><Plus size={18} />{addLabel}</button>}
    </div>
    {message && <p className="records-notice" role="status">{message}</p>}
    {kind === "fees" && <RecordFeedback {...summary} onRetry={summary.refresh}>
      {summary.data && <><p className="scope-note">School totals · {state.month || "All fee months"}</p>
        <StatTiles label="Fee summary" items={[
          { label: "Total issued", value: currency(summary.data.issued), icon: ReceiptText },
          { label: "Collected", value: currency(summary.data.paid), icon: CircleDollarSign, tone: "good" },
          { label: "Outstanding", value: currency(summary.data.balance), icon: AlertCircle, tone: summary.data.balance > 0 ? "warn" : undefined },
          { label: "Collection rate", value: summary.data.issued ? Math.round(summary.data.paid / summary.data.issued * 100) + "%" : "—", icon: Wallet },
        ]} /></>}
    </RecordFeedback>}
    {kind === "fees" && role === "Management" && <ClassPrintWorkspace mode="vouchers" />}
    {kind !== "fees" && <StatTiles label={title + " summary"} items={kind === "students" ? [
      { label: "Active students", value: bootstrap.summary?.students ?? "—", icon: GraduationCap },
      { label: "Classes", value: bootstrap.summary?.classes ?? "—", icon: BookMarked },
    ] : [
      { label: "Classes", value: bootstrap.summary?.classes ?? "—", icon: BookMarked },
      { label: "Active students", value: bootstrap.summary?.students ?? "—", icon: GraduationCap },
      { label: "Average class size", value: bootstrap.summary?.classes ? Math.round((bootstrap.summary.students || 0) / bootstrap.summary.classes) : "—", icon: Users },
    ]} />}
    {!fewClasses && <section className="records-query-panel" aria-label={`${title} search`}>
      <SearchInput label={kind === "fees" ? "Search student or voucher" : kind === "students" ? "Search students" : "Search classes"}
        value={state.search} onChange={search => update({ search })} placeholder={kind === "fees" ? "Student name, ID, roll or voucher number" : "Type a name or ID — one character is enough"} />
      <div className="records-filters">
        {kind !== "classes" && <RecordPicker label="Browse a class" value={state.classroom} campus={campus} onChange={classroom => update({ classroom })} />}
        {kind === "fees" && <label className="field">Fee month<input type="month" value={state.month} onChange={event => update({ month: event.target.value })} /></label>}
        {kind !== "classes" && <label className="field">Status<select value={state.status} onChange={event => update({ status: event.target.value })}>
          <option value="">Any status</option>{(kind === "fees" ? ["Unpaid", "Part paid", "Paid"] : ["Active", "Inactive"]).map(value => <option key={value}>{value}</option>)}
        </select></label>}
      </div>
      {requested && <button type="button" className="records-clear" onClick={() => onState(emptyDirectory())}>Clear search and filters</button>}
      {kind !== "classes" && requested && ready && !!result.data?.items.length && <button type="button" className="secondary records-export" disabled={exporting} onClick={() => void exportMatches()}>
        <Download size={17} />{exporting ? "Exporting matching records…" : "Export matching records"}</button>}
    </section>}
    {!requested ? <div className="records-start"><span><Search size={30} /></span><h2>{kind === "students" ? "Find a student" : "Find a fee voucher"}</h2>
      <p>Enter at least one character, or choose a filter to load matching records.</p></div>
      : <RecordFeedback loading={shown.loading} error={shown.error} onRetry={shown.refresh}>
        {shown.items?.length === 0 && <div className="records-start"><h2>{kind === "classes" && !needle ? "No classes yet" : "No matching records"}</h2>
          <p>{kind === "classes" && !needle ? "Add a class to get started." : "Try a different search or clear a filter."}</p></div>}
        <div className="records-result-grid">{shown.items?.map(item => <button type="button" className="records-result-card" key={item.id} onClick={() => setSelected(item.id)}>
          <span className="records-result-icon">{kind === "fees" ? <Wallet size={25} /> : <GraduationCap size={25} />}</span>
          <strong>{item.name}</strong><span>{kind === "classes" ? "Class" : `${item.className} · Roll ${item.roll}`}</span>
          {kind === "classes" ? <span>{item.teacherName || "No class teacher"} · {item.studentCount} students</span>
            : kind === "fees" ? <><span>{item.month}{item.dueDate ? " · Due " + item.dueDate : ""}</span>
              <strong className="records-balance">{currency(item.balance || 0)}</strong><span>Balance remaining</span></> : null}
          <footer>{item.status ? <Badge text={item.status} /> : <span>Open class</span>}
            {kind === "fees" && !!item.balance && !!item.dueDate && today() > item.dueDate && <Badge text="Overdue" />}
            <ChevronRight size={19} /></footer>
        </button>)}</div>
        {kind !== "classes" && result.data && (state.offset > 0 || result.data.hasMore) && <nav className="records-pagination" aria-label={`${title} result pages`}>
          <button className="secondary" disabled={!state.offset} onClick={() => update({ offset: Math.max(0, state.offset - 20) })}>Previous</button>
          <span aria-live="polite">Page {Math.floor(state.offset / 20) + 1}</span>
          <button className="secondary" disabled={!result.data.hasMore} onClick={() => update({ offset: state.offset + 20 })}>Next</button>
        </nav>}
      </RecordFeedback>}
    {selected && (kind === "students" ? <StudentRecordDialog id={selected} role={role} campus={campus} onClose={() => setSelected("")} onChanged={changed} />
      : kind === "fees" ? <FeeRecordDialog id={selected} onClose={() => setSelected("")} onChanged={changed} />
        : <ClassRecordDialog id={selected} role={role} branches={bootstrap.branches} onClose={() => setSelected("")} onChanged={changed} />)}
    {create && <RecordModal title={addLabel} onClose={() => setCreate(false)}>
      <CreateRecordForm key={bootstrap.revision + ":" + formVersion} kind={kind} revision={bootstrap.revision} branches={bootstrap.branches} campus={campus}
        onReload={reloadForm} onSaved={result => { setCreate(false); setMessage(kind === "fees" ? `${result.created} fee vouchers created. Existing vouchers were kept.` : "Record saved.");
          if (kind === "students" && result.id) setSelected(result.id); changed(); }} />
    </RecordModal>}
  </>;
}

function CreateRecordForm({ kind, revision, branches, campus, onReload, onSaved }: {
  kind: DirectoryKind; revision: number; branches: Branch[]; campus: string; onReload: () => void; onSaved: (result: CommandResult) => void;
}) {
  const props = { revision, campus, onReload, onSaved };
  return kind === "students" ? <StudentRecordForm {...props} /> : <ClassRecordForm {...props} branches={branches} />;
}
