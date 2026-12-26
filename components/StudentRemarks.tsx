"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { commandRecords, fetchRecords, RecordRequestError } from "@/lib/records-client";
import type { SearchPage, SearchRecord } from "@/lib/school-records-types";
import { classRatingAreas, reportRatings, type ClassRemark, type ReportRating, type StudentReport } from "@/lib/student-report";
import { rollOrder } from "@/lib/class-print";
import { RecordFeedback } from "./RecordControls";
import { ArrowLeft, ChevronRight, CircleCheck, NotebookPen } from "lucide-react";

type Draft = { rating: ReportRating | ""; ratings: ClassRemark["ratings"]; comment: string };
type Row = { student: SearchRecord; report: StudentReport };

async function classReports(classId: string) {
  const roster: SearchRecord[] = [];
  for (let offset = 0; offset < 2000; offset += 20) {
    const page = await fetchRecords<SearchPage>("class-students", { id: classId, offset, limit: 20 });
    roster.push(...page.items.filter(item => (item.status || "Active") === "Active"));
    if (!page.hasMore) break;
  }
  roster.sort(rollOrder);
  const rows: Row[] = [];
  for (let i = 0; i < roster.length; i += 6)
    rows.push(...await Promise.all(roster.slice(i, i + 6).map(async student =>
      ({ student, report: await fetchRecords<StudentReport>("student-report", { id: student.id }) }))));
  return rows;
}
function draftOf(report: StudentReport, section: string): Draft {
  if (section === "class") return { rating: "", ratings: { ...report.classRemark.ratings }, comment: report.classRemark.comment || "" };
  const subject = report.subjects.find(item => item.subjectId === section);
  return { rating: subject?.rating || "", ratings: {}, comment: subject?.comment || "" };
}
const sameDraft = (a: Draft, b: Draft) => a.rating === b.rating && a.comment.trim() === b.comment.trim() && JSON.stringify(a.ratings) === JSON.stringify(b.ratings);

