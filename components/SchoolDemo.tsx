"use client";
import { useEffect, useState } from "react";
import { ManagementWorkspace } from "./ManagementWorkspace";
import { PortalWorkspace } from "./PortalWorkspace";
import { LoginScreen, validRole, type LoginRole } from "./LoginScreen";
import { clearHosted, loadHosted, refreshHosted } from "@/lib/hosted-client";
import { AccountSettings } from "./AccountSettings";
import { ParentWorkspace } from "./ParentWorkspace";

type Account = { role: LoginRole; person_id: string | null; student_ids?: string[]; state_id?: "role-demo" };
export function SchoolDemo() {
  const [account, setAccount] = useState<Account | null>(null);
  const [ready, setReady] = useState(false);
  const [problem, setProblem] = useState("");
  const [settings, setSettings] = useState(false);
  const [sync, setSync] = useState({ message: "", busy: false });

  async function activate(a: Account) {
    if (!validRole(a.role)) throw Error("This account has no school role.");
    await loadHosted();
    setAccount(a);
    const prefix = window.location.hash.slice(1).split("/")[0];
    if (prefix !== a.role.toLowerCase())
      window.location.hash = `${a.role.toLowerCase()}/dashboard`;
  }
  useEffect(() => {
    let active = true;
    async function boot() {
      try {
        const res = await fetch("/api/school/session", { cache: "no-store" });
        const body = await res.json();
        if (!res.ok || !body.configured) throw Error(body.error || "Supabase is unavailable.");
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
    const timer = window.setInterval(refresh, 30000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("school-session-expired", expired);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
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
    const session = await fetch("/api/school/session", { cache: "no-store" });
    const info = await session.json();
    if (!session.ok || !info.account) {
      await fetch("/api/school/session", { method: "DELETE" });
      return "This account has not been assigned a school role.";
    }
    try { await activate(info.account); }
    catch (e) { return e instanceof Error ? e.message : "Could not load school records."; }
    return null;
  }
  if (!ready) return <p className="portal-loading" role="status">Loading school workspace…</p>;
  if (problem) return <main className="portal-loading" role="alert">{problem} <button onClick={() => window.location.reload()}>Retry</button></main>;
  if (!account) return <LoginScreen onLogin={login} />;
  const role = account.role;
  return <>
    {role === "Management" || role === "IT"
      ? <ManagementWorkspace key={role} role={role} demo={!!account.state_id} onSettings={() => setSettings(true)} onRoleChange={() => void logout()} onLogout={() => void logout()} />
      : role === "Parent" ? <ParentWorkspace onSettings={account.state_id ? undefined : () => setSettings(true)} onLogout={() => void logout()} />
      : <PortalWorkspace key={role} role={role} demo={!!account.state_id} onSettings={() => setSettings(true)} lockedPersonId={account.person_id || undefined}
          onRoleChange={() => void logout()} onLogout={() => void logout()} />}
    {settings && !account.state_id && <AccountSettings manage={role === "Management"} onClose={() => setSettings(false)} />}
    {sync.message && <div className="school-sync-status" role="status">
      {sync.message} {!sync.busy && <button onClick={() => setSync({ message: "", busy: false })}>Dismiss</button>}
    </div>}
    {sync.busy && <div className="school-sync-blocker" aria-label="Saving changes" />}
  </>;
}
