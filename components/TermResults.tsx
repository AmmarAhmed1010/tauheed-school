"use client";
import { useEffect, useState, type FormEvent } from "react";
import { useRecordQuery } from "@/lib/records-client";
import type { RecordAction, TermResult, TermResults, TermResultSubject } from "@/lib/school-records-types";
import { termChoices, termLabel } from "@/lib/student-report";
import { RecordFeedback } from "./RecordControls";
import { useRecordCommand } from "./RecordForms";
import { Badge } from "./SchoolBadge";

const score = (subject: TermResultSubject) => `${Number(subject.marksEarned)} / ${Number(subject.totalMarks)}`;
const percent = (term: TermResult) => term.percentage === null ? "—" : `${Number(term.percentage)}%`;

// School Admin enters marks per subject and publishes a term. Teachers have no
// result workflow, which is the point of replacing the exam system.
export function TermResultsPanel({ studentId }: { studentId: string }) {
  const query = useRecordQuery<TermResults>("term-results", { id: studentId });
  const [editing, setEditing] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const action = useRecordCommand();
  const data = query.data;
  async function run(act: RecordAction, input: Record<string, unknown>, revision: number, said: string) {
    setMessage("");
    // A conflict comes back as a 409, which the command hook reports through
    // action.conflict rather than a result.
    const saved = await action.send({ revision, action: act, input: { studentId, ...input } });
    if (saved) { setMessage(said); setEditing(null); query.refresh(); }
  }
  return <section className="student-report-section no-print"><h3>Term results</h3>
    <RecordFeedback {...query} onRetry={query.refresh}>
      {data && <>
        {!data.terms.length && <p>No results entered yet.</p>}
        {data.terms.map(term => <div className="student-report-entry" key={term.term}>
          <div className="student-report-entry-head">
            <div><strong>{termLabel(term.term)}</strong>
              <small>{Number(term.marksEarned)} of {Number(term.totalMarks)} · {percent(term)}</small></div>
            <Badge text={term.status} /></div>
          <dl className="student-report-ratings">{term.subjects.map(subject => <div key={subject.subject}>
            <dt>{subject.subject}{subject.status === "Draft" ? " (draft)" : ""}</dt>
            <dd>{score(subject)}{subject.feedback ? ` · ${subject.feedback}` : ""}
              <button type="button" className="secondary" disabled={editing !== null || action.busy}
                onClick={() => { setEditing(`${term.term}|${subject.subject}`); setMessage(""); }}>Edit</button>
              <button type="button" className="secondary" disabled={editing !== null || action.busy}
                onClick={() => { if (window.confirm(`Remove ${subject.subject} from ${termLabel(term.term)}?`))
                  void run("result.delete", { term: term.term, subject: subject.subject }, 0, "Subject removed."); }}>Remove</button>
            </dd></div>)}</dl>
          {term.subjects.map(subject => editing === `${term.term}|${subject.subject}` &&
            <SubjectResultForm key={subject.subject} term={term.term} subject={subject}
              busy={action.busy} error={action.error} conflict={action.conflict}
              onCancel={() => setEditing(null)} onReload={() => { setEditing(null); query.refresh(); }}
              onSubmit={input => void run("result.save", input, subject.version, "Result saved.")} />)}
          {term.status !== "Published" && editing === null &&
            <button type="button" className="primary" disabled={action.busy}
              onClick={() => void run("result.publish", { term: term.term }, 0, `${termLabel(term.term)} published to parents.`)}>
              {term.status === "Part published" ? "Publish the remaining subjects" : "Publish to parents"}</button>}
        </div>)}
        {editing === "new"
          ? <SubjectResultForm busy={action.busy} error={action.error} conflict={action.conflict}
              onCancel={() => setEditing(null)} onReload={() => { setEditing(null); query.refresh(); }}
              onSubmit={input => void run("result.save", input, 0, "Result saved.")} />
          : <div className="records-actions"><button type="button" className="secondary" disabled={action.busy}
              onClick={() => { setEditing("new"); setMessage(""); }}>Add a subject result</button></div>}
        <p className="scope-note">Drafts stay inside the school. Publishing a term shows it to linked parents;
          a correction to an already published subject reaches them straight away.</p>
        {message && <p role="status" className="records-notice">{message}</p>}
        {action.error && editing === null && <p className="records-error" role="alert">{action.error}</p>}
      </>}
    </RecordFeedback>
  </section>;
}

