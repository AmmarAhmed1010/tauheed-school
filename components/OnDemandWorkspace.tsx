"use client";
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { Bell, BookMarked, BookOpen, CalendarDays, ClipboardCheck, FileText, GraduationCap,
  Home, KeyRound, Library, LogOut, NotebookPen, RefreshCw, Settings, ShieldCheck, Users, Wallet } from "lucide-react";
import { useRecordQuery } from "@/lib/records-client";
import { loadHosted } from "@/lib/hosted-client";
import { dateLabel, today } from "@/lib/management";
import type { Bootstrap, RecordRole } from "@/lib/school-records-types";
import { sectionLabel, WorkspaceCards, WorkspaceNavigation } from "./WorkspaceNavigation";
import { RecordDirectory, emptyDirectory, type DirectoryKind, type DirectoryState } from "./RecordDirectory";
import { RecordFeedback } from "./RecordControls";
import { SignedInName } from "./SignedInName";
import { DashboardNotifications } from "./DashboardNotifications";
import { AttendanceWorkspace } from "./AttendanceWorkspace";
import { StudentReportsWorkspace } from "./StudentReports";
import { StudentRemarksWorkspace } from "./StudentRemarksWorkspace";
import { NoticeBoardWorkspace } from "./NoticeBoard";
import { ScanWorkspace } from "./ScanWorkspace";
import { AccountsWorkspace } from "./AccountsWorkspace";
import { SectionBack } from "./PageView";

const loadLegacyManagement = () => import("./ManagementWorkspace").then(module => ({ default: module.ManagementWorkspace }));
const loadLegacyTeacher = () => import("./PortalWorkspace").then(module => ({ default: module.PortalWorkspace }));
const LegacyManagement = lazy(loadLegacyManagement);
const LegacyTeacher = lazy(loadLegacyTeacher);
const managementSections = [
  { name: "Dashboard", icon: Home }, { name: "Fee collection", icon: Wallet }, { name: "Calendar", icon: CalendarDays },
  { name: "Teachers", icon: Users }, { name: "Students", icon: GraduationCap }, { name: "Classes", icon: BookMarked },
  { name: "Attendance", icon: ClipboardCheck }, { name: "Approval center", icon: ShieldCheck }, { name: "Notice board", icon: Bell },
  { name: "Student reports", icon: FileText }, { name: "Accounts", icon: KeyRound },
  { name: "Scan records", icon: BookOpen },
  { name: "Library", icon: Library }, { name: "Expenses", icon: Wallet },
];
// The spec's teacher tabs, plus Student reports. No exam or result workflow.
const teacherSections = [
  { name: "Dashboard", icon: Home }, { name: "My classes", icon: BookMarked }, { name: "My students", icon: GraduationCap },
  { name: "Attendance", icon: ClipboardCheck }, { name: "Homework", icon: BookOpen },
  { name: "Student reports", icon: FileText },
  { name: "Scan records", icon: BookOpen },
  { name: "Leave requests", icon: CalendarDays }, { name: "Calendar", icon: CalendarDays },
  { name: "Notice board", icon: Bell }, { name: "My profile", icon: Users },
  { name: "Reports", icon: Users }, { name: "Books", icon: Library }, { name: "Request management", icon: ShieldCheck },
];
// IT has no dashboard, so its landing page is the first of its tabs rather than
// role/dashboard. Student remarks is where IT enters teachers' remarks class by
// class on a tablet.
export const itSectionNames = ["Teachers", "Students", "Attendance", "Student remarks", "Approval center"];
const itSections = itSectionNames.map(name => managementSections.find(section => section.name === name) || { name, icon: NotebookPen });
export const landingSection = (role: RecordRole) => role === "IT" ? itSectionNames[0] : "Dashboard";
const slug = (value: string) => value.toLowerCase().replaceAll(" ", "-");
// Pages served by the records API. Everything else falls through to the legacy
// whole-workspace screens.
const primaryPages = new Set(["Dashboard", "Fee collection", "Students", "Classes", "My students", "My classes", "Attendance", "Student reports", "Student remarks", "Scan records", "Notice board", "Accounts"]);
const roleName = (role: RecordRole) => role === "Management" ? "School Admin" : role;

