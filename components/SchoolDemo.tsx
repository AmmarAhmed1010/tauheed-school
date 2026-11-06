"use client";
import { useEffect, useState } from "react";
import { ManagementWorkspace } from "./ManagementWorkspace";
import { PortalWorkspace } from "./PortalWorkspace";
import {
  LoginScreen,
  SESSION_KEY,
  validRole,
  type LoginRole,
} from "./LoginScreen";
export function SchoolDemo() {
  const [role, setRole] = useState<LoginRole | null>(null),
    [loginRole, setLoginRole] = useState<LoginRole>("Management"),
    [ready, setReady] = useState(false);
  useEffect(() => {
    const restore = () => {
      const prefix = window.location.hash.slice(1).split("/")[0];
      let saved: string | null = null;
      try {
        saved = sessionStorage.getItem(SESSION_KEY);
      } catch {}
      if (validRole(saved)) {
        setRole(saved);
        const anchor =
          saved === "Management" ? "management-main" : "portal-main";
        if (prefix !== saved.toLowerCase() && prefix !== anchor)
          window.location.hash = `${saved.toLowerCase()}/dashboard`;
      } else {
        setRole(null);
        const requested =
          prefix === "teacher"
            ? "Teacher"
            : prefix === "student"
              ? "Student"
              : prefix === "management"
                ? "Management"
                : null;
        if (requested) setLoginRole(requested);
        if (prefix !== "login") window.location.hash = "login";
      }
      setReady(true);
    };
    restore();
    window.addEventListener("hashchange", restore);
    return () => window.removeEventListener("hashchange", restore);
  }, []);
  const logout = (next: LoginRole = role || "Management") => {
    try {
      sessionStorage.removeItem(SESSION_KEY);
    } catch {}
    setLoginRole(next);
    setRole(null);
    window.location.hash = "login";
  };
  const login = (next: LoginRole, password: string) => {
    if (password !== "demo1234") return "Incorrect password. Please try again.";
    try {
      sessionStorage.setItem(SESSION_KEY, next);
    } catch {
      return "Your browser could not save the session. Allow browser storage and try again.";
    }
    setRole(next);
    window.location.hash = `${next.toLowerCase()}/dashboard`;
    return null;
  };
  if (!ready)
    return (
      <p className="portal-loading" role="status">
        Loading school workspace…
      </p>
    );
  if (!role)
    return (
      <LoginScreen key={loginRole} initialRole={loginRole} onLogin={login} />
    );
  return role === "Management" ? (
    <ManagementWorkspace onRoleChange={logout} onLogout={() => logout()} />
  ) : (
    <PortalWorkspace
      key={role}
      role={role}
      onRoleChange={logout}
      onLogout={() => logout()}
    />
  );
}
