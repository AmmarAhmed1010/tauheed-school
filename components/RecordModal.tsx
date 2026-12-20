"use client";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { createPortal } from "react-dom";

export function RecordModal({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { dialog?.close(); document.body.style.overflow = oldOverflow; };
  }, []);
  if (typeof document === "undefined") return null;
  return createPortal(<dialog ref={ref} className="management-dialog records-dialog" aria-labelledby={titleId}
    onCancel={event => { event.preventDefault(); onClose(); }} onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="dialog-head"><h2 id={titleId}>{title}</h2>
      <button type="button" className="icon" aria-label="Close dialog" onClick={onClose}><X size={21} /></button>
    </div>{children}
  </dialog>, document.body);
}
