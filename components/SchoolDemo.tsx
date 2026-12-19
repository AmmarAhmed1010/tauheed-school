"use client";
import { useEffect, useState } from "react";
import { ManagementWorkspace } from "./ManagementWorkspace";
import { PortalWorkspace } from "./PortalWorkspace";
import { LoginScreen, SESSION_KEY, validRole, type LoginRole } from "./LoginScreen";
import { clearHosted, isHosted, loadHosted, setHosted } from "@/lib/hosted-client";

type Account = { role: LoginRole; person_id: string | null };

export function SchoolDemo() {
  const [role, setRole] = useState<LoginRole | null>(null);
  const [account, setAccount] = useState<Account | null>(null);
  const [loginRole, setLoginRole] = useState<LoginRole>("Management");
  const [ready, setReady] = useState(false);
  const [hosted, setHostedUi] = useState(false);
  const [problem, setProblem] = useState("");
  const [sync, setSync] = useState({ message: "", busy: false });

  async function activate(a: Account) {
    if (!validRole(a.role)) throw Error("This account has no school role.");
    await loadHosted();
    setAccount(a);
    setRole(a.role);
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
        if (!res.ok) throw Error(body.error || "Could not check your session.");
        if (!active) return;
        if (body.configured) {
          setHosted(true);
          setHostedUi(true);
          if (body.account) await activate(body.account);
        } else if (body.demoAllowed) {
          setHosted(false);
          const saved = sessionStorage.getItem(SESSION_KEY);
          if (validRole(saved)) {
            setRole(saved);
            const prefix = window.location.hash.slice(1).split("/")[0];
            if (prefix !== saved.toLowerCase() && !["management-main", "portal-main"].includes(prefix))
              window.location.hash = `${saved.toLowerCase()}/dashboard`;
          } else if (window.location.hash !== "#login") window.location.hash = "login";
        } else throw Error("Supabase is not configured. Set the server environment variables.");
      } catch (e) {
        if (active) setProblem(e instanceof Error ? e.message : "School service unavailable.");
      } finally { if (active) setReady(true); }
    }
    const onSync = (e: Event) => setSync((e as CustomEvent<{ message: string; busy: boolean }>).detail);
    window.addEventListener("school-sync", onSync);
    void boot();
    return () => { active = false; window.removeEventListener("school-sync", onSync); };
  }, []);

  async function logout(next: LoginRole = role || "Management") {
    if (isHosted()) {
      const res = await fetch("/api/school/session", { method: "DELETE" });
      if (!res.ok) { setProblem("Could not sign out. Please try again."); return; }
      clearHosted();
    } else {
      try { sessionStorage.removeItem(SESSION_KEY); } catch {}
    }
    setProblem(""); setSync({ message: "", busy: false });
    setAccount(null); setLoginRole(next); setRole(null);
    window.location.hash = "login";
  }
  async function login(next: LoginRole, password: string, email: string) {
    if (hosted) {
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
    if (password !== "demo1234") return "Incorrect password. Please try again.";
    try { sessionStorage.setItem(SESSION_KEY, next); }
    catch { return "Browser storage is unavailable."; }
    setRole(next);
    window.location.hash = `${next.toLowerCase()}/dashboard`;
    return null;
  }
  if (!ready) return <p className="portal-loading" role="status">Loading school workspace…</p>;
  if (problem) return <main className="portal-loading" role="alert">{problem} <button onClick={() => window.location.reload()}>Retry</button></main>;
  if (!role) return <LoginScreen key={loginRole} initialRole={loginRole} onLogin={login} hosted={hosted} />;
  return <>
    {role === "Management" || role === "Principal" || role === "IT"
      ? <ManagementWorkspace key={role} role={role} onRoleChange={logout} onLogout={() => void logout()} />
      : <PortalWorkspace key={role} role={role} lockedPersonId={account?.person_id || undefined}
          onRoleChange={logout} onLogout={() => void logout()} />}
    {sync.message && <div className="school-sync-status" role="status">
      {sync.message} {!sync.busy && <button onClick={() => setSync({ message: "", busy: false })}>Dismiss</button>}
    </div>}
    {sync.busy && <div className="school-sync-blocker" aria-label="Saving changes" />}
  </>;
}
