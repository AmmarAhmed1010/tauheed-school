"use client";
import { useEffect, useState } from "react";
import { ManagementWorkspace } from "./ManagementWorkspace";
import { PortalWorkspace } from "./PortalWorkspace";
type Role = "Management" | "Teacher" | "Student";
export function SchoolDemo() {
  const [role, setRole] = useState<Role>("Management"),
    [ready, setReady] = useState(false);
  useEffect(() => {
    const restore = () => {
      const prefix = window.location.hash.slice(1).split("/")[0];
      if (prefix === "teacher") setRole("Teacher");
      else if (prefix === "student") setRole("Student");
      else if (prefix === "management" || !prefix) setRole("Management");
      setReady(true);
    };
    restore();
    window.addEventListener("hashchange", restore);
    return () => window.removeEventListener("hashchange", restore);
  }, []);
  const changeRole = (next: Role) => {
    window.location.hash =
      next === "Management"
        ? "management/dashboard"
        : `${next.toLowerCase()}/dashboard`;
    setRole(next);
  };
  if (!ready)
    return (
      <p className="portal-loading" role="status">
        Loading school workspace…
      </p>
    );
  return role === "Management" ? (
    <ManagementWorkspace onRoleChange={changeRole} />
  ) : (
    <PortalWorkspace key={role} role={role} onRoleChange={changeRole} />
  );
}