function SubjectResultForm({ term, subject, busy, error, conflict, onCancel, onReload, onSubmit }: {
  term?: string; subject?: TermResultSubject; busy: boolean; error: string; conflict: boolean;
  onCancel: () => void; onReload: () => void; onSubmit: (input: Record<string, unknown>) => void;
}) {
  const [chosen, setChosen] = useState(term || termChoices()[0]);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    onSubmit({ term: chosen, subject: String(values.get("subject") || "").trim(),
      marksEarned: Number(values.get("marksEarned")), totalMarks: Number(values.get("totalMarks")),
      feedback: String(values.get("feedback") || "") });
  }
  return <form className="student-report-editor" onSubmit={submit}>
    <fieldset disabled={busy}>
      <label className="field">Term<select value={chosen} disabled={!!term}
        onChange={event => setChosen(event.target.value)}>
        {(term ? [term] : termChoices()).map(value => <option key={value} value={value}>{termLabel(value)}</option>)}
      </select></label>
      <label className="field">Subject<input name="subject" maxLength={120} required readOnly={!!subject}
        defaultValue={subject?.subject || ""} /></label>
      <label className="field">Marks earned<input name="marksEarned" type="number" min="0" max="9999" step="0.01" required
        defaultValue={subject ? Number(subject.marksEarned) : ""} /></label>
      <label className="field">Total marks<input name="totalMarks" type="number" min="0.01" max="9999" step="0.01" required
        defaultValue={subject ? Number(subject.totalMarks) : 100} /></label>
      <label className="field">Feedback (optional)<textarea name="feedback" maxLength={2000} rows={2}
        defaultValue={subject?.feedback || ""} /></label>
      {error && <p className="records-error" role="alert">{error}</p>}
      {conflict && <button type="button" className="secondary"
        onClick={() => { if (window.confirm("Discard this draft and load the latest result?")) onReload(); }}>Reload latest result</button>}
      <div className="records-actions"><button type="submit" className="primary">{busy ? "Saving…" : "Save result"}</button>
        <button type="button" className="secondary" onClick={onCancel}>Cancel</button></div>
    </fieldset>
  </form>;
}

// The parent view. Only published terms ever arrive here.
export function ParentTermResults({ studentId }: { studentId: string }) {
  const query = useRecordQuery<TermResults>("term-results", { id: studentId });
  const [printing, setPrinting] = useState(false);
  useEffect(() => {
    if (!printing) return;
    const done = () => setPrinting(false);
    document.body.classList.add("printing-student-report");
    window.addEventListener("afterprint", done);
    const frame = requestAnimationFrame(() => window.print());
    return () => { cancelAnimationFrame(frame); window.removeEventListener("afterprint", done); document.body.classList.remove("printing-student-report"); };
  }, [printing]);
  const data = query.data;
  return <RecordFeedback {...query} onRetry={query.refresh}>
    {data && (!data.terms.length
      ? <p className="scope-note">No results have been published yet. The school publishes each term once marking is complete.</p>
      : <>
        <div className="records-actions no-print"><button type="button" className="secondary"
          onClick={() => setPrinting(true)}>Print or save as PDF</button></div>
        <div className={printing ? "student-report-print" : undefined}>
          <TermResultsPrint data={data} />
        </div>
      </>)}
  </RecordFeedback>;
}

export function TermResultsPrint({ data }: { data: TermResults }) {
  return <article className="student-report">
    <header className="student-report-head"><div><p>Tauheed School</p><h1>Term results</h1>
      <h2>{data.studentName}</h2><p>{data.className} · Roll {data.roll}</p></div></header>
    {data.terms.map(term => <section className="student-report-section" key={term.term}>
      <h3>{termLabel(term.term)}</h3>
      <p>{Number(term.marksEarned)} of {Number(term.totalMarks)} marks · {percent(term)}</p>
      <dl className="student-report-ratings">{term.subjects.map(subject => <div key={subject.subject}>
        <dt>{subject.subject}</dt><dd>{score(subject)}{subject.feedback ? ` · ${subject.feedback}` : ""}</dd>
      </div>)}</dl>
    </section>)}
  </article>;
}
