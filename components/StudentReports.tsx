"use client";
import { useEffect, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { useRecordQuery } from "@/lib/records-client";
import type { PublishedReport, ReportPublications, SearchRecord } from "@/lib/school-records-types";
import { attendanceRate, classRatingAreas, reportRatings, type ClassRemark, type ReportRating, type StudentReport, type SubjectRemark } from "@/lib/student-report";
import { RecordFeedback, RecordPicker } from "./RecordControls";
import { useRecordCommand } from "./RecordForms";
import { ClassPrintWorkspace } from "./ClassPrintWorkspace";

export function StudentReportsWorkspace() {
  const [student, setStudent] = useState<SearchRecord | null>(null);
  return <><div className="pagehead"><div><h1>Student reports</h1><p>Choose a student to view attendance and teacher remarks.</p></div></div>
    <ClassPrintWorkspace mode="reports" />
    <section className="records-query-panel"><RecordPicker label="Find a student" kind="students" required value={student} onChange={setStudent} /></section>
    {student && <StudentReportView key={student.id} id={student.id} />}
  </>;
}

export function StudentReportView({ id, onBack }: { id: string; onBack?: () => void }) {
  const query = useRecordQuery<StudentReport>("student-report", { id });
  const [editing, setEditing] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [printing, setPrinting] = useState(false);
  const data = query.data;
  useEffect(() => {
    if (!printing) return;
    const done = () => setPrinting(false);
    document.body.classList.add("printing-student-report");
    window.addEventListener("afterprint", done);
    const frame = requestAnimationFrame(() => window.print());
    return () => { cancelAnimationFrame(frame); window.removeEventListener("afterprint", done); document.body.classList.remove("printing-student-report"); };
  }, [printing]);
  return <div className="student-report">
    {onBack && <button type="button" className="secondary no-print" onClick={onBack}>Back to student</button>}
    <RecordFeedback {...query} onRetry={query.refresh}>
      {data && <>
        <header className="student-report-head"><div><p className="scope-note">Student report</p><h2>{data.studentName}</h2>
          <p>{data.className} · Roll {data.roll}</p></div>
          <div className="records-actions no-print"><button type="button" className="secondary" disabled={editing !== null} onClick={query.refresh}>Refresh report</button>
            <button type="button" className="secondary" disabled={editing !== null} onClick={() => setPrinting(true)}>Print report</button></div></header>
        {message && <p role="status" className="records-notice">{message}</p>}
        <section className="student-report-section"><h3>Attendance</h3><p>All recorded days in {data.className}</p>
          <div className="student-report-stats">{[["Attendance rate", attendanceRate(data.attendance) === null ? "—" : `${attendanceRate(data.attendance)}%`],
            ["Present", data.attendance.present], ["Late", data.attendance.late], ["Absent", data.attendance.absent], ["Excused", data.attendance.excused]].map(([label, value]) =>
            <div key={label}><strong>{value}</strong><span>{label}</span></div>)}</div>
          <small>Rate includes late days as attended and excludes excused days.</small></section>
        <section className="student-report-section"><h3>Subject teacher remarks</h3>
          {!data.subjects.length && <p>No subjects assigned to this class.</p>}
          {data.subjects.map(subject => <div className="student-report-entry" key={subject.subjectId}>
            <div className="student-report-entry-head"><div><strong>{subject.name}</strong><small>{subject.teacherName || "Unassigned teacher"}</small></div>
              {subject.canEdit && editing !== `subject:${subject.subjectId}` && <button type="button" className="secondary no-print" disabled={editing !== null} onClick={() => { setEditing(`subject:${subject.subjectId}`); setMessage(""); }}>Update remark</button>}</div>
            {editing === `subject:${subject.subjectId}` ? <ReportEditor key={subject.subjectId + subject.version} section="subject" studentId={id} item={subject}
              onCancel={() => setEditing(null)} onReload={() => { setEditing(null); query.refresh(); }}
              onSaved={() => { setEditing(null); setMessage("Subject remark saved."); query.refresh(); }} />
              : <><p>{subject.rating || "No rating yet"}</p>{subject.comment && <p className="student-report-comment">{subject.comment}</p>}</>}
          </div>)}
        </section>
        <ReportPublishing studentId={id} />
        <section className="student-report-section"><div className="student-report-entry-head"><div><h3>Class teacher remarks</h3>
          <small>{data.classRemark.teacherName || "No class teacher assigned"}</small></div>
          {data.classRemark.canEdit && editing !== "class" && <button type="button" className="secondary no-print" disabled={editing !== null} onClick={() => { setEditing("class"); setMessage(""); }}>Update class remarks</button>}</div>
          {editing === "class" ? <ReportEditor key={data.classRemark.version} section="class" studentId={id} item={data.classRemark}
            onCancel={() => setEditing(null)} onReload={() => { setEditing(null); query.refresh(); }}
            onSaved={() => { setEditing(null); setMessage("Class remarks saved."); query.refresh(); }} /> : <>
            <dl className="student-report-ratings">{classRatingAreas.map(([key, label]) => <div key={key}><dt>{label}</dt><dd>{data.classRemark.ratings[key] || "No rating yet"}</dd></div>)}</dl>
            {data.classRemark.comment && <p className="student-report-comment">{data.classRemark.comment}</p>}</>}
        </section>
      </>}
    </RecordFeedback>
    {printing && data && createPortal(<div className="student-report-print"><ReportPrint data={data} /></div>, document.body)}
  </div>;
}

// Parent-teacher meeting terms. Publishing freezes the remarks and attendance as
// they stand, so parents read what was shown at the meeting and never a draft.
export const reportTerms = ["T1", "T2", "T3"] as const;
export const termLabel = (term: string) => {
  const [year, index] = term.split("-T");
  return index ? `Term ${index} ${year}` : term;
};

function ReportPublishing({ studentId }: { studentId: string }) {
  const query = useRecordQuery<ReportPublications>("report-publications", { id: studentId });
  const [term, setTerm] = useState(`${new Date().getFullYear()}-T1`);
  const [message, setMessage] = useState("");
  const action = useRecordCommand();
  const data = query.data;
  async function publish() {
    if (!data?.classId) return;
    setMessage("");
    const saved = await action.send({ revision: 0, action: "report.publish", input: { classId: data.classId, term } });
    if (saved) { setMessage(`${termLabel(term)} published for ${saved.created} students in this class.`); query.refresh(); }
  }
  return <section className="student-report-section no-print"><h3>Parent-teacher meeting</h3>
    <RecordFeedback {...query} onRetry={query.refresh}>
      {data && <>
        {!data.items.length && <p>No term has been published to parents yet.</p>}
        {!!data.items.length && <dl className="student-report-ratings">{data.items.map(item =>
          <div key={item.term}><dt>{termLabel(item.term)}</dt>
            <dd>Published {new Date(item.publishedAt).toLocaleDateString()} by {item.publisherName || "the school"}</dd></div>)}</dl>}
        {data.canPublish && <>
          <p className="scope-note">Publishing freezes the remarks and attendance above for the whole class.
            Publishing a term again replaces its frozen copy.</p>
          <div className="records-actions">
            <label className="field">Term<select value={term} onChange={event => setTerm(event.target.value)}>
              {[new Date().getFullYear(), new Date().getFullYear() - 1].map(year => reportTerms.map(t =>
                <option key={`${year}-${t}`} value={`${year}-${t}`}>{termLabel(`${year}-${t}`)}</option>))}
            </select></label>
            <button type="button" className="primary" disabled={action.busy} onClick={() => void publish()}>
              {action.busy ? "Publishing…" : "Publish to parents"}</button>
          </div></>}
        {!data.canPublish && <p className="scope-note">Only the class teacher or School Admin can publish a term.</p>}
        {message && <p role="status" className="records-notice">{message}</p>}
        {action.error && <p className="records-error" role="alert">{action.error}</p>}
      </>}
    </RecordFeedback>
  </section>;
}

// A frozen snapshot renders through the same print layout as the live report.
export function PublishedReportView({ studentId, term }: { studentId: string; term: string }) {
  const query = useRecordQuery<PublishedReport>("published-report", { id: studentId, term });
  return <RecordFeedback {...query} onRetry={query.refresh}>
    {query.data && <div className="student-report">
      <p className="scope-note">{termLabel(query.data.term)} · published
        {" " + new Date(query.data.publishedAt).toLocaleDateString()} by {query.data.publisherName || "the school"}</p>
      <ReportPrint data={query.data.record} />
    </div>}
  </RecordFeedback>;
}

export function ReportPrint({ data }: { data: StudentReport }) {
  return <article className="student-report"><header className="student-report-head"><div><p>Tauheed School</p><h1>Student report</h1>
    <h2>{data.studentName}</h2><p>{data.className} · Roll {data.roll}</p></div></header>
    <section className="student-report-section"><h3>Attendance</h3><p>All recorded days in {data.className}</p>
      <dl className="student-report-ratings"><div><dt>Attendance rate</dt><dd>{attendanceRate(data.attendance) === null ? "—" : `${attendanceRate(data.attendance)}%`}</dd></div>
        {Object.entries(data.attendance).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      <small>Late days count as attended. Excused days are excluded from the rate.</small></section>
    <section className="student-report-section"><h3>Subject teacher remarks</h3>
      {data.subjects.map(s => <div className="student-report-entry" key={s.subjectId}><strong>{s.name}</strong><small>{s.teacherName}</small>
        <p>{s.rating || "No rating yet"}</p><p className="student-report-comment">{s.comment}</p></div>)}
      {!data.subjects.length && <p>No subjects assigned.</p>}</section>
    <section className="student-report-section"><h3>Class teacher remarks</h3><small>{data.classRemark.teacherName || "Unassigned"}</small>
      <dl className="student-report-ratings">{classRatingAreas.map(([key, label]) => <div key={key}><dt>{label}</dt><dd>{data.classRemark.ratings[key] || "No rating yet"}</dd></div>)}</dl>
      <p className="student-report-comment">{data.classRemark.comment}</p></section></article>;
}

function ReportEditor({ section, studentId, item, onCancel, onReload, onSaved }: {
  section: "subject" | "class"; studentId: string; item: SubjectRemark | ClassRemark;
  onCancel: () => void; onReload: () => void; onSaved: () => void;
}) {
  const [rating, setRating] = useState<ReportRating | "">("rating" in item ? item.rating || "" : "");
  const [ratings, setRatings] = useState<ClassRemark["ratings"]>("ratings" in item ? item.ratings : {});
  const [comment, setComment] = useState(item.comment);
  const action = useRecordCommand();
  async function save(event: FormEvent) {
    event.preventDefault();
    const input = section === "subject" && "subjectId" in item
      ? { studentId, section, subjectId: item.subjectId, rating, comment }
      : { studentId, section, ratings, comment };
    if (await action.send({ revision: item.version, action: "report.save", input })) onSaved();
  }
  function select(value: ReportRating | "", change: (value: ReportRating | "") => void, label: string, required: boolean) {
    return <label className="field">{label}<select required={required} value={value} onChange={e => change(e.target.value as ReportRating | "")}>
      <option value="">Choose rating</option>{reportRatings.map(r => <option key={r}>{r}</option>)}</select></label>;
  }
  return <form className="student-report-editor" onSubmit={event => void save(event)}>
    <fieldset disabled={action.busy}>
      {section === "subject" ? select(rating, setRating, "Subject rating", true) : classRatingAreas.map(([key, label]) =>
        <div key={key}>{select(ratings[key] || "", value => setRatings(old => {
          const next = { ...old }; if (value) next[key] = value; else delete next[key]; return next;
        }), label, false)}</div>)}
      <label className="field">Comment (optional)<textarea maxLength={2000} value={comment} onChange={e => setComment(e.target.value)} rows={3} /></label>
      {action.error && <p className="records-error" role="alert">{action.error}</p>}
      {action.conflict && <button type="button" className="secondary" onClick={() => { if (window.confirm("Discard this draft and reload the latest remark?")) onReload(); }}>Reload latest remark</button>}
      <div className="records-actions"><button type="submit" className="primary" disabled={section === "class" && !Object.keys(ratings).length && !comment.trim()}>
        {action.busy ? "Saving…" : "Save remark"}</button><button type="button" className="secondary" onClick={onCancel}>Cancel</button></div>
    </fieldset>
  </form>;
}
