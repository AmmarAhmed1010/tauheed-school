"use client";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { PageView } from "./PageView";

// Opens as a page with a Back button. A compact one, for a few fields only,
// stays a small dialog over the page.
export function Modal({ title, children, onClose, compact = false, backLabel }: {
  title: string; children: ReactNode; onClose: () => void; compact?: boolean; backLabel?: string;
}) {
  if (!compact) return <PageView title={title} onClose={onClose} backLabel={backLabel}><div className="management-dialog page-dialog">{children}</div></PageView>;
  return <CompactDialog title={title} onClose={onClose}>{children}</CompactDialog>;
}

export function CompactDialog({ title, children, onClose, className = "" }: { title: string; children: ReactNode; onClose: () => void; className?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const el = ref.current;
    el?.showModal();
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { el?.close(); document.body.style.overflow = old; };
  }, []);
  return <dialog ref={ref} className={"management-dialog " + className} aria-labelledby={titleId}
    onCancel={event => { event.preventDefault(); onClose(); }}
    onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="dialog-head"><h2 id={titleId}>{title}</h2>
      <button type="button" className="icon" aria-label="Close dialog" onClick={onClose}><X size={20} /></button>
    </div>{children}
  </dialog>;
}