export function OnDemandWorkspace({ role, personId, onSettings, onLogout, displayName }: {
  role: RecordRole; personId: string | null; onSettings: () => void; onLogout: () => void; displayName?: string;
}) {
  const sections = role === "Teacher" ? teacherSections : role === "IT" ? itSections : managementSections;
  const sectionsKey = sections.map(section => section.name).join("|");
  const [page, setPage] = useState(() => {
    if (typeof window === "undefined") return landingSection(role);
    const [prefix, path] = window.location.hash.slice(1).split("?")[0].split("/");
    return (prefix === role.toLowerCase() && sections.find(section => slug(section.name) === path)?.name)
      || landingSection(role);
  });
  const [initialRecordId, setInitialRecordId] = useState(() =>
    typeof window === "undefined" ? "" : new URLSearchParams(window.location.hash.split("?")[1]).get("record") || "");
  const campus = "";
  const [views, setViews] = useState<Record<DirectoryKind, DirectoryState>>({ students: emptyDirectory(), classes: emptyDirectory(), fees: emptyDirectory() });
  const [refreshCount, setRefreshCount] = useState(0);
  const dirty = useRef(false);
  const lastHash = useRef("");
  const leaveMessage = useRef("");
  const setDirty = useCallback((value: boolean) => { dirty.current = value; leaveMessage.current = "Discard unsaved attendance marks and leave this register?"; }, []);
  const setRemarksDirty = useCallback((value: boolean) => { dirty.current = value; leaveMessage.current = "Discard unsaved remarks and leave this page?"; }, []);
  const canLeave = useCallback(() => !dirty.current || window.confirm(leaveMessage.current), []);
  useEffect(() => {
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (connection?.saveData) return;
    const preload = () => { void (role === "Teacher" ? loadLegacyTeacher() : loadLegacyManagement()).catch(() => {}); };
    if (typeof window.requestIdleCallback === "function") {
      const handle = window.requestIdleCallback(preload, { timeout: 5000 });
      return () => window.cancelIdleCallback(handle);
    }
    const handle = window.setTimeout(preload, 2000);
    return () => window.clearTimeout(handle);
  }, [role]);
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
  const primary = primaryPages.has(page);
  const bootstrap = useRecordQuery<Bootstrap>("bootstrap", { campus }, true, true);
  const data = bootstrap.data;
  const signedInName = displayName || (role === "Teacher" ? data?.personName || undefined : undefined);
  const kind: DirectoryKind | null = ["Students", "My students"].includes(page) ? "students" : ["Classes", "My classes"].includes(page) ? "classes" : page === "Fee collection" ? "fees" : null;
  const mainNames = role === "Management" ? ["Fee collection", "Calendar", "Teachers", "Students", "Classes", "Attendance", "Approval center", "Notice board", "Student reports", "Accounts"]
    : role === "IT" ? itSectionNames
      : ["My classes", "My students", "Student reports", "Attendance", "Homework", "Leave requests", "Calendar", "Notice board", "My profile"];
  const main = mainNames.flatMap(name => sections.filter(section => section.name === name));
  return <div className="shell management records-workspace">
    <a className="management-skip" href="#records-main">Skip to content</a>
    <main className="main" id="records-main">
      <header className="topbar"><button className="management-brand" onClick={() => navigate("Dashboard")} aria-label="Go to home">
        <span className="brandmark"><GraduationCap size={23} /></span><span><b>Tauheed School</b><small>{sectionLabel(page)}</small></span>
      </button><div className="top-right">
        <SignedInName name={signedInName} role={roleName(role)} onSettings={() => { if (canLeave()) onSettings(); }} />
        {page === "Dashboard" && <button type="button" className="icon" aria-label="Refresh overview" onClick={() => {
          bootstrap.refresh(); setRefreshCount(n => n + 1);
        }}><RefreshCw size={20} /></button>}
        <button type="button" className="icon" aria-label="Account settings" onClick={() => { if (canLeave()) onSettings(); }}><Settings size={20} /></button>
        <button type="button" className="icon" aria-label="Sign out" onClick={() => { if (canLeave()) { dirty.current = false; onLogout(); } }}><LogOut size={20} /></button>
      </div></header>
      <WorkspaceNavigation sections={sections} primary={role === "Management" ? ["Dashboard", "Fee collection", "Attendance", "Students", "Classes"]
        : role === "IT" ? itSectionNames : ["Dashboard", "My classes", "Attendance", "Homework"]} current={page} onNavigate={navigate} />
      <div id="page-slot" />
      {page !== "Dashboard" && role !== "IT" && <div className="section-back-row"><SectionBack onBack={() => navigate("Dashboard")} /></div>}
      {!primary ? <RecordFeedback loading={!bootstrap.data && bootstrap.loading} error={!bootstrap.data ? bootstrap.error : ""} onRetry={bootstrap.refresh}>
        {bootstrap.data && <LegacySection role={role} personId={personId} displayName={displayName} revision={bootstrap.data.revision}
          onSettings={onSettings} onLogout={onLogout} />}
      </RecordFeedback> : <div className="content">
        {data && bootstrap.error && <p className="records-error" role="alert">Could not refresh the overview. Your open section has been kept.</p>}
        <RecordFeedback loading={bootstrap.loading && !data} error={!data ? bootstrap.error : ""} onRetry={bootstrap.refresh}>
        {data && (page === "Dashboard" ? <>
          <section className="workspace-hero"><div><span>{dateLabel(today())}</span>
            <h1>{signedInName ? `Welcome, ${signedInName}` : "Welcome to your dashboard"}</h1>
            <p>{role === "Teacher" ? `${data.summary.classes} assigned classes in your teaching overview.` : "Your school overview for today."}</p>
            {!signedInName && <button type="button" onClick={() => { if (canLeave()) onSettings(); }}>Set your name</button>}
          </div><GraduationCap size={118} strokeWidth={1.1} aria-hidden="true" /></section>
          <DashboardNotifications key={`${data.revision}:${refreshCount}`} role={role} pending={data.summary.pending} onNavigate={navigate} />
          <WorkspaceCards sections={main} onNavigate={navigate} />
          <section className="workspace-overview" aria-label="School summary">
            <article><GraduationCap size={24} /><div><strong>{data.summary.students}</strong><span>Active students</span></div></article>
            <article><BookMarked size={24} /><div><strong>{data.summary.classes}</strong><span>Classes</span></div></article>
            <article><ClipboardCheck size={24} /><div><strong>{data.summary.registers} / {data.summary.classes}</strong><span>Registers saved today</span></div></article>
          </section>
        </> : page === "Scan records" ? <ScanWorkspace role={role} onChanged={bootstrap.refresh} /> : page === "Student reports" ? <StudentReportsWorkspace role={role} />
          : page === "Student remarks" ? <StudentRemarksWorkspace onDirtyChange={setRemarksDirty} />
          : page === "Notice board" ? <NoticeBoardWorkspace role={role} /> : page === "Accounts" ? <AccountsWorkspace /> : kind ? <RecordDirectory key={kind} kind={kind} role={role} bootstrap={data} campus={campus} state={views[kind]}
          onState={next => setViews(previous => ({ ...previous, [kind]: next }))} onChanged={bootstrap.refresh}
          initialRecordId={initialRecordId} />
          : <AttendanceWorkspace key={campus} campus={campus} onDirtyChange={setDirty} onChanged={bootstrap.refresh} summary={data.summary} />)}
      </RecordFeedback><footer className="footer"><span>Tauheed School</span><span>{roleName(role)} workspace</span></footer></div>}
    </main>
  </div>;
}

function LegacySection({ role, personId, onSettings, onLogout, displayName, revision }: {
  role: RecordRole; personId: string | null; onSettings: () => void; onLogout: () => void; displayName?: string; revision: number;
}) {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    void Promise.all([loadHosted(controller.signal, revision), role === "Teacher" ? loadLegacyTeacher() : loadLegacyManagement()])
      .then(() => { if (!controller.signal.aborted) { setReady(true); setError(""); } })
      .catch(error => { if (!controller.signal.aborted) setError(error instanceof Error ? error.message : "Could not open this section."); });
    return () => { controller.abort(); };
  }, [retry, revision, role]);
  return <RecordFeedback loading={!ready && !error} error={error} onRetry={() => setRetry(n => n + 1)}>
    {ready && <Suspense fallback={<p role="status">Opening section…</p>}>
      {role === "Teacher" ? <LegacyTeacher embedded role="Teacher" displayName={displayName} onSettings={onSettings} lockedPersonId={personId || undefined} onRoleChange={onLogout} onLogout={onLogout} />
        : <LegacyManagement embedded role={role} displayName={displayName} onSettings={onSettings} onRoleChange={onLogout} onLogout={onLogout} />}
    </Suspense>}
  </RecordFeedback>;
}
