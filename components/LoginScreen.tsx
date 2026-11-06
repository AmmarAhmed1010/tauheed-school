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
} from "lucide-react";
export type LoginRole = "Teacher" | "Student" | "Management";
export const SESSION_KEY = "school-pk-demo-session";
export const validRole = (value: unknown): value is LoginRole =>
  value === "Teacher" || value === "Student" || value === "Management";
export function LoginScreen({
  initialRole,
  onLogin,
}: {
  initialRole: LoginRole;
  onLogin: (role: LoginRole, password: string) => string | null;
}) {
  const [role, setRole] = useState<LoginRole>(initialRole),
    [password, setPassword] = useState(""),
    [visible, setVisible] = useState(false),
    [error, setError] = useState("");
  function submit(e: FormEvent) {
    e.preventDefault();
    const message = onLogin(role, password);
    if (message) {
      setError(message);
      setPassword("");
    }
  }
  return (
    <main className="school-login">
      <section className="school-login-card" aria-labelledby="login-heading">
        <div className="school-login-brand">
          <span>
            <GraduationCap size={25} />
          </span>
          <div>
            <strong>Horizon Academy</strong>
            <small>School PK</small>
          </div>
        </div>
        <header>
          <p className="school-login-eyebrow">YOUR SCHOOL WORKSPACE</p>
          <h1 id="login-heading">Welcome back.</h1>
          <p>Choose your role and sign in to continue.</p>
        </header>
        <form onSubmit={submit}>
          <fieldset className="school-login-roles">
            <legend>Sign in as</legend>
            <div>
              {[
                { name: "Teacher", icon: BookOpen },
                { name: "Student", icon: GraduationCap },
                { name: "Management", icon: Users },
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
          </fieldset>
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
          <button type="submit" className="school-login-submit">
            Sign in
            <ArrowRight size={18} />
          </button>
        </form>
        <footer>Horizon Academy · Demo workspace</footer>
      </section>
    </main>
  );
}
