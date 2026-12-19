"use client";
import { useState, type FormEvent } from "react";
import {
  ArrowRight,
  BookOpen,
  Eye,
  EyeOff,
  GraduationCap,
  LockKeyhole,
  Users,
  ShieldCheck,
  Monitor,
} from "lucide-react";
export type LoginRole = "Teacher" | "Student" | "Management" | "Principal" | "IT";
export const SESSION_KEY = "school-pk-demo-session";
export const validRole = (value: unknown): value is LoginRole =>
  value === "Teacher" || value === "Student" || value === "Management" ||
  value === "Principal" || value === "IT";
export function LoginScreen({
  initialRole,
  onLogin,
  hosted = false,
}: {
  initialRole: LoginRole;
  hosted?: boolean;
  onLogin: (role: LoginRole, password: string, email: string) => string | null | Promise<string | null>;
}) {
  const [role, setRole] = useState<LoginRole>(initialRole),
    [password, setPassword] = useState(""),
    [visible, setVisible] = useState(false),
    [error, setError] = useState(""),
    [email, setEmail] = useState(""),
    [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const message = await onLogin(role, password, email);
      if (message) { setError(message); setPassword(""); }
    } catch {
      setError("Sign-in unavailable. Please try again.");
      setPassword("");
    } finally { setBusy(false); }
  }
  return (
    <main className="school-login">
      <section className="school-login-card" aria-labelledby="login-heading">
        <div className="school-login-brand">
          <span>
            <GraduationCap size={25} />
          </span>
          <div>
            <strong>Tauheed School</strong>
            <small>School management portal</small>
          </div>
        </div>
        <header>
          <p className="school-login-eyebrow">YOUR SCHOOL WORKSPACE</p>
          <h1 id="login-heading">Welcome back.</h1>
          <p>Choose your role and sign in to continue.</p>
        </header>
        <form onSubmit={submit}>
          {!hosted && <fieldset className="school-login-roles">
            <legend>Sign in as</legend>
            <div>
              {[
                { name: "Teacher", icon: BookOpen },
                { name: "Student", icon: GraduationCap },
                { name: "Management", icon: Users },
                { name: "Principal", icon: ShieldCheck },
                { name: "IT", icon: Monitor },
              ].map((item) => (
                <label
                  key={item.name}
                  className={role === item.name ? "selected" : ""}
                >
                  <input
                    type="radio"
                    name="role"
                    value={item.name}
                    checked={role === item.name}
                    onChange={() => {
                      setRole(item.name as LoginRole);
                      setError("");
                    }}
                  />
                  <item.icon size={21} />
                  <span>{item.name}</span>
                </label>
              ))}
            </div>
          </fieldset>}
          {hosted && <>
            <label className="school-login-password-label" htmlFor="school-email">Email</label>
            <div className="school-login-password">
              <input id="school-email" type="email" autoComplete="username" required
                value={email} onChange={e => setEmail(e.target.value)} placeholder="Enter your school email" />
            </div>
          </>}
          <label
            className="school-login-password-label"
            htmlFor="school-password"
          >
            Password
          </label>
          <div className="school-login-password">
            <LockKeyhole size={18} />
            <input
              id="school-password"
              name="password"
              type={visible ? "text" : "password"}
              autoComplete="current-password"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setError("");
              }}
              required
              maxLength={128}
              aria-invalid={!!error}
              aria-describedby={error ? "school-login-error" : undefined}
            />
            <button
              type="button"
              aria-label={visible ? "Hide password" : "Show password"}
              aria-pressed={visible}
              onClick={() => setVisible(!visible)}
            >
              {visible ? <EyeOff size={19} /> : <Eye size={19} />}
            </button>
          </div>
          {error && (
            <p
              className="school-login-error"
              id="school-login-error"
              role="alert"
            >
              {error}
            </p>
          )}
          <button type="submit" className="school-login-submit" disabled={busy}>
            {busy ? "Signing in…" : "Sign in"}
            <ArrowRight size={18} />
          </button>
        </form>
        <footer>Tauheed School · {hosted ? "School workspace" : "Demo workspace"}</footer>
      </section>
    </main>
  );
}
