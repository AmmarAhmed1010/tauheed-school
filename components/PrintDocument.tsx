"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";

type PrintSize = "a4" | "receipt58" | "receipt80" | "card";
const rollWidth: Partial<Record<PrintSize, number>> = { receipt58: 58, receipt80: 80 };

// A thermal roll has no fixed page length. Measure the receipt at the paper's
// width and print one page exactly that long, so the printer feeds and cuts
// right after it instead of after a fixed length of blank paper.
function rollPage(root: HTMLElement, size: PrintSize) {
  const width = rollWidth[size];
  if (!width) return null;
  root.style.cssText = `display:block;position:absolute;left:-10000px;top:0;width:${width}mm;visibility:hidden`;
  const height = root.getBoundingClientRect().height * 25.4 / 96;
  root.style.cssText = "";
  const style = document.createElement("style");
  style.textContent = `@page school-${size} { size: ${width}mm ${Math.ceil(height) + 6}mm; margin: 0; }`;
  document.head.appendChild(style);
  return style;
}

export function PrintDocument({ children, onDone, size = "a4" }: { children: ReactNode; onDone: () => void; size?: PrintSize }) {
  const root = useRef<HTMLDivElement>(null);
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    let cancelled = false;
    let page: HTMLStyleElement | null = null;
    const className = "print-" + size;
    document.body.classList.add("printing-document", className);
    const finish = () => done.current();
    window.addEventListener("afterprint", finish);
    void (async () => {
      await document.fonts.ready;
      await Promise.all(Array.from(root.current?.querySelectorAll("img") || []).map(img => img.decode().catch(() => {})));
      await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      if (cancelled) return;
      if (root.current) page = rollPage(root.current, size);
      window.print();
    })();
    return () => {
      cancelled = true; page?.remove();
      window.removeEventListener("afterprint", finish); document.body.classList.remove("printing-document", className);
    };
  }, [size]);
  return createPortal(<div className="print-document-root" ref={root}>{children}</div>, document.body);
}
