"use client";
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { Bell, BookMarked, BookOpen, Building2, CalendarDays, ClipboardCheck, FileText, GraduationCap,
  Home, Library, LogOut, RefreshCw, Settings, ShieldCheck, Users, Wallet } from "lucide-react";
import { useRecordQuery } from "@/lib/records-client";
import { clearHosted, loadHosted } from "@/lib/hosted-client";
import { dateLabel, today } from "@/lib/management";
import type { Bootstrap, RecordRole } from "@/lib/school-records-types";
import { sectionLabel, WorkspaceCards, WorkspaceNavigation } from "./WorkspaceNavigation";
import { RecordDirectory, emptyDirectory, type DirectoryKind, type DirectoryState } from "./RecordDirectory";
import { RecordFeedback } from "./RecordControls";
import { AttendanceWorkspace } from "./AttendanceWorkspace";

const LegacyManagement = lazy(() => import("./ManagementWorkspace").then(module => ({ default: module.ManagementWorkspace })));
const LegacyTeacher = lazy(() => import("./PortalWorkspace").then(module => ({ default: module.PortalWorkspace })));
const managementSections = [
  { name: "Dashboard", icon: Home }, { name: "Fee collection", icon: Wallet }, { name: "Calendar", icon: CalendarDays },
  { name: "Teachers", icon: Users }, { name: "Students", icon: GraduationCap }, { name: "Classes", icon: BookMarked },
  { name: "Attendance", icon: ClipboardCheck }, { name: "Approval center", icon: ShieldCheck }, { name: "Notice board", icon: Bell },
  { name: "Branches", icon: Building2 }, { name: "Result cards", icon: BookMarked }, { name: "Exams", icon: FileText },
  { name: "Library", icon: Library }, { name: "Expenses", icon: Wallet },
];
const teacherSections = [
  { name: "Dashboard", icon: Home }, { name: "My classes", icon: BookMarked }, { name: "My students", icon: GraduationCap },
  { name: "Attendance", icon: ClipboardCheck }, { name: "Homework", icon: BookOpen }, { name: "Exam management", icon: FileText },
  { name: "Result cards", icon: BookMarked }, { name: "Leave requests", icon: CalendarDays }, { name: "Calendar", icon: CalendarDays },
  { name: "Notice board", icon: Bell }, { name: "My profile", icon: Users },
  { name: "Reports", icon: Users }, { name: "Books", icon: Library }, { name: "Request management", icon: ShieldCheck },
];
const slug = (value: string) => value.toLowerCase().replaceAll(" ", "-");
const primaryPages = new Set(["Dashboard", "Fee collection", "Students", "Classes", "My students", "My classes", "Attendance"]);
const roleName = (role: RecordRole) => role === "Management" ? "School Admin" : role;

