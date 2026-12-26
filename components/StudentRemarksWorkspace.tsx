"use client";
import { useCallback, useState } from "react";
import { ArrowLeft, ChevronRight, GraduationCap } from "lucide-react";
import { useClassList } from "@/lib/class-list";
import type { SearchRecord } from "@/lib/school-records-types";
import { RecordFeedback } from "./RecordControls";
import { RecordModal } from "./RecordModal";
import { StudentRemarks } from "./StudentRemarks";
import { ClassRoster, StudentReportView } from "./StudentReports";

// IT collects remarks class by class on a tablet: tap the class you are in, then
// work down its checklist, asking the class teacher and each subject teacher.
// Remarks are saved under the teacher's name. IT cannot print or publish.
export function StudentRemarksWorkspace({ onDirtyChange }: { onDirtyChange: (dirty: boolean) => void }) {
  const classes = useClassList();
  const [classroom, setClassroom] = useState<SearchRecord | null>(null);
  const [view, setView] = useState<"Checklist" | "Student">("Checklist");
  const [student, setStudent] = useState<SearchRecord | null>(null);
  const [dirty, setDirty] = useState(false);
  const changeDirty = useCallback((value: boolean) => { setDirty(value); onDirtyChange(value); }, [onDirtyChange]);
  function leave(next: () => void) {
    if (dirty && !window.confirm("Discard unsaved remarks?")) return;
    changeDirty(false); next();
  }
  if (!classroom) return <>
    <div className="pagehead"><div><h1>Student remarks</h1><p>Tap the class you are in, then enter each teacher’s remarks for the whole class.</p></div></div>
    <RecordFeedback loading={!classes.items && !classes.error} error={classes.error} onRetry={classes.refresh}>
      {classes.items?.length === 0 && <div className="records-start"><h2>No classes yet</h2><p>Classes added by the School Admin appear here.</p></div>}
      <div className="records-result-grid">{classes.items?.map(item => <button type="button" className="records-result-card" key={item.id}
        onClick={() => { setClassroom(item); setView("Checklist"); }}>
        <span className="records-result-icon"><GraduationCap size={25} /></span>
        <strong>{item.name}</strong><span>{item.teacherName ? `Class teacher: ${item.teacherName}` : "No class teacher"}</span>
        <span>{item.studentCount ?? 0} students</span>
        <footer><span>Enter remarks</span><ChevronRight size={19} /></footer>
      </button>)}</div>
    </RecordFeedback>
  </>;
  return <>
    <div className="pagehead"><div><h1>{classroom.name}</h1><p>{classroom.teacherName ? `Class teacher: ${classroom.teacherName}` : "No class teacher assigned"}</p></div>
      <button type="button" className="secondary" onClick={() => leave(() => { setClassroom(null); setStudent(null); })}>
        <ArrowLeft size={17} aria-hidden="true" />All classes</button></div>
    <section className="records-query-panel">
      <div className="choice-tabs view-tabs" role="tablist" aria-label="Remarks view">{(["Checklist", "Student"] as const).map(name =>
        <button type="button" role="tab" key={name} aria-selected={view === name} onClick={() => { if (name !== view) leave(() => setView(name)); }}>
          {name === "Checklist" ? "Remarks checklist" : "One student"}</button>)}</div>
    </section>
    {view === "Checklist" ? <StudentRemarks key={classroom.id} classId={classroom.id} className={classroom.name} checklist onDirtyChange={changeDirty} />
      : <ClassRoster key={classroom.id} classId={classroom.id} onOpen={setStudent} />}
    {student && <RecordModal title={`${student.name}’s report`} backLabel="Back to students" onClose={() => setStudent(null)}>
      <StudentReportView key={student.id} id={student.id} editable canPrint={false} canPublish={false} />
    </RecordModal>}
  </>;
}
