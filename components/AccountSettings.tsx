"use client";
import { useEffect, useState, type FormEvent } from "react";
import { Modal } from "./Modal";
import { hostedSnapshot, loadHosted } from "@/lib/hosted-client";
import { roleLabel, type LoginRole } from "./LoginScreen";

type Account = { user_id: string; email: string; name?: string; role: LoginRole; person_id: string | null; student_ids?: string[] };
export function AccountSettings({ manage, displayName, onNameChange, onClose }: {
  manage: boolean; displayName?: string; onNameChange: (name: string) => void; onClose: () => void;
}) {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [currentId, setCurrentId] = useState("");
  const [role, setRole] = useState<LoginRole>("Teacher");
  const [person, setPerson] = useState("");
  const [children, setChildren] = useState<string[]>([]);
  const [editing, setEditing] = useState("");
  const [linkedChildren, setLinkedChildren] = useState<string[]>([]);
  const [childSearch, setChildSearch] = useState("");
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [profileName, setProfileName] = useState(displayName || "");
  const [password, setPassword] = useState("");
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [data, setData] = useState(hostedSnapshot);
  async function request(path: string, method = "GET", body?: unknown) {
    const res = await fetch("/api/school/" + path, { method, cache: "no-store",
      ...(body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}) });
    const result = await res.json();
    if (!res.ok) throw Error(result.error || "Request failed.");
    return result;
  }
  async function reload() {
    const result = await request("accounts");
    setAccounts(result.accounts); setCurrentId(result.currentUserId);
  }
  useEffect(() => {
    if (manage) {
      void reload().catch(e => setMessage(e.message));
      if (!hostedSnapshot()) void loadHosted().then(setData).catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [manage]);
  async function changeName(e: FormEvent) {
    e.preventDefault(); setBusy(true); setMessage("");
    try {
      const result = await request("profile", "PUT", { name: profileName });
      setProfileName(result.name); onNameChange(result.name); setMessage("Your name was updated.");
    } catch (e) { setMessage(e instanceof Error ? e.message : "Could not update your name."); }
    finally { setBusy(false); }
  }
  async function create(e: FormEvent) {
    e.preventDefault(); setBusy(true); setMessage("");
    try {
      await request("accounts", "POST", { name, email, password, role, person_id: person || null, student_ids: children });
      setName(""); setEmail(""); setPassword(""); setPerson(""); setChildren([]); setMessage("Account created."); await reload();
    } catch (e) { setMessage(e instanceof Error ? e.message : "Could not create account."); }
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
  async function revoke(userId: string) {
    if (!window.confirm("Revoke this account's school access?")) return;
    setBusy(true); setMessage("");
    try { await request("accounts", "DELETE", { userId }); await reload(); setMessage("Access revoked."); }
    catch (e) { setMessage(e instanceof Error ? e.message : "Could not revoke access."); }
    finally { setBusy(false); }
  }
  async function saveChildren() {
    setBusy(true); setMessage("");
    try {
      await request("accounts", "PATCH", { userId: editing, student_ids: linkedChildren });
      setEditing(""); await reload(); setMessage("Linked children updated.");
    } catch (e) { setMessage(e instanceof Error ? e.message : "Could not update children."); }
    finally { setBusy(false); }
  }
  // A school has hundreds of active students, so the list is searched rather
  // than scrolled. Children already linked stay visible whatever the search says,
  // so a search can never silently unlink one on save.
  function childPicker(value: string[], change: (ids: string[]) => void) {
    const active = (data?.students || []).filter(s => s.status === "Active");
    const className = (id: string) => data?.classes.find(c => c.id === id)?.name || "";
    const needle = childSearch.trim().toLowerCase();
    const matches = needle
      ? active.filter(s => [s.name, s.roll, s.id, className(s.classId)]
        .some(field => (field || "").toLowerCase().includes(needle)))
      : active.slice(0, 20);
    const shown = [...active.filter(s => value.includes(s.id)),
      ...matches.filter(s => !value.includes(s.id))].slice(0, 60);
    const entry = (s: typeof active[number]) => <label key={s.id}>
      <input type="checkbox" checked={value.includes(s.id)} onChange={e =>
        change(e.target.checked ? [...value, s.id] : value.filter(id => id !== s.id))} />
      {" "}{s.name} · {className(s.classId)} · {s.roll}
    </label>;
    return <fieldset className="field"><legend>Linked children</legend>
      <label>Search students<input type="search" value={childSearch} placeholder="Name, roll or class"
        onChange={e => setChildSearch(e.target.value)} /></label>
      {shown.map(entry)}
      {!active.length && <small>Add students, then link them to this parent account.</small>}
      {!!active.length && !needle && active.length > shown.length &&
        <small>Showing {shown.length} of {active.length} students. Search to find another.</small>}
      {!!active.length && !!needle && !matches.length && <small>No student matches that search.</small>}
    </fieldset>;
  }
  return <Modal title="Account settings" onClose={onClose}>
    {message && <p role="status" className="scope-note">{message}</p>}
    <form className="management-form" onSubmit={changeName}>
      <h3>Your name</h3>
      <label className="field">Full name<input autoComplete="name" required maxLength={120}
        value={profileName} onChange={e => setProfileName(e.target.value)} /></label>
      <button className="secondary" disabled={busy || !profileName.trim() || profileName.trim() === (displayName || "")}>Save name</button>
    </form>
    <form className="management-form" onSubmit={changePassword}>
      <h3>Change your password</h3>
      <label className="field">Current password<input type="password" autoComplete="current-password" required
        value={oldPassword} onChange={e => setOldPassword(e.target.value)} /></label>
      <label className="field">New password<input type="password" autoComplete="new-password" required minLength={12} maxLength={128}
        value={newPassword} onChange={e => setNewPassword(e.target.value)} /></label>
      <button className="secondary" disabled={busy}>Update password</button>
    </form>
    {manage && <>
      <form className="management-form" onSubmit={create}>
        <h3>Create school account</h3>
        <label className="field">Full name<input required maxLength={120} value={name} onChange={e => setName(e.target.value)} /></label>
        <label className="field">Email<input type="email" required value={email} onChange={e => setEmail(e.target.value)} /></label>
        <label className="field">Temporary password<input type="password" autoComplete="new-password" required minLength={12}
          maxLength={128} value={password} onChange={e => setPassword(e.target.value)} /></label>
        <label className="field">Role<select value={role} onChange={e => { setRole(e.target.value as LoginRole); setPerson(""); setChildren([]); }}>
          {(["Management", "IT", "Teacher", "Parent"] as LoginRole[]).map(r => <option key={r} value={r}>{roleLabel(r)}</option>)}
        </select></label>
        {role === "Teacher" && <label className="field">School record<select required value={person} onChange={e => setPerson(e.target.value)}>
          <option value="">Select a record</option>
          {data?.teachers.filter(p => p.status !== "Inactive").map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select></label>}
        {role === "Parent" && childPicker(children, setChildren)}
        <button className="primary" disabled={busy}>Create account</button>
      </form>
      <h3>School accounts</h3>
      {accounts.map(a => <div className="history-line" key={a.user_id}>
        <span>{a.name || a.email}<small>{a.name ? a.email + " · " : ""}{roleLabel(a.role)}</small></span>
        {a.role === "Parent" && <button className="secondary" onClick={() => {
          setEditing(a.user_id); setLinkedChildren(a.student_ids || []);
        }}>Edit children</button>}
        {a.user_id !== currentId && <button className="secondary" disabled={busy} onClick={() => void revoke(a.user_id)}>Revoke</button>}
      </div>)}
      {editing && <div className="management-form">{childPicker(linkedChildren, setLinkedChildren)}
        <button className="primary" disabled={busy} onClick={() => void saveChildren()}>Save children</button>
        <button className="secondary" onClick={() => setEditing("")}>Cancel</button>
      </div>}
    </>}
  </Modal>;
}
