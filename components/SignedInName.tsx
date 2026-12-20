"use client";

export function SignedInName({ name, role, onSettings }: { name?: string; role: string; onSettings: () => void }) {
  return <>
    <span className="workspace-role">{name || "Name not set"} · {role}</span>
    {name ? <span className="workspace-desktop-name">{name}</span>
      : <button type="button" className="workspace-desktop-name workspace-name-action" onClick={onSettings}>Set your name</button>}
  </>;
}
