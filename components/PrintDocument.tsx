"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";

export function PrintDocument({ children, onDone, size = "a4" }: { children: ReactNode; onDone: () => void; size?: "a4" | "receipt58" | "receipt80" | "card" }) {
  const root = useRef<HTMLDivElement>(null);
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    let cancelled = false;
    const className = "print-" + size;
    document.body.classList.add("printing-document", className);
    const finish = () => done.current();
    window.addEventListener("afterprint", finish);
    void (async () => {
      await document.fonts.ready;
      await Promise.all(Array.from(root.current?.querySelectorAll("img") || []).map(img => img.decode().catch(() => {})));
      await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      if (!cancelled) window.print();
    })();
    return () => { cancelled = true; window.removeEventListener("afterprint", finish); document.body.classList.remove("printing-document", className); };
  }, [size]);
  return createPortal(<div className="print-document-root" ref={root}>{children}</div>, document.body);
}
