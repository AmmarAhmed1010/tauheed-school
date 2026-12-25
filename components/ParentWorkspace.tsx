"use client";
import { useEffect, useState, type FormEvent } from "react";
import { Bell, BookOpen, CalendarDays, ClipboardCheck, FileText, GraduationCap, Grid2X2, LogOut, Settings, Wallet, Award, Clock3 } from "lucide-react";
import { useRecordQuery } from "@/lib/records-client";
import type { DashboardNotice, DashboardNotifications as NoticeFeed, ReportPublications } from "@/lib/school-records-types";
import { PublishedReportView } from "./StudentReports";
import { ParentTermResults } from "./TermResults";
import { termLabel } from "@/lib/student-report";
import { RecordFeedback } from "./RecordControls";
import { hostedSnapshot, saveHosted } from "@/lib/hosted-client";
import * as M from "@/lib/management";
import { ensureAcademic, type SchoolData } from "@/lib/academic";
import { WorkspaceCards, WorkspaceNavigation } from "./WorkspaceNavigation";
import { DashboardNotifications } from "./DashboardNotifications";
import { SectionBack } from "./PageView";
import { TimetableGrid } from "./TimetableGrid";

// The spec puts the library out of scope for parents.
const tabs = ["Overview", "Attendance", "Homework", "Timetable", "Report", "Results", "Fees", "Leave", "Notices"] as const;
type Tab = typeof tabs[number];
const tabIcons = { Overview: Grid2X2, Attendance: ClipboardCheck, Homework: BookOpen, Timetable: Clock3,
  Report: FileText, Results: Award, Fees: Wallet, Leave: CalendarDays, Notices: Bell };
const parentSections = tabs.map(name => ({ name, icon: tabIcons[name] }));