export function OnDemandWorkspace({ role, personId, demo, onSettings, onLogout }: {
  role: RecordRole; personId: string | null; demo: boolean; onSettings: () => void; onLogout: () => void;
}) {
  const sections = role === "Teacher" ? teacherSections : role === "IT"
    ? managementSections.filter(section => ["Dashboard", "Teachers", "Students", "Attendance", "Approval center"].includes(section.name)) : managementSections;
  const sectionsKey = sections.map(section => section.name).join("|");
  const [page, setPage] = useState("Dashboard");
  const [initialRecordId, setInitialRecordId] = useState("");
  const [campus, setCampus] = useState("");
  const [views, setViews] = useState<Record<DirectoryKind, DirectoryState>>({ students: emptyDirectory(), classes: emptyDirectory(), fees: emptyDirectory() });
  const dirty = useRef(false);
  const lastHash = useRef("");
  const setDirty = useCallback((value: boolean) => { dirty.current = value; }, []);
  const canLeave = useCallback(() => !dirty.current || window.confirm("Discard unsaved attendance marks and leave this register?"), []);
  useEffect(() => {
    function hash() {
      const next = window.location.hash;
      if (next === "#records-main") return;
      if (next !== lastHash.current && !canLeave()) {
        window.history.replaceState(null, "", lastHash.current || `#${role.toLowerCase()}/dashboard`); return;
      }
      dirty.current = false;
      lastHash.current = next;
      const path = next.slice(1).split("?")[0].split("/")[1];
      const params = new URLSearchParams(next.split("?")[1]);
      setInitialRecordId(params.get("record") || "");
      if (params.has("campus")) {
        setCampus(params.get("campus") || "");
        setViews(previous => Object.fromEntries(Object.entries(previous).map(([key, value]) => [key, { ...value, classroom: null, offset: 0 }])) as Record<DirectoryKind, DirectoryState>);
      }
      const names = sectionsKey.split("|");
      setPage(names.find(name => slug(name) === path) || "Dashboard");
      window.scrollTo({ top: 0, behavior: "instant" });
    }
    function beforeUnload(event: BeforeUnloadEvent) { if (dirty.current) { event.preventDefault(); event.returnValue = ""; } }
    hash(); window.addEventListener("hashchange", hash); window.addEventListener("beforeunload", beforeUnload);
    return () => { window.removeEventListener("hashchange", hash); window.removeEventListener("beforeunload", beforeUnload); };
  }, [role, sectionsKey, canLeave]);
  function navigate(name: string, params?: Record<string, string>) {
    if (!sections.some(section => section.name === name) || name === page) return;
    if (!canLeave()) return;
    dirty.current = false; window.location.hash = `${role.toLowerCase()}/${slug(name)}${params ? "?" + new URLSearchParams(params) : ""}`;
  }
  function chooseCampus(value: string) {
    if (!canLeave()) return;
    dirty.current = false; setCampus(value);
    setViews(previous => Object.fromEntries(Object.entries(previous).map(([key, value]) => [key, { ...value, classroom: null, offset: 0 }])) as Record<DirectoryKind, DirectoryState>);
  }
  const primary = primaryPages.has(page);
  const bootstrap = useRecordQuery<Bootstrap>("bootstrap", { campus }, primary, true);
  if (!primary) return <LegacySection role={role} personId={personId} demo={demo} onSettings={onSettings} onLogout={onLogout} />;
  const data = bootstrap.data;
  const kind: DirectoryKind | null = ["Students", "My students"].includes(page) ? "students" : ["Classes", "My classes"].includes(page) ? "classes" : page === "Fee collection" ? "fees" : null;
  const mainNames = role === "Management" ? ["Fee collection", "Calendar", "Teachers", "Students", "Classes", "Attendance", "Approval center", "Notice board"]
    : role === "IT" ? ["Teachers", "Students", "Attendance", "Approval center"]
      : ["My classes", "My students", "Attendance", "Homework", "Exam management", "Result cards", "Leave requests", "Calendar", "Notice board", "My profile"];
  const main = mainNames.flatMap(name => sections.filter(section => section.name === name));
  return <div className="shell management records-workspace">
    <a className="management-skip" href="#records-main">Skip to content</a>
    <main className="main" id="records-main">
      <header className="topbar"><button className="management-brand" onClick={() => navigate("Dashboard")} aria-label="Go to home">
        <span className="brandmark"><GraduationCap size={23} /></span><span><b>Tauheed School</b><small>{sectionLabel(page)}</small></span>
      </button><div className="top-right">
        <label className="management-campus"><span>Campus</span><select aria-label="Campus" value={campus} onChange={event => chooseCampus(event.target.value)}>
          <option value="">All campuses</option>{data?.branches.map(branch => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
        </select></label>
        <span className="workspace-role">{roleName(role)}</span>
        {page === "Dashboard" && <button type="button" className="icon" aria-label="Refresh overview" onClick={bootstrap.refresh}><RefreshCw size={20} /></button>}
        {!demo && <button type="button" className="icon" aria-label="Account settings" onClick={() => { if (canLeave()) onSettings(); }}><Settings size={20} /></button>}
        <button type="button" className="icon" aria-label="Sign out" onClick={() => { if (canLeave()) { dirty.current = false; onLogout(); } }}><LogOut size={20} /></button>
      </div></header>
      <WorkspaceNavigation sections={sections} primary={role === "Management" ? ["Dashboard", "Fee collection", "Attendance", "Students", "Classes"]
        : role === "IT" ? ["Dashboard", "Students", "Attendance", "Teachers"] : ["Dashboard", "My classes", "Attendance", "Homework"]} current={page} onNavigate={navigate} />
      <div className="content">
        {data && bootstrap.error && <p className="records-error" role="alert">Could not refresh the overview. Your open section has been kept.</p>}
        <RecordFeedback loading={bootstrap.loading && !data} error={!data ? bootstrap.error : ""} onRetry={bootstrap.refresh}>
        {data && (page === "Dashboard" ? <>
          <h1 className="sr-only">Home</h1>
          {role === "Management" && !data.branches.length && <section className="workspace-setup"><span className="workspace-card-icon"><Building2 size={30} /></span>
            <div><h2>Add your first campus</h2><p>Start with a campus, then add teachers, classes and students.</p></div>
            <button className="primary" onClick={() => navigate("Branches")}>Add campus</button></section>}
          <section className="workspace-hero"><div><span>{dateLabel(today())}</span><h2>{role === "Teacher" ? "Your teaching day" : "Today at school"}</h2>
            <p>{role === "Teacher" ? `${data.summary.classes} assigned classes. Choose a section to get started.` : `${data.summary.pending} requests are waiting for review.`}</p></div><GraduationCap size={118} strokeWidth={1.1} aria-hidden="true" /></section>
          <WorkspaceCards sections={main} onNavigate={navigate} />
          <section className="workspace-overview" aria-label="School summary">
            <article><GraduationCap size={24} /><div><strong>{data.summary.students}</strong><span>Active students</span></div></article>
            <article><BookMarked size={24} /><div><strong>{data.summary.classes}</strong><span>Classes</span></div></article>
            <article><ClipboardCheck size={24} /><div><strong>{data.summary.registers} / {data.summary.classes}</strong><span>Registers saved today</span></div></article>
          </section>
        </> : kind ? <RecordDirectory key={kind} kind={kind} role={role} bootstrap={data} campus={campus} state={views[kind]}
          onState={next => setViews(previous => ({ ...previous, [kind]: next }))} onChanged={bootstrap.refresh}
          onResults={student => navigate("Result cards", { student })} initialRecordId={initialRecordId} />
          : <AttendanceWorkspace key={campus} campus={campus} onDirtyChange={setDirty} onChanged={bootstrap.refresh} />)}
      </RecordFeedback><footer className="footer"><span>Tauheed School</span><span>{roleName(role)} workspace</span></footer></div>
    </main>
  </div>;
}

function LegacySection({ role, personId, demo, onSettings, onLogout }: {
  role: RecordRole; personId: string | null; demo: boolean; onSettings: () => void; onLogout: () => void;
}) {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    void loadHosted(controller.signal).then(() => { if (!controller.signal.aborted) { setReady(true); setError(""); } })
      .catch(error => { if (!controller.signal.aborted) setError(error instanceof Error ? error.message : "Could not open this section."); });
    return () => { controller.abort(); clearHosted(); };
  }, [retry]);
  return <RecordFeedback loading={!ready && !error} error={error} onRetry={() => setRetry(n => n + 1)}>
    {ready && <Suspense fallback={<p role="status">Opening section…</p>}>
      {role === "Teacher" ? <LegacyTeacher role="Teacher" demo={demo} onSettings={onSettings} lockedPersonId={personId || undefined} onRoleChange={onLogout} onLogout={onLogout} />
        : <LegacyManagement role={role} demo={demo} onSettings={onSettings} onRoleChange={onLogout} onLogout={onLogout} />}
    </Suspense>}
  </RecordFeedback>;
}
