"use client";
import { useEffect, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { useRecordQuery, useSearchText } from "@/lib/records-client";
import type { PublishedReport, RecordRole, ReportPublications, SearchPage, SearchRecord } from "@/lib/school-records-types";
import { attendanceRate, classRatingAreas, reportRatings, termChoices, termLabel, type ClassRemark, type ReportRating, type StudentReport, type SubjectRemark } from "@/lib/student-report";
import { ClassPicker, RecordFeedback, RecordPicker, SearchInput } from "./RecordControls";
import { useRecordCommand } from "./RecordForms";
import { ClassPrintWorkspace } from "./ClassPrintWorkspace";
import { RecordModal } from "./RecordModal";
import { StudentRemarks } from "./StudentRemarks";
import { Badge } from "./SchoolBadge";
import { ChevronRight } from "lucide-react";

// Where reports are written: choose a class, then a student's report or the
// class-wide remarks. Other screens show reports read-only and link here.
export function StudentReportsWorkspace({ role }: { role: RecordRole }) {
  const [classroom, setClassroom] = useState<SearchRecord | null>(null);
  const [view, setView] = useState<"Students" | "Remarks" | "Print">("Students");
  const [student, setStudent] = useState<SearchRecord | null>(null);
  const [found, setFound] = useState<SearchRecord | null>(null);
  useEffect(() => {
    // A link from a student or class page opens that student's report here.
    const params = new URLSearchParams(window.location.hash.split("?")[1]);
    const id = params.get("student");
    if (id) setStudent({ id, name: params.get("name") || "Student" });
  }, []);
  const views = role === "Management" ? ["Students", "Remarks", "Print"] as const : ["Students", "Remarks"] as const;
  return <><div className="pagehead"><div><h1>Student reports</h1><p>Choose a class, then open a student’s report or enter remarks for the whole class.</p></div></div>
    <section className="records-query-panel">
      <ClassPicker label="Class" required value={classroom} onChange={value => { setClassroom(value); setView("Students"); }} />
      {classroom && <div className="choice-tabs view-tabs" role="tablist" aria-label="Report view">{views.map(name =>
        <button type="button" role="tab" key={name} aria-selected={view === name} onClick={() => setView(name)}>
          {name === "Students" ? "Student reports" : name === "Remarks" ? "Class remarks" : "Print class reports"}</button>)}</div>}
    </section>
    {!classroom && <section className="records-query-panel"><RecordPicker label="Or find a student" kind="students" value={found}
      onChange={value => { setFound(null); if (value) setStudent(value); }} /></section>}
    {classroom && view === "Students" && <ClassRoster key={classroom.id} classId={classroom.id} onOpen={setStudent} />}
    {classroom && view === "Remarks" && <StudentRemarks key={classroom.id} classId={classroom.id} className={classroom.name} />}
    {classroom && view === "Print" && <ClassPrintWorkspace key={classroom.id} mode="reports" classroom={classroom} />}
    {student && <RecordModal title={student.name && student.name !== "Student" ? `${student.name}’s report` : "Student report"}
      backLabel="Back to reports" onClose={() => setStudent(null)}>
      <StudentReportView key={student.id} id={student.id} editable canPrint={role === "Management"} />
    </RecordModal>}
  </>;
}

export function ClassRoster({ classId, onOpen }: { classId: string; onOpen: (student: SearchRecord) => void }) {
  const [search, setSearch] = useState("");
  const [offset, setOffset] = useState(0);
  const { query, ready } = useSearchText(search);
  const roster = useRecordQuery<SearchPage>("class-students", { id: classId, q: query, limit: 20, offset }, ready);
  return <section className="records-query-panel" aria-label="Students in this class">
    <SearchInput label="Search this class" value={search} onChange={value => { setSearch(value); setOffset(0); }} placeholder="Name or roll number" />
    <RecordFeedback loading={!ready || roster.loading} error={roster.error} onRetry={roster.refresh}>
      <div className="report-roster">{roster.data?.items.map(item => <button type="button" key={item.id} className="records-compact-row" onClick={() => onOpen(item)}>
        <span><strong>{item.name}</strong><small>Roll {item.roll}</small></span><Badge text={item.status || "Active"} /><ChevronRight size={18} aria-hidden="true" />
      </button>)}</div>
      {roster.data?.items.length === 0 && <p>No matching students in this class.</p>}
      {roster.data && (offset > 0 || roster.data.hasMore) && <div className="records-pagination">
        <button type="button" className="secondary" disabled={!offset} onClick={() => setOffset(n => Math.max(0, n - 20))}>Previous</button>
        <span>Page {Math.floor(offset / 20) + 1}</span>
        <button type="button" className="secondary" disabled={!roster.data.hasMore} onClick={() => setOffset(n => n + 20)}>Next</button></div>}
    </RecordFeedback>
  </section>;
}

// Read-only outside Student reports; there a teacher or the School Admin edits.
export function StudentReportView({ id, onBack, editable = false, canPrint = true, canPublish = true, role }: {
  id: string; onBack?: () => void; editable?: boolean; canPrint?: boolean; canPublish?: boolean; role?: RecordRole;
}) {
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
            {canPrint && <button type="button" className="secondary" disabled={editing !== null} onClick={() => setPrinting(true)}>Print report</button>}
            {!editable && role && role !== "IT" && (data.classRemark.canEdit || data.subjects.some(subject => subject.canEdit)) &&
              <a className="primary report-edit-link" href={`#${role.toLowerCase()}/student-reports?student=${encodeURIComponent(id)}&name=${encodeURIComponent(data.studentName)}`}>Edit in Student reports</a>}
          </div></header>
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
              {editable && subject.canEdit && editing !== `subject:${subject.subjectId}` && <button type="button" className="secondary no-print" disabled={editing !== null} onClick={() => { setEditing(`subject:${subject.subjectId}`); setMessage(""); }}>Update remark</button>}</div>
            {editing === `subject:${subject.subjectId}` ? <ReportEditor key={subject.subjectId + subject.version} section="subject" studentId={id} item={subject}
              onCancel={() => setEditing(null)} onReload={() => { setEditing(null); query.refresh(); }}
              onSaved={() => { setEditing(null); setMessage("Subject remark saved."); query.refresh(); }} />
              : <><p>{subject.rating || "No rating yet"}</p>{subject.comment && <p className="student-report-comment">{subject.comment}</p>}</>}
          </div>)}
        </section>
        {editable && canPublish && <ReportPublishing studentId={id} />}
        <section className="student-report-section"><div className="student-report-entry-head"><div><h3>Class teacher remarks</h3>
          <small>{data.classRemark.teacherName || "No class teacher assigned"}</small></div>
          {editable && data.classRemark.canEdit && editing !== "class" && <button type="button" className="secondary no-print" disabled={editing !== null} onClick={() => { setEditing("class"); setMessage(""); }}>Update class remarks</button>}</div>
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
              {termChoices().map(value => <option key={value} value={value}>{termLabel(value)}</option>)}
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
