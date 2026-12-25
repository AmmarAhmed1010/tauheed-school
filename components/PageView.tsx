"use client";
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft } from "lucide-react";

// Record views and forms open as pages: they take the place of the section's
// content, keep the header and navigation, and close with Back, the browser's
// back button or Escape. The section underneath keeps its state and scroll.
type Open = { token: string; close: () => void; closedByHistory: boolean };
const stack: Open[] = [];
const released = new Set<string>();
let ignorePops = 0;
let listening = false;
let sweep = 0;
const current = () => window.history.state as { schoolPage?: number; schoolToken?: string } | null;

function onPop(event: PopStateEvent) {
  if (ignorePops > 0) { ignorePops--; return; }
  const depth = typeof event.state?.schoolPage === "number" ? event.state.schoolPage : 0;
  while (stack.length > depth) {
    const top = stack.pop()!;
    top.closedByHistory = true;
    top.close();
  }
}
function enter(entry: Open) {
  if (!listening) { window.addEventListener("popstate", onPop); listening = true; }
  stack.push(entry);
  const here = current();
  const state = { ...(here || {}), schoolPage: stack.length, schoolToken: entry.token };
  // A page that replaces one closed a moment ago reuses its history entry.
  if (here?.schoolToken && released.has(here.schoolToken) && here.schoolPage === stack.length) {
    released.delete(here.schoolToken);
    window.history.replaceState(state, "");
  } else window.history.pushState(state, "");
}
function leave(entry: Open) {
  const at = stack.indexOf(entry);
  if (at < 0) return;
  stack.splice(at, 1);
  if (entry.closedByHistory) return;
  released.add(entry.token);
  window.clearTimeout(sweep);
  sweep = window.setTimeout(() => {
    // Step back only over entries that closed pages added; a section change
    // from the navigation keeps its own entry.
    const here = current();
    if (here?.schoolToken && released.has(here.schoolToken) && typeof here.schoolPage === "number" && here.schoolPage > stack.length) {
      ignorePops++;
      window.history.go(-(here.schoolPage - stack.length));
    }
    released.clear();
  }, 0);
}

export function closePage() {
  if (stack.length) window.history.back();
}

export function PageView({ title, children, onClose, backLabel = "Back", actions }: {
  title: string; children: ReactNode; onClose: () => void; backLabel?: string; actions?: ReactNode;
}) {
  const titleId = useId();
  const close = useRef(onClose);
  close.current = onClose;
  const [slot, setSlot] = useState<Element | null>(null);
  const scroll = useRef(0);
  const entry = useRef<Open | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    setSlot(document.getElementById("page-slot") || document.body);
  }, []);
  useEffect(() => {
    const mine: Open = { token: titleId + ":" + Math.random().toString(36).slice(2), close: () => close.current(), closedByHistory: false };
    entry.current = mine;
    scroll.current = window.scrollY;
    enter(mine);
    window.scrollTo({ top: 0, behavior: "instant" });
    heading.current?.focus({ preventScroll: true });
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && stack[stack.length - 1] === mine && !event.defaultPrevented &&
        !(event.target instanceof HTMLElement && event.target.closest("dialog"))) { event.preventDefault(); window.history.back(); }
    };
    window.addEventListener("keydown", escape);
    const previous = scroll.current;
    return () => {
      window.removeEventListener("keydown", escape);
      leave(mine);
      window.requestAnimationFrame(() => { if (!stack.length) window.scrollTo({ top: previous, behavior: "instant" }); });
    };
  }, [titleId]);
  if (!slot) return null;
  return createPortal(<section className={slot === document.body ? "page-view page-view-floating" : "page-view"} aria-labelledby={titleId}>
    <div className="page-view-head">
      <button type="button" className="page-back" onClick={() => window.history.back()}><ArrowLeft size={18} aria-hidden="true" />{backLabel}</button>
      <div className="page-view-title"><h1 id={titleId} ref={heading} tabIndex={-1}>{title}</h1>{actions}</div>
    </div>
    <div className="page-view-body">{children}</div>
  </section>, slot);
}

// The Back button at the top of a section, leading to its home page.
export function SectionBack({ label = "Back to home", onBack }: { label?: string; onBack: () => void }) {
  return <button type="button" className="page-back section-back" onClick={onBack}><ArrowLeft size={18} aria-hidden="true" />{label}</button>;
}
