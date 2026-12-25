"use client";
import { useEffect, useId, useState } from "react";
import { Copy, KeyRound, X } from "lucide-react";
import type { LoginNotice } from "@/lib/school-records-types";
import { formatPhone, normalizePhone, phoneHint, phoneRule, typePhone } from "@/lib/phone";

// A new login's number and password stay on screen until the admin dismisses
// them, so they can be read out or copied for the parent or teacher.
export function announceLogin(notice: LoginNotice | null | undefined) {
  if (!notice?.message) return;
  window.dispatchEvent(new CustomEvent("school-login-notice", { detail: notice }));
}

export function LoginNoticeHost() {
  const [items, setItems] = useState<(LoginNotice & { key: number })[]>([]);
  useEffect(() => {
    const add = (event: Event) => {
      const notice = (event as CustomEvent<LoginNotice>).detail;
      setItems(previous => [...previous.filter(item => item.message !== notice.message), { ...notice, key: Date.now() + Math.random() }].slice(-3));
    };
    window.addEventListener("school-login-notice", add);
    return () => window.removeEventListener("school-login-notice", add);
  }, []);
  if (!items.length) return null;
  return <div className="login-notices" role="status" aria-live="polite">
    {items.map(item => <article key={item.key} className="login-notice">
      <KeyRound size={20} aria-hidden="true" />
      <div><strong>{item.created ? "New login created" : item.linked ? "Login linked" : "Login not created"}</strong>
        {!(item.created && item.display && item.password) && <p>{item.message}</p>}
        {item.created && item.display && item.password && <dl>
          <div><dt>Mobile number</dt><dd>{item.display}</dd></div>
          <div><dt>Password</dt><dd>{item.password}</dd></div>
        </dl>}
        {item.created && item.display && item.password && <button type="button" className="secondary" onClick={() =>
          void navigator.clipboard?.writeText(`Tauheed School login\nMobile number: ${item.display}\nPassword: ${item.password}`)}>
          <Copy size={15} /> Copy login</button>}
      </div>
      <button type="button" className="icon" aria-label="Dismiss" onClick={() => setItems(previous => previous.filter(other => other.key !== item.key))}><X size={18} /></button>
    </article>)}
  </div>;
}

// A mobile number field that formats as you type and explains a wrong number.
export function PhoneField({ label, name, defaultValue, required = true, value, onChange }: {
  label: string; name?: string; defaultValue?: string; required?: boolean; value?: string; onChange?: (value: string) => void;
}) {
  const id = useId();
  const [own, setOwn] = useState(() => defaultValue ? formatPhone(defaultValue) : "");
  const current = value ?? own;
  const [touched, setTouched] = useState(false);
  const invalid = !!current.trim() && !normalizePhone(current);
  return <label className="field" htmlFor={id}>{label}{!required && <small> Optional</small>}
    <input id={id} name={name} type="tel" inputMode="tel" autoComplete="tel" required={required} value={current}
      placeholder={phoneHint} maxLength={16} aria-invalid={touched && invalid}
      aria-describedby={touched && invalid ? id + "-error" : undefined}
      onBlur={() => setTouched(true)}
      onChange={event => { const next = typePhone(event.target.value); if (value === undefined) setOwn(next); onChange?.(next); }}
      onInvalid={() => setTouched(true)}
      pattern="0?3\d{2}-?\d{7}" title={phoneRule} />
    {touched && invalid && <small className="field-error" id={id + "-error"}>{phoneRule}</small>}
  </label>;
}