export function ParentWorkspace({ onSettings, onLogout, displayName }: {
  onSettings?: () => void; onLogout: () => void; displayName?: string;
}) {
  const [data, setData] = useState<SchoolData | null>(() => hostedSnapshot());
  const [selected, setSelected] = useState("");
  const [tab, setTab] = useState<Tab>("Overview");
  const [error, setError] = useState("");
  useEffect(() => {
    const update = (e: Event) => setData((e as CustomEvent<SchoolData>).detail);
    window.addEventListener("school-snapshot", update);
    return () => window.removeEventListener("school-snapshot", update);
  }, []);
  const children = data?.students || [];
  const child = children.find(s => s.id === selected) || children[0];
  const classroom = data?.classes.find(c => c.id === child?.classId);
  function leave(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!data || !child || !classroom) return;
    const form = e.currentTarget;
    const fields = new FormData(form);
    try {
      const next = M.addRequest(data, { name: "Student leave", person: child.name,
        branchId: classroom.branchId, requesterRole: "Parent", requesterId: child.id,
        from: String(fields.get("from") || ""), to: String(fields.get("to") || ""),
        reason: String(fields.get("reason") || "") });
      saveHosted(ensureAcademic(next), "Leave request submitted.");
      form.reset(); setError("");
    } catch (e) { setError(e instanceof Error ? e.message : "Could not submit request."); }
  }
  const lessons = data?.academic.lessons.filter(l => l.classId === child?.classId)
    .sort((a, b) => a.weekday - b.weekday || a.start.localeCompare(b.start)) || [];
  const fees = data?.fees.filter(f => f.studentId === child?.id) || [];
  const registers = data?.registers.filter(r => r.classId === child?.classId && child && r.marks[child.id])
    .sort((a, b) => b.date.localeCompare(a.date)) || [];
  const homework = data?.academic.homework.filter(h => h.classId === child?.classId) || [];
  const requests = data?.requests.filter(r => (r.requesterRole === "Parent" || r.requesterRole === "Student") && r.requesterId === child?.id) || [];
  function rows(items: { key: string; title: string; detail: string }[]) {
    return items.length ? <div className="parent-records">{items.map(r => <article key={r.key}>
      <strong>{r.title}</strong><p>{r.detail}</p>
    </article>)}</div> : <p className="scope-note">No records available.</p>;
  }
  async function voucher(fee: M.Fee) {
    if (!child) return;
    try {
      const { createFeeVoucher } = await import("@/lib/fee-voucher-pdf");
      const bytes = await createFeeVoucher(fee, child, classroom?.name || "");
      const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: "application/pdf" }));
      const link = document.createElement("a");
      link.href = url; link.download = "fee-voucher-" + fee.month + ".pdf"; link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch { setError("Could not create the voucher PDF."); }
  }
  return <main className="parent-workspace">
    <header className="parent-header"><div><GraduationCap size={26} /><strong>Tauheed School</strong><span>{displayName || "Name not set"} · Parent portal</span></div>
      <div>{onSettings && <button className="secondary" onClick={onSettings}><Settings size={16} /> Settings</button>}
      <button className="secondary" onClick={onLogout}><LogOut size={16} /> Sign out</button></div></header>
    <WorkspaceNavigation sections={parentSections} primary={["Overview", "Attendance", "Homework", "Timetable"]}
      current={tab} onNavigate={name => { setTab(name as Tab); setError(""); }} />
    <div id="page-slot" />
    <div className="parent-body">
      {tab !== "Overview" && <SectionBack label="Back to overview" onBack={() => { setTab("Overview"); setError(""); window.scrollTo({ top: 0 }); }} />}
      {tab === "Overview" ? <>
        <section className="workspace-hero"><div><span>{M.dateLabel(M.today())}</span>
          <h1>{displayName ? `Welcome, ${displayName}` : "Welcome to your dashboard"}</h1>
          <p>Choose a child to view their school information.</p>
          {!displayName && onSettings && <button type="button" onClick={onSettings}>Set your name</button>}
        </div><GraduationCap size={118} strokeWidth={1.1} aria-hidden="true" /></section>
        <DashboardNotifications role="Parent" pending={requests.filter(r => r.status === "Pending").length}
          onNavigate={name => { setTab(name as Tab); setError(""); }} />
      </> : <><h1>Family workspace</h1><p className="scope-note">Choose a child to view their school information.</p></>}
      {!child ? <p className="scope-note">No active children are linked to this account. Contact the school administrator.</p> : <>
        <div className="parent-children" aria-label="Select child">{children.map(s =>
          <button key={s.id} className={s.id === child.id ? "primary" : "secondary"}
            aria-pressed={s.id === child.id} onClick={() => { setSelected(s.id); setError(""); }}>
            {s.name} · {data?.classes.find(c => c.id === s.classId)?.name || "Unassigned"}
          </button>)}</div>
        <section><h2>{tab}</h2>
          {tab === "Overview" && <>
            <div className="parent-overview-profile"><span>Student profile</span><h3>{child.name}</h3><p>{classroom?.name || "Unassigned class"} · Roll {child.roll}</p></div>
            <WorkspaceCards sections={parentSections.filter(section => section.name !== "Overview")}
              title="School information" onNavigate={name => { setTab(name as Tab); setError(""); }} />
            <div className="workspace-overview">
              <article><ClipboardCheck size={23} /><div><strong>{registers.length}</strong><span>Recorded attendance days</span></div></article>
              <article><BookOpen size={23} /><div><strong>{homework.length}</strong><span>Assignments</span></div></article>
              <article><Wallet size={23} /><div><strong>{M.currency(fees.reduce((total, fee) => total + M.balance(fee), 0))}</strong><span>Outstanding fees</span></div></article>
            </div>
          </>}
          {tab === "Attendance" && rows(registers.map(r => ({ key: r.id, title: M.dateLabel(r.date), detail: r.marks[child.id] })))}
          {tab === "Homework" && rows(homework.map(h => {
            const sub = data?.academic.submissions.find(s => s.homeworkId === h.id && s.studentId === child.id);
            return { key: h.id, title: h.title, detail: h.subject + " · Due " + M.dateLabel(h.due) + " · " +
              h.instructions + (sub?.score !== undefined ? " · Marks " + sub.score + "/" + h.maxMarks + " " + sub.feedback : "") };
          }))}
          {tab === "Timetable" && <TimetableGrid caption={`${child.name}'s weekly timetable`} lessons={lessons.map(l => ({ id: l.id, subject: l.subject,
            weekday: l.weekday, start: l.start, end: l.end, room: l.room, teacher: data?.teachers.find(t => t.id === l.teacherId)?.name }))} />}
          {tab === "Report" && <ParentReportTab key={child.id} studentId={child.id} />}
          {tab === "Results" && <ParentTermResults key={child.id} studentId={child.id} />}
          {tab === "Fees" && (fees.length ? <div className="parent-records">{fees.map(f => <article key={f.id}>
            <strong>{f.month}</strong>
            <p>{M.currency(f.amount)} · Paid {M.currency(M.paid(f))} · Balance {M.currency(M.balance(f))}</p>
            <p>{f.dueDate ? "Due " + M.dateLabel(f.dueDate) : "No due date set"} · {M.feeStatus(f)}
              {M.overdue(f, M.today()) ? " · Overdue" : ""}</p>
            {f.payments.map(p => <small key={p.id}>{M.dateLabel(p.date)} · {M.currency(p.amount)}
              {p.amount < 0 ? " · Reversal" : ""} · {p.reference}</small>)}
            <button className="secondary" onClick={() => void voucher(f)}>Download voucher</button>
          </article>)}</div> : <p className="scope-note">No fee vouchers available.</p>)}
          {tab === "Fees" && error && <p role="alert">{error}</p>}
          {tab === "Notices" && <ParentNotices childId={child.id} childName={child.name} />}
          {tab === "Leave" && <>
            <form className="management-form" onSubmit={leave}>
              <label className="field">From<input name="from" type="date" required /></label>
              <label className="field">To<input name="to" type="date" required /></label>
              <label className="field">Reason<textarea name="reason" required /></label>
              <button className="primary">Submit leave request</button>
              {error && <p role="alert">{error}</p>}
            </form>
            {rows(requests.map(r => ({ key: r.id, title: r.status,
              detail: M.dateLabel(r.from) + " – " + M.dateLabel(r.to) + " · " + r.reason + " · " + r.decisionNote })))}
          </>}
        </section>
      </>}
    </div>
  </main>;
}

