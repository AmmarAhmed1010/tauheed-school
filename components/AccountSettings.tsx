"use client";
import { useState, type FormEvent } from "react";
import { KeyRound } from "lucide-react";
import { Modal } from "./Modal";

// Your own name and password. School logins are managed on the Accounts page.
export function AccountSettings({ manage, displayName, onNameChange, onClose, onAccounts }: {
  manage: boolean; displayName?: string; onNameChange: (name: string) => void; onClose: () => void; onAccounts?: () => void;
}) {
  const [profileName, setProfileName] = useState(displayName || "");
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function request(path: string, method: string, body: unknown) {
    const res = await fetch("/api/school/" + path, { method, cache: "no-store",
      headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const result = await res.json();
    if (!res.ok) throw Error(result.error || "Request failed.");
    return result;
  }
  async function changeName(e: FormEvent) {
    e.preventDefault(); setBusy(true); setMessage("");
    try {
      const result = await request("profile", "PUT", { name: profileName });
      setProfileName(result.name); onNameChange(result.name); setMessage("Your name was updated.");
    } catch (e) { setMessage(e instanceof Error ? e.message : "Could not update your name."); }
    finally { setBusy(false); }
  }
  async function changePassword(e: FormEvent) {
    e.preventDefault(); setBusy(true); setMessage("");
    try {
      await request("password", "POST", { currentPassword: oldPassword, newPassword });
      setOldPassword(""); setNewPassword(""); setMessage("Password updated.");
    } catch (e) { setMessage(e instanceof Error ? e.message : "Could not update password."); }
    finally { setBusy(false); }
  }
  return <Modal title="Account settings" onClose={onClose}>
    {message && <p role="status" className="records-notice">{message}</p>}
    <div className="settings-grid">
      <form className="management-form settings-card" onSubmit={changeName}>
        <h3>Your name</h3>
        <label className="field">Full name<input autoComplete="name" required maxLength={120}
          value={profileName} onChange={e => setProfileName(e.target.value)} /></label>
        <div className="dialog-actions"><button className="primary" disabled={busy || !profileName.trim() || profileName.trim() === (displayName || "")}>Save name</button></div>
      </form>
      <form className="management-form settings-card" onSubmit={changePassword}>
        <h3>Change your password</h3>
        <label className="field">Current password<input type="password" autoComplete="current-password" required
          value={oldPassword} onChange={e => setOldPassword(e.target.value)} /></label>
        <label className="field">New password<input type="password" autoComplete="new-password" required minLength={6} maxLength={128}
          value={newPassword} onChange={e => setNewPassword(e.target.value)} /></label>
        <div className="dialog-actions"><button className="primary" disabled={busy}>Update password</button></div>
      </form>
      {manage && onAccounts && <section className="settings-card">
        <h3>School logins</h3>
        <p className="scope-note">Create logins, read out passwords and link children on the Accounts page.</p>
        <div className="dialog-actions"><button type="button" className="secondary" onClick={onAccounts}><KeyRound size={16} /> Open Accounts</button></div>
      </section>}
    </div>
  </Modal>;
}
