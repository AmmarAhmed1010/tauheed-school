"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { BookMarked, ClipboardCheck, GraduationCap } from "lucide-react";
import { useRecordQuery } from "@/lib/records-client";
import { dateLabel, today, type Mark } from "@/lib/management";
import type { AttendanceData, SearchRecord } from "@/lib/school-records-types";
import { attendanceLabels, AttendanceLegend } from "./SchoolBadge";
import { RecordFeedback, RecordPicker, SearchInput } from "./RecordControls";
import { useRecordCommand } from "./RecordForms";
import { StatTiles } from "./StatTiles";
import type { Bootstrap } from "@/lib/school-records-types";

export function AttendanceWorkspace({ campus, onDirtyChange, onChanged, summary }: {
  campus: string; onDirtyChange: (dirty: boolean) => void; onChanged: () => void; summary?: Bootstrap["summary"];
}) {
  const [classroom, setClassroom] = useState<SearchRecord | null>(null);
  const [day, setDay] = useState(today());
  const [active, setActive] = useState<{ classroom: SearchRecord; day: string } | null>(null);
  const dirty = useRef(false);
  const updateDirty = useCallback((value: boolean) => { dirty.current = value; onDirtyChange(value); }, [onDirtyChange]);
  useEffect(() => () => onDirtyChange(false), [onDirtyChange]);
  function open(chosen = classroom) {
    if (!chosen || !day || day > today()) return;
    const classroom = chosen;
    if (active?.classroom.id === classroom.id && active.day === day) return;
    if (dirty.current && !window.confirm("Discard unsaved attendance marks and open another register?")) return;
    updateDirty(false); setActive({ classroom, day });
  }
  return <>
    <div className="pagehead"><div><h1>Attendance</h1><p>Choose a class and date, then open its register.</p></div></div>
    {summary && <StatTiles label="Attendance today" items={[
      { label: "Registers saved today", value: `${summary.registers} / ${summary.classes}`, icon: ClipboardCheck,
        tone: summary.classes && summary.registers >= summary.classes ? "good" : "warn" },
      { label: "Classes", value: summary.classes, icon: BookMarked },
      { label: "Active students", value: summary.students, icon: GraduationCap },
    ]} />}
    <section className="records-query-panel records-attendance-controls" aria-label="Choose attendance register">
      <RecordPicker label="Class" value={classroom} onChange={value => { setClassroom(value); if (value && !dirty.current) open(value); }} campus={campus} required />
      <label className="field">Register date<input type="date" value={day} max={today()} onChange={event => setDay(event.target.value)} /></label>
      <button type="button" className="primary" disabled={!classroom || !day || day > today()} onClick={() => open()}>Open register</button>
    </section>
    {active ? <AttendanceRegister key={active.classroom.id + active.day} classId={active.classroom.id} className={active.classroom.name}
      day={active.day} onDirtyChange={updateDirty} onChanged={onChanged} />
      : <div className="records-start"><span><ClipboardCheck size={30} /></span><h2>Choose a class to take attendance</h2><p>No student records are loaded until you open a register.</p></div>}
  </>;
}

function AttendanceRegister({ classId, className, day, onDirtyChange, onChanged }: {
  classId: string; className: string; day: string; onDirtyChange: (dirty: boolean) => void; onChanged: () => void;
}) {
  const query = useRecordQuery<AttendanceData>("attendance", { classId, date: day });
  return <RecordFeedback {...query} onRetry={query.refresh}>
    {query.data && <RegisterEditor key={query.data.revision} data={query.data} className={className} onDirtyChange={onDirtyChange}
      onReload={query.refresh} onChanged={() => { query.refresh(); onChanged(); }} />}
  </RecordFeedback>;
}

function RegisterEditor({ data, className, onDirtyChange, onReload, onChanged }: {
  data: AttendanceData; className: string; onDirtyChange: (dirty: boolean) => void; onReload: () => void; onChanged: () => void;
}) {
  const [marks, setMarks] = useState(data.marks);
  const [dirty, setDirty] = useState(false);
  const [search, setSearch] = useState("");
  const [saved, setSaved] = useState(false);
  const action = useRecordCommand();
  useEffect(() => { onDirtyChange(dirty); }, [dirty, onDirtyChange]);
  function reload() {
    if (dirty && !window.confirm("Discard unsaved attendance marks and load the latest register?")) return;
    setDirty(false); onDirtyChange(false); onReload();
  }
  async function save() {
    const result = await action.send({ revision: data.revision, action: "attendance.save", input: { classId: data.classId, date: data.date, marks } });
    if (result) { setDirty(false); onDirtyChange(false); setSaved(true); onChanged(); }
  }
  const matching = data.students.filter(student => `${student.name} ${student.roll} ${student.id}`.toLowerCase().includes(search.trim().toLowerCase()));
  const unmarked = data.students.filter(student => !marks[student.id]).length;
  return <section className="records-register">
    <header><div><h2>{className}</h2><p>{dateLabel(data.date)} · {data.students.length} active students</p></div>
      <span className="records-draft" role="status">{dirty ? "Unsaved changes" : data.saved || saved ? "Saved register" : "New register"}</span></header>
    <SearchInput label="Find a student in this register" value={search} onChange={setSearch} placeholder="Name, student ID or roll number" />
    <AttendanceLegend />
    <div className="records-attendance-summary" aria-live="polite">
      {[...attendanceLabels, "Unmarked"].map(status => <span key={status}><strong>{status === "Unmarked" ? unmarked : data.students.filter(student => marks[student.id] === status).length}</strong> {status}</span>)}
    </div>
    <p className="scope-note">Search hides rows only. Every student’s marks are kept when you search or clear the search.</p>
    <button type="button" className="secondary" disabled={action.busy || !data.students.length} onClick={() => {
      setMarks(Object.fromEntries(data.students.map(student => [student.id, "Present" as Mark]))); setDirty(true);
    }}>Mark all students present</button>
    {action.error && <div className="records-error" role="alert"><p>{action.error}</p>
      {action.conflict && <button type="button" className="secondary" onClick={reload}>Reload latest register</button>}</div>}
    {!data.students.length && <p>No active students in this class.</p>}
    {!!data.students.length && !matching.length && <p>No matching students. Clear the search to see the full register.</p>}
    {matching.map(student => <div className="attendance-student" key={student.id}><span><strong>{student.name}</strong><small>Roll {student.roll}</small></span>
      <div className="attendance-choices" role="group" aria-label={`Attendance for ${student.name}`}>
        {attendanceLabels.map(status => <button type="button" key={status} className={`attendance-choice attendance-${status.toLowerCase()}`}
          aria-label={`${status} for ${student.name}`} aria-pressed={marks[student.id] === status} title={status} disabled={action.busy}
          onClick={() => { setMarks(previous => ({ ...previous, [student.id]: status })); setDirty(true); }}>{status[0]}</button>)}
      </div>
    </div>)}
    <div className="records-save-bar"><span role="status">{unmarked ? `${unmarked} students still need a mark` : "All students marked"}</span>
      <button type="button" className="secondary" disabled={action.busy} onClick={reload}>Reload register</button>
      <button type="button" className="primary" disabled={action.busy || !dirty || !!unmarked || !data.students.length} onClick={() => void save()}>{action.busy ? "Saving…" : "Save register"}</button>
    </div>
  </section>;
}