// Parents read published terms only, never a teacher's live draft.
function ParentReportTab({ studentId }: { studentId: string }) {
  const query = useRecordQuery<ReportPublications>("report-publications", { id: studentId });
  const [term, setTerm] = useState("");
  const [printing, setPrinting] = useState(false);
  const terms = query.data?.items || [];
  const current = term || terms[0]?.term || "";
  useEffect(() => {
    if (!printing) return;
    const done = () => setPrinting(false);
    document.body.classList.add("printing-student-report");
    window.addEventListener("afterprint", done);
    const frame = requestAnimationFrame(() => window.print());
    return () => { cancelAnimationFrame(frame); window.removeEventListener("afterprint", done); document.body.classList.remove("printing-student-report"); };
  }, [printing]);
  return <RecordFeedback {...query} onRetry={query.refresh}>
    {query.data && (!terms.length
      ? <p className="scope-note">No parent-teacher meeting report has been published yet. The school publishes each term after the meeting.</p>
      : <>
        <div className="records-filters no-print">
          <label className="field">Term<select value={current} onChange={event => setTerm(event.target.value)}>
            {terms.map(item => <option key={item.term} value={item.term}>{termLabel(item.term)}</option>)}
          </select></label>
          <button type="button" className="secondary" onClick={() => setPrinting(true)}>Print or save as PDF</button>
        </div>
        <div className={printing ? "student-report-print" : undefined}>
          <PublishedReportView key={current} studentId={studentId} term={current} />
        </div>
      </>)}
  </RecordFeedback>;
}

// Notices arrive already resolved against each notice's audience. One addressed
// to a single child is shown against that child rather than to the whole family.
function ParentNotices({ childId, childName }: { childId: string; childName: string }) {
  const query = useRecordQuery<NoticeFeed>("notices", {});
  const items = query.data?.items || [];
  const forChild = items.filter(n => (n.studentIds || []).includes(childId));
  const family = items.filter(n => !(n.studentIds || []).length);
  function list(notices: DashboardNotice[]) {
    return <div className="parent-records">{notices.map(n => <article key={n.id}>
      <strong>{n.title}</strong><p>{n.content}</p>
      <p className="scope-note">{M.dateLabel(n.date)}</p>
    </article>)}</div>;
  }
  return <RecordFeedback {...query} onRetry={query.refresh}>
    {query.data && (!items.length ? <p className="scope-note">No notices have been published for your family.</p> : <>
      {!!forChild.length && <><h3>About {childName}</h3>{list(forChild)}</>}
      {!!family.length && <><h3>For all families</h3>{list(family)}</>}
      {!forChild.length && !family.length &&
        <p className="scope-note">Notices for your other children appear on their records.</p>}
    </>)}
  </RecordFeedback>;
}
