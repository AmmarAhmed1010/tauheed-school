"use client";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Copy, KeyRound, Plus, RefreshCw, Users } from "lucide-react";
import { hostedSnapshot, loadHosted } from "@/lib/hosted-client";
import type { SchoolData } from "@/lib/academic";
import { defaultPassword, phoneRule, normalizePhone } from "@/lib/phone";
import { roleLabel, type LoginRole } from "./LoginScreen";
import { SearchInput } from "./RecordControls";
import { PhoneField } from "./LoginNotice";
import { StatTiles } from "./StatTiles";

type Account = { user_id: string; name: string; email: string; phone: string; password: string;
  passwordSource: "default" | "admin" | "changed" | "unknown"; role: LoginRole; person_id: string | null; student_ids: string[] };
const filters = ["All", "Parents", "Teachers", "Staff"] as const;
type Filter = typeof filters[number];

async function request(method: string, body?: unknown) {
  const res = await fetch("/api/school/accounts", { method, cache: "no-store",
    ...(body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}) });
  const result = await res.json();
  if (!res.ok) throw Error(result.error || "Request failed.");
  return result;
}

// Every login in one place, so the School Admin can find a parent by name and
// read out the number and password.
export function AccountsWorkspace() {
  const [accounts, setAccounts] = useState<Account[] | null>(null);
  const [currentId, setCurrentId] = useState("");
  const [data, setData] = useState<SchoolData | null>(hostedSnapshot);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("All");
  const [creating, setCreating] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function reload() {
    try { const result = await request("GET"); setAccounts(result.accounts); setCurrentId(result.currentUserId); setError(""); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not load accounts."); }
  }
  useEffect(() => {
    void reload();
    if (!hostedSnapshot()) void loadHosted().then(setData).catch(() => {});
  }, []);
  const studentName = (id: string) => data?.students.find(s => s.id === id)?.name || "Unknown student";
  const className = (id: string) => data?.classes.find(c => c.id === data?.students.find(s => s.id === id)?.classId)?.name || "";
  const teacherName = (id: string | null) => data?.teachers.find(t => t.id === id)?.name || "";
  const needle = search.trim().toLowerCase();
  const shown = useMemo(() => (accounts || []).filter(account => {
    if (filter === "Parents" && account.role !== "Parent") return false;
    if (filter === "Teachers" && account.role !== "Teacher") return false;
    if (filter === "Staff" && !["Management", "IT"].includes(account.role)) return false;
    if (!needle) return true;
    const digits = needle.replace(/\D/g, "");
    return [account.name, account.email, account.phone, roleLabel(account.role), teacherName(account.person_id),
      ...account.student_ids.map(studentName)].some(field => field.toLowerCase().includes(needle))
      || (digits.length >= 3 && account.phone.replace(/\D/g, "").includes(digits.replace(/^92/, "0")));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [accounts, filter, needle, data]);
  async function act(work: () => Promise<string>) {
    setBusy(true); setMessage(""); setError("");
    try { setMessage(await work()); await reload(); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not update the account."); }
    finally { setBusy(false); }
  }
  const counts = { parents: accounts?.filter(a => a.role === "Parent").length || 0,
    teachers: accounts?.filter(a => a.role === "Teacher").length || 0,
    staff: accounts?.filter(a => ["Management", "IT"].includes(a.role)).length || 0 };
  return <>
    <div className="pagehead"><div><h1>Accounts</h1><p>Find a parent or teacher by name to read out their login.</p></div>
      <button type="button" className="primary" onClick={() => { setCreating(open => !open); setMessage(""); setError(""); }}>
        <Plus size={18} />{creating ? "Close new account" : "New account"}</button></div>
    <StatTiles items={[{ label: "Parent logins", value: counts.parents }, { label: "Teacher logins", value: counts.teachers },
      { label: "Staff logins", value: counts.staff }]} />
    {message && <p className="records-notice" role="status">{message}</p>}
    {error && <p className="records-error" role="alert">{error}</p>}
    {creating && data && <CreateAccount data={data} accounts={accounts || []} onCreated={text => { setCreating(false); setMessage(text); void reload(); }} />}
    <section className="records-query-panel" aria-label="Search accounts">
      <SearchInput label="Search accounts" value={search} onChange={setSearch} placeholder="Parent, teacher, child or mobile number" />
      <div className="choice-tabs view-tabs" role="tablist" aria-label="Account type">{filters.map(name =>
        <button type="button" role="tab" key={name} aria-selected={filter === name} onClick={() => setFilter(name)}>{name}</button>)}</div>
    </section>
    {!accounts && !error && <p className="records-feedback" role="status">Loading accounts…</p>}
    {accounts && !shown.length && <div className="records-start"><span><Users size={30} /></span><h2>No matching accounts</h2><p>Try another name or number.</p></div>}
    <div className="account-list">{shown.map(account => <AccountCard key={account.user_id} account={account} data={data} busy={busy}
      self={account.user_id === currentId} studentName={studentName} className={className} teacherName={teacherName} act={act} />)}</div>
  </>;
}

function AccountCard({ account, data, busy, self, studentName, className, teacherName, act }: {
  account: Account; data: SchoolData | null; busy: boolean; self: boolean; studentName: (id: string) => string;
  className: (id: string) => string; teacherName: (id: string | null) => string; act: (work: () => Promise<string>) => Promise<void>;
}) {
  const [mode, setMode] = useState<"" | "password" | "phone" | "children">("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState(account.phone);
  const [children, setChildren] = useState(account.student_ids);
  const login = account.phone || account.email;
  const label = account.name || account.email || account.phone;
  function copy() {
    void navigator.clipboard?.writeText(`Tauheed School login\n${account.phone ? "Mobile number" : "Email"}: ${login}\nPassword: ${account.password}`);
  }
  return <article className="account-card">
    <header><span className="account-avatar" aria-hidden="true">{(label || "?").slice(0, 1).toUpperCase()}</span>
      <div><strong>{label}</strong><small>{roleLabel(account.role)}{account.role === "Teacher" && teacherName(account.person_id) ? " · " + teacherName(account.person_id) : ""}</small></div></header>
    <dl>
      <div><dt>{account.phone ? "Mobile number" : "Email"}</dt><dd>{login || "No login set"}</dd></div>
      <div><dt>Password</dt><dd>{account.password ? <code>{account.password}</code>
        : account.passwordSource === "changed" ? "Changed by the account holder" : "Not known to the school"}</dd></div>
      {account.role === "Parent" && <div><dt>Children</dt><dd>{account.student_ids.length
        ? account.student_ids.map(id => `${studentName(id)}${className(id) ? " · " + className(id) : ""}`).join(", ") : "None linked"}</dd></div>}
    </dl>
    {!account.password && <p className="scope-note">Reset the password to give the school a new one to pass on.</p>}
    <div className="records-actions">
      {account.password && <button type="button" className="secondary" onClick={copy}><Copy size={15} /> Copy login</button>}
      <button type="button" className="secondary" disabled={busy} onClick={() => void act(async () => {
        const result = await request("PATCH", { userId: account.user_id, action: "reset-password" });
        return `${label}'s password is now ${result.password}.`;
      })}><RefreshCw size={15} /> Reset to {defaultPassword(account.name || "school")}</button>
      <button type="button" className="secondary" disabled={busy} onClick={() => setMode(mode === "password" ? "" : "password")}><KeyRound size={15} /> Set password</button>
      <button type="button" className="secondary" disabled={busy} onClick={() => setMode(mode === "phone" ? "" : "phone")}>Change number</button>
      {account.role === "Parent" && <button type="button" className="secondary" disabled={busy} onClick={() => setMode(mode === "children" ? "" : "children")}>Edit children</button>}
      {!self && <button type="button" className="secondary danger" disabled={busy} onClick={() => {
        if (window.confirm(`Revoke ${label}'s school access? They will no longer be able to sign in.`))
          void act(async () => { await request("DELETE", { userId: account.user_id }); return `${label}'s access was revoked.`; });
      }}>Revoke</button>}
    </div>
    {mode === "password" && <form className="account-inline" onSubmit={event => { event.preventDefault();
      void act(async () => { const result = await request("PATCH", { userId: account.user_id, action: "reset-password", password });
        setMode(""); setPassword(""); return `${label}'s password is now ${result.password}.`; }); }}>
      <label className="field">New password<input value={password} minLength={6} maxLength={128} required autoComplete="off"
        onChange={event => setPassword(event.target.value)} /></label>
      <button type="submit" className="primary" disabled={busy}>Save password</button>
    </form>}
    {mode === "phone" && <form className="account-inline" onSubmit={event => { event.preventDefault();
      if (phone && !normalizePhone(phone)) return;
      void act(async () => { await request("PATCH", { userId: account.user_id, action: "set-phone", phone }); setMode("");
        return phone ? `${label} now signs in with ${phone}.` : `${label}'s mobile login was removed.`; }); }}>
      <PhoneField label="Mobile number" value={phone} onChange={setPhone} required={["Parent", "Teacher"].includes(account.role)} />
      <button type="submit" className="primary" disabled={busy}>Save number</button>
    </form>}
    {mode === "children" && <div className="account-inline">
      <ChildPicker data={data} value={children} onChange={setChildren} />
      <button type="button" className="primary" disabled={busy} onClick={() => void act(async () => {
        await request("PATCH", { userId: account.user_id, student_ids: children }); setMode("");
        return `${label}'s children were updated.`; })}>Save children</button>
    </div>}
  </article>;
}

function CreateAccount({ data, accounts, onCreated }: { data: SchoolData; accounts: Account[]; onCreated: (message: string) => void }) {
  const [role, setRole] = useState<LoginRole>("Parent");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [person, setPerson] = useState("");
  const [children, setChildren] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const linkedTeachers = new Set(accounts.filter(a => a.role === "Teacher").map(a => a.person_id));
  const teachers = data.teachers.filter(t => t.status !== "Inactive" && !linkedTeachers.has(t.id));
  async function submit(event: FormEvent) {
    event.preventDefault(); setError("");
    if (phone && !normalizePhone(phone)) { setError(phoneRule); return; }
    setBusy(true);
    try {
      const result = await request("POST", { role, name, phone, email, password, person_id: person || null, student_ids: children });
      onCreated(`${name}'s login: ${result.phone || result.email}, password ${result.password}.`);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not create the account."); }
    finally { setBusy(false); }
  }
  const needsPhone = role === "Parent" || role === "Teacher";
  return <form className="management-form records-query-panel" onSubmit={event => void submit(event)}>
    <h2>New account</h2>
    {error && <p className="records-error" role="alert">{error}</p>}
    <fieldset disabled={busy}>
      <label className="field">Role<select value={role} onChange={event => { setRole(event.target.value as LoginRole); setPerson(""); setChildren([]); }}>
        {(["Parent", "Teacher", "Management", "IT"] as LoginRole[]).map(r => <option key={r} value={r}>{roleLabel(r)}</option>)}</select></label>
      {role === "Teacher" && <label className="field">Teacher record<select required value={person} onChange={event => {
        setPerson(event.target.value);
        const teacher = data.teachers.find(t => t.id === event.target.value);
        if (teacher) { setName(teacher.name); if (normalizePhone(teacher.phone)) setPhone(teacher.phone); }
      }}><option value="">Choose a teacher</option>{teachers.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>}
      <label className="field">Full name<input required maxLength={120} value={name} onChange={event => setName(event.target.value)} /></label>
      <PhoneField label="Mobile number" value={phone} onChange={setPhone} required={needsPhone} />
      {!needsPhone && <label className="field">Email<small> Optional when a number is given</small>
        <input type="email" value={email} required={!phone} onChange={event => setEmail(event.target.value)} /></label>}
      <label className="field">Password<small> Optional</small><input value={password} minLength={6} maxLength={128} autoComplete="off"
        placeholder={name.trim() ? defaultPassword(name) : "Name + 1234"} onChange={event => setPassword(event.target.value)} /></label>
      {role === "Parent" && <ChildPicker data={data} value={children} onChange={setChildren} />}
    </fieldset>
    <div className="dialog-actions"><button type="submit" className="primary" disabled={busy}>{busy ? "Creating…" : "Create account"}</button></div>
  </form>;
}

// Children already linked stay listed whatever the search says, so a search
// can never silently unlink one on save.
function ChildPicker({ data, value, onChange }: { data: SchoolData | null; value: string[]; onChange: (ids: string[]) => void }) {
  const [search, setSearch] = useState("");
  const active = (data?.students || []).filter(s => s.status === "Active");
  const className = (id: string) => data?.classes.find(c => c.id === id)?.name || "";
  const needle = search.trim().toLowerCase();
  const matches = needle ? active.filter(s => [s.name, s.roll, s.guardian, className(s.classId)].some(field => (field || "").toLowerCase().includes(needle)))
    : active.slice(0, 12);
  const shown = [...active.filter(s => value.includes(s.id)), ...matches.filter(s => !value.includes(s.id))].slice(0, 40);
  return <fieldset className="field child-picker"><legend>Linked children</legend>
    <SearchInput label="Search students" value={search} onChange={setSearch} placeholder="Child, parent or class" />
    {shown.map(s => <label key={s.id} className="child-picker-row"><input type="checkbox" checked={value.includes(s.id)}
      onChange={event => onChange(event.target.checked ? [...value, s.id] : value.filter(id => id !== s.id))} />
      <span>{s.name}<small>{className(s.classId)} · Roll {s.roll}</small></span></label>)}
    {!active.length && <small>Add students first, then link them here.</small>}
    {!!needle && !matches.length && <small>No student matches that search.</small>}
  </fieldset>;
}
