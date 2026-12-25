"use client";
import { useState, type FormEvent } from "react";
import { ArrowRight, Eye, EyeOff, GraduationCap, LockKeyhole } from "lucide-react";
export type LoginRole = "Teacher" | "Parent" | "Management" | "IT";
export const validRole = (value: unknown): value is LoginRole =>
  value === "Teacher" || value === "Parent" || value === "Management" || value === "IT";
export const roleLabel = (role: LoginRole) => role === "Management" ? "School Admin" : role;

export function LoginScreen({ onLogin }: {
  onLogin: (email: string, password: string) => Promise<string | null>;
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setError("");
    try {
      const message = await onLogin(email, password);
      if (message) { setError(message); setPassword(""); }
    } catch { setError("Sign-in unavailable. Please try again."); setPassword(""); }
    finally { setBusy(false); }
  }
  return <main className="school-login">
    <section className="school-login-card" aria-labelledby="login-heading">
      <div className="school-login-banner">
        <GraduationCap className="school-login-art" size={145} strokeWidth={1.3} aria-hidden="true" />
        <div className="school-login-brand"><span><GraduationCap size={27} /></span>
          <div><strong>Tauheed School</strong><small>School workspace</small></div></div>
      </div>
      <header><h1 id="login-heading">Sign in</h1><p>Access your school account.</p></header>
      <form onSubmit={submit}>
        <label className="school-login-password-label" htmlFor="school-email">Mobile number or email</label>
        <div className="school-login-password"><input id="school-email" type="text" autoComplete="username" required
          autoCapitalize="none" spellCheck={false} maxLength={320}
          value={email} onChange={e => { setEmail(e.target.value); setError(""); }} placeholder="0300-1234567" /></div>
        <label className="school-login-password-label" htmlFor="school-password">Password</label>
        <div className="school-login-password"><LockKeyhole size={18} />
          <input id="school-password" name="password" type={visible ? "text" : "password"}
            autoComplete="current-password" placeholder="Enter your password" value={password}
            onChange={e => { setPassword(e.target.value); setError(""); }} required maxLength={128}
            aria-invalid={!!error} aria-describedby={error ? "school-login-error" : undefined} />
          <button type="button" aria-label={visible ? "Hide password" : "Show password"}
            aria-pressed={visible} onClick={() => setVisible(!visible)}>{visible ? <EyeOff size={19} /> : <Eye size={19} />}</button>
        </div>
        {error && <p className="school-login-error" id="school-login-error" role="alert">{error}</p>}
        <button type="submit" className="school-login-submit" disabled={busy || !email.trim() || !password}>
          {busy ? "Signing in…" : "Sign in"} <ArrowRight size={18} /></button>
      </form>
      <footer>Tauheed School · School workspace</footer>
    </section>
  </main>;
}