// One screen to enter a subject's (or the class teacher's) remarks for the
// whole class, then save only the rows that changed. With checklist (IT), it
// first lists every set of remarks the class needs, whom to ask and how many are
// entered; choosing one opens the same entry screen.
export function StudentRemarks({ classId, className, checklist = false, onDirtyChange }: {
  classId: string; className: string; checklist?: boolean; onDirtyChange?: (dirty: boolean) => void;
}) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState("");
  const [section, setSection] = useState("");
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [failures, setFailures] = useState<string[]>([]);
  const load = useCallback(async () => {
    setRows(null); setError("");
    try { setRows(await classReports(classId)); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not load the class."); }
  }, [classId]);
  useEffect(() => { void load(); }, [load]);
  const sections = useMemo(() => {
    const first = rows?.[0]?.report;
    if (!first) return [];
    return [...first.subjects.filter(subject => subject.canEdit).map(subject => ({ id: subject.subjectId, label: subject.name, note: subject.teacherName })),
      ...(first.classRemark.canEdit ? [{ id: "class", label: "Class teacher remarks", note: first.classRemark.teacherName || "" }] : [])];
  }, [rows]);
  // Everything the class needs, class teacher first, for the checklist.
  const needed = useMemo(() => {
    const first = rows?.[0]?.report;
    if (!rows || !first) return [];
    const count = (id: string) => rows.filter(row => (id === "class" ? row.report.classRemark.version
      : row.report.subjects.find(item => item.subjectId === id)?.version || 0) > 0).length;
    return [{ id: "class", label: "Class teacher remarks", note: first.classRemark.teacherName || "", canEdit: first.classRemark.canEdit, entered: count("class") },
      ...first.subjects.map(subject => ({ id: subject.subjectId, label: subject.name, note: subject.teacherName || "", canEdit: subject.canEdit, entered: count(subject.subjectId) }))];
  }, [rows]);
  useEffect(() => {
    if (!sections.length) return;
    setSection(current => sections.some(item => item.id === current) ? current : checklist ? "" : sections[0].id);
  }, [sections, checklist]);
  useEffect(() => {
    if (!rows || !section) return;
    setDrafts(Object.fromEntries(rows.map(row => [row.student.id, draftOf(row.report, section)])));
    setFailures([]);
  }, [rows, section]);
  const changed = rows && section ? rows.filter(row => drafts[row.student.id] && !sameDraft(drafts[row.student.id], draftOf(row.report, section))) : [];
  const dirty = changed.length > 0;
  useEffect(() => { onDirtyChange?.(dirty); }, [dirty, onDirtyChange]);
  useEffect(() => () => onDirtyChange?.(false), [onDirtyChange]);
  function backToChecklist() {
    if (changed.length && !window.confirm(`Discard ${changed.length} unsaved ${changed.length === 1 ? "remark" : "remarks"}?`)) return;
    setSection(""); setDrafts({}); setMessage(""); setFailures([]);
  }
  function change(id: string, next: Partial<Draft>) { setDrafts(old => ({ ...old, [id]: { ...old[id], ...next } })); setMessage(""); }
  function choose(next: string) {
    if (next === section) return;
    if (changed.length && !window.confirm(`Discard ${changed.length} unsaved ${changed.length === 1 ? "remark" : "remarks"}?`)) return;
    setSection(next); setMessage("");
  }
  async function save() {
    setSaving(true); setMessage(""); setFailures([]);
    const failed: string[] = [];
    let saved = 0;
    for (const row of changed) {
      const draft = drafts[row.student.id];
      const subject = row.report.subjects.find(item => item.subjectId === section);
      if (section !== "class" && !draft.rating) { failed.push(`${row.student.name}: choose a rating`); continue; }
      if (section === "class" && !Object.keys(draft.ratings).length && !draft.comment.trim()) { failed.push(`${row.student.name}: add a rating or comment`); continue; }
      try {
        await commandRecords(section === "class"
          ? { revision: row.report.classRemark.version, action: "report.save", input: { studentId: row.student.id, section: "class", ratings: draft.ratings, comment: draft.comment.trim() } }
          : { revision: subject!.version, action: "report.save", input: { studentId: row.student.id, section: "subject", subjectId: section, rating: draft.rating, comment: draft.comment.trim() } });
        saved++;
      } catch (e) {
        failed.push(`${row.student.name}: ${e instanceof RecordRequestError && e.status === 409 ? "changed by someone else; reload to see it" : e instanceof Error ? e.message : "not saved"}`);
      }
    }
    setSaving(false);
    setFailures(failed);
    setMessage(saved ? `${saved} ${saved === 1 ? "remark" : "remarks"} saved.` : "");
    if (saved) {
      // Keep the rows that failed as typed; reload the rest.
      const keep = Object.fromEntries(changed.filter(row => failed.some(f => f.startsWith(row.student.name + ":"))).map(row => [row.student.id, drafts[row.student.id]]));
      const fresh = await classReports(classId).catch(() => null);
      if (fresh) { setRows(fresh); window.setTimeout(() => setDrafts(old => ({ ...old, ...keep })), 0); }
    }
  }
  const current = sections.find(item => item.id === section);
  const select = (value: ReportRating | "", onChange: (value: ReportRating | "") => void, label: string, required: boolean) =>
    <label className="field remarks-field">{label}<select value={value} required={required} onChange={event => onChange(event.target.value as ReportRating | "")}>
      <option value="">{required ? "Choose rating" : "No rating"}</option>{reportRatings.map(rating => <option key={rating}>{rating}</option>)}</select></label>;
  return <section className="student-remarks" aria-label={`Remarks for ${className}`}>
    <RecordFeedback loading={!rows && !error} error={error} onRetry={() => void load()}>
      {rows && !rows.length && <p className="records-feedback">No active students in this class.</p>}
      {rows && !!rows.length && !sections.length && <p className="records-feedback">{checklist
        ? "This class has no class teacher or subject teachers yet. Assign them in Classes first." : "You have no remarks to enter for this class."}</p>}
      {rows && !!rows.length && !!sections.length && checklist && !section && <>
        <p className="scope-note remarks-checklist-note">Ask each teacher, then tap their row to enter remarks for the whole class.</p>
        <div className="remarks-checklist">{needed.map(item => {
          const done = item.entered >= rows.length;
          return <button type="button" key={item.id} className={done ? "remarks-check is-done" : "remarks-check"} disabled={!item.canEdit} onClick={() => setSection(item.id)}>
            <span className="remarks-check-icon">{done ? <CircleCheck size={22} aria-hidden="true" /> : <NotebookPen size={22} aria-hidden="true" />}</span>
            <span className="remarks-check-copy"><strong>{item.label}</strong>
              <small>{item.canEdit ? `Ask ${item.note}` : item.id === "class" ? "No class teacher assigned" : "No teacher assigned"}</small></span>
            <span className="remarks-check-count">{item.entered} of {rows.length} entered</span>
            {item.canEdit && <ChevronRight size={18} aria-hidden="true" />}
          </button>;
        })}</div>
      </>}
      {rows && !!rows.length && !!sections.length && !!section && <>
        {checklist ? <div className="records-query-panel remarks-entry-head">
          <button type="button" className="secondary" disabled={saving} onClick={backToChecklist}><ArrowLeft size={17} aria-hidden="true" />Back to checklist</button>
          <div><h2 className="remarks-checklist-title">{current?.label}</h2>
            {current?.note && <p className="scope-note">Ask {current.note} · {className}</p>}</div>
        </div> : <div className="records-query-panel">
          <span className="choice-tabs-label">Remarks for</span>
          <div className="choice-tabs" role="tablist" aria-label="Remarks section">{sections.map(item =>
            <button type="button" role="tab" key={item.id} aria-selected={section === item.id} onClick={() => choose(item.id)}>{item.label}</button>)}</div>
          {current?.note && <p className="scope-note">{current.id === "class" ? "Class teacher" : "Subject teacher"}: {current.note}</p>}
        </div>}
        <div className="remarks-list">{rows.map(row => {
          const draft = drafts[row.student.id];
          if (!draft) return null;
          const dirty = !sameDraft(draft, draftOf(row.report, section));
          return <article key={row.student.id} className={dirty ? "remarks-row is-dirty" : "remarks-row"}>
            <header><strong>{row.student.name}</strong><small>Roll {row.student.roll}{dirty ? " · unsaved" : ""}</small></header>
            <div className="remarks-inputs">
              {section === "class" ? classRatingAreas.map(([key, label]) => <div key={key}>{select(draft.ratings[key] || "", value => {
                const ratings = { ...draft.ratings }; if (value) ratings[key] = value; else delete ratings[key];
                change(row.student.id, { ratings });
              }, label, false)}</div>) : select(draft.rating, value => change(row.student.id, { rating: value }), "Rating", false)}
              <label className="field remarks-comment">Comment<input value={draft.comment} maxLength={2000} placeholder="Optional"
                onChange={event => change(row.student.id, { comment: event.target.value })} /></label>
            </div>
          </article>;
        })}</div>
        <div className="records-save-bar remarks-save" role="region" aria-label="Save remarks">
          <span>{changed.length ? `${changed.length} unsaved ${changed.length === 1 ? "change" : "changes"}` : message || "No changes"}</span>
          <button type="button" className="secondary" disabled={saving || !changed.length} onClick={() => setDrafts(Object.fromEntries(rows.map(row => [row.student.id, draftOf(row.report, section)])))}>Undo changes</button>
          <button type="button" className="primary" disabled={saving || !changed.length} onClick={() => void save()}>{saving ? "Saving…" : "Save remarks"}</button>
        </div>
        {!!failures.length && <div className="records-error" role="alert"><p>Some remarks were not saved:</p><ul>{failures.map(f => <li key={f}>{f}</li>)}</ul></div>}
      </>}
    </RecordFeedback>
  </section>;
}
