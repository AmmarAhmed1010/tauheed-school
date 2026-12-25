"use client";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { CompactDialog } from "./Modal";
import { PageView } from "./PageView";

// Records open as pages with a Back button; compact ones stay small dialogs.
export function RecordModal({ title, children, onClose, compact = false, backLabel }: {
  title: string; children: ReactNode; onClose: () => void; compact?: boolean; backLabel?: string;
}) {
  if (!compact) return <PageView title={title} onClose={onClose} backLabel={backLabel}><div className="records-dialog page-dialog">{children}</div></PageView>;
  if (typeof document === "undefined") return null;
  return createPortal(<CompactDialog title={title} onClose={onClose} className="records-dialog">{children}</CompactDialog>, document.body);
}
