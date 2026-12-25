"use client";
import { lazy, Suspense, useEffect, useState } from "react";
import { GraduationCap } from "lucide-react";
import { LoginScreen, validRole, type LoginRole } from "./LoginScreen";
import { clearHosted, loadHosted, refreshHosted } from "@/lib/hosted-client";
import { landingSection } from "./OnDemandWorkspace";
import { LoginNoticeHost } from "./LoginNotice";

type Account = { role: LoginRole; person_id: string | null; student_ids?: string[]; name?: string };
const loadWorkspace = () => import("./OnDemandWorkspace").then(module => ({ default: module.OnDemandWorkspace }));
const loadParent = () => import("./ParentWorkspace").then(module => ({ default: module.ParentWorkspace }));
const OnDemandWorkspace = lazy(loadWorkspace);
const ParentWorkspace = lazy(loadParent);
const AccountSettings = lazy(() => import("./AccountSettings").then(module => ({ default: module.AccountSettings })));
let sessionRequest: Promise<{ account: Account | null }> | null = null;
function getSession() {
  if (!sessionRequest) {
    const pending = (async () => {
      const res = await fetch("/api/school/session", { cache: "no-store" });
      const body = await res.json();
      if (!res.ok || !body.configured) throw Error(body.error || "Supabase is unavailable.");
      return body as { account: Account | null };
    })();
    sessionRequest = pending;
    const clear = () => { if (sessionRequest === pending) sessionRequest = null; };
    void pending.then(clear, clear);
  }
  return sessionRequest;
}
function WorkspaceLoading() {
  return <main className="workspace-loading" role="status" aria-live="polite">
    <span className="workspace-loading-mark" aria-hidden="true"><GraduationCap size={27} /></span>
    <span>Opening Tauheed School…</span>
  </main>;
}
export function SchoolApp() {
  const [account, setAccount] = useState<Account | null>(null);
  const [ready, setReady] = useState(false);
  const [problem, setProblem] = useState("");
  const [settings, setSettings] = useState(false);
  const [sync, setSync] = useState({ message: "", busy: false });

  async function activate(a: Account) {
    if (!validRole(a.role)) throw Error("This account has no school role.");
    if (a.role === "Parent") await Promise.all([loadParent(), loadHosted()]);
    else { clearHosted(); await loadWorkspace(); }
    setAccount(a);
    const prefix = window.location.hash.slice(1).split("/")[0];
    // IT has no dashboard, so each role lands on its own first section.
    if (prefix !== a.role.toLowerCase())
      window.location.hash = `${a.role.toLowerCase()}/${landingSection(a.role === "Parent" ? "Management" : a.role)
        .toLowerCase().replaceAll(" ", "-")}`;
  }
  useEffect(() => {
    let active = true;
    async function boot() {
      try {
        const body = await getSession();
        if (!active) return;
        if (body.account) await activate(body.account);
        else if (window.location.hash !== "#login") window.location.hash = "login";
      } catch (e) {
        if (active) setProblem(e instanceof Error ? e.message : "School service unavailable.");
      } finally { if (active) setReady(true); }
    }
    const onSync = (e: Event) => setSync((e as CustomEvent<{ message: string; busy: boolean }>).detail);
    window.addEventListener("school-sync", onSync);
    void boot();
    return () => { active = false; window.removeEventListener("school-sync", onSync); };
  }, []);
  useEffect(() => {
    if (!account) return;
    const refresh = () => { if (document.visibilityState === "visible") void refreshHosted(); };
    const expired = () => {
      clearHosted(); setAccount(null); setSync({ message: "", busy: false });
      window.location.hash = "login";
    };
    if (account.role === "Parent") window.addEventListener("focus", refresh);
    window.addEventListener("school-session-expired", expired);
    return () => {
      window.removeEventListener("focus", refresh);
      window.removeEventListener("school-session-expired", expired);
    };
  }, [account]);

  async function logout() {
    try {
      const res = await fetch("/api/school/session", { method: "DELETE" });
      if (!res.ok) throw Error();
      clearHosted();
      setProblem(""); setSync({ message: "", busy: false }); setAccount(null);
      window.location.hash = "login";
    } catch { setProblem("Could not sign out. Please try again."); }
  }
  async function login(email: string, password: string) {
    const res = await fetch("/api/school/session", { method: "POST",
      headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password }) });
    const body = await res.json();
    if (!res.ok) return body.error || "Sign-in failed.";
    const info = await getSession();
    if (!info.account) {
      await fetch("/api/school/session", { method: "DELETE" });
      return "This account has not been assigned a school role.";
    }
    try { await activate(info.account); }
    catch (e) { return e instanceof Error ? e.message : "Could not load school records."; }
    return null;
  }
  if (!ready) return <WorkspaceLoading />;
  if (problem) return <main className="portal-loading" role="alert">{problem} <button onClick={() => window.location.reload()}>Retry</button></main>;
  if (!account) return <LoginScreen onLogin={login} />;
  const role = account.role;
  function openSettings() { setSettings(true); }
  return <>
    <Suspense fallback={<WorkspaceLoading />}>
    {role === "Parent" ? <ParentWorkspace displayName={account.name} onSettings={() => void openSettings()} onLogout={() => void logout()} />
      : <OnDemandWorkspace key={role} role={role} personId={account.person_id} displayName={account.name}
        onSettings={() => void openSettings()} onLogout={() => void logout()} />}
    </Suspense>
    {settings && <Suspense fallback={<div className="school-sync-status" role="status">Opening settings…</div>}>
      <AccountSettings manage={role === "Management"} displayName={account.name}
        onNameChange={name => setAccount(previous => previous ? { ...previous, name } : previous)}
        onAccounts={() => { setSettings(false); window.location.hash = "management/accounts"; }}
        onClose={() => setSettings(false)} />
    </Suspense>}
    {sync.message && <div className="school-sync-status" role="status">
      {sync.message} {!sync.busy && <button onClick={() => setSync({ message: "", busy: false })}>Dismiss</button>}
    </div>}
    {sync.busy && <div className="school-sync-blocker" aria-label="Saving changes" />}
    {role === "Management" && <LoginNoticeHost />}
  </>;
}
