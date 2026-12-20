"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { ChevronRight, LayoutGrid, MoreHorizontal, type LucideIcon } from "lucide-react";

export type WorkspaceSection = { name: string; icon: LucideIcon };

const labels: Record<string, string> = {
  Dashboard: "Home", "Fee collection": "Fees", "Approval center": "Approvals",
  "Notice board": "Notices", "My classes": "My classes", "Exam management": "Exams",
  "Result cards": "Results", "Leave requests": "Leave requests",
};
const descriptions: Record<string, string> = {
  "Fee collection": "Vouchers, payments and balances", Calendar: "School events and important dates",
  Teachers: "Teacher records and contact details", Students: "Student records and class assignments",
  Classes: "Classes, subjects and timetables", Attendance: "Class attendance and saved registers",
  "Approval center": "Review leave requests", "Notice board": "School announcements and updates",
  "My classes": "Your classes and weekly lessons", "My students": "Your students and guardian contacts",
  Homework: "Assignments, marks and feedback", "Exam management": "Exams and subject marks",
  "Result cards": "Published results and report cards", "Leave requests": "Your requests and decisions",
  "Student reports": "Student attendance and teacher remarks",
  "My profile": "Your details and contact information", Library: "Books, loans and returns",
  Books: "School books and reading lists",
  Expenses: "School expenses and costs", Exams: "Exam schedules and results",
  Reports: "Class attendance reports", "Request management": "Requests and decisions",
  Timetable: "Your weekly lessons", Fees: "Vouchers and recorded payments", Leave: "Leave requests and decisions",
  Results: "Published results and report cards", Notices: "School announcements and updates",
};
export const sectionLabel = (name: string) => labels[name] || name;

export function WorkspaceNavigation({ sections, primary, current, onNavigate }: {
  sections: WorkspaceSection[]; primary: string[]; current: string; onNavigate: (name: string) => void;
}) {
  const [more, setMore] = useState(false);
  const [desktopHeader, setDesktopHeader] = useState<Element | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const desktopMenu = useRef<HTMLDivElement>(null);
  const items = primary.flatMap(name => sections.filter(section => section.name === name));
  const secondary = sections.filter(section => !primary.includes(section.name));
  const rest = secondary;
  useEffect(() => {
    const localPreview = process.env.NODE_ENV === "development" &&
      new URLSearchParams(window.location.search).get("desktop-preview") === "1";
    if (!("__TAURI_INTERNALS__" in window) && !localPreview) return;
    const header = document.querySelector(".topbar .top-right, .parent-header > div:last-child");
    if (header) setDesktopHeader(header);
  }, []);
  useEffect(() => {
    if (!desktopHeader || !more) return;
    function dismiss(event: PointerEvent) {
      if (!desktopMenu.current?.contains(event.target as Node)) setMore(false);
    }
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [desktopHeader, more]);
  function navigate(name: string) { setMore(false); onNavigate(name); }
  function escape(event: KeyboardEvent) {
    if (event.key === "Escape") { setMore(false); trigger.current?.focus(); }
  }
  if (desktopHeader) return createPortal(
    <div className="workspace-desktop-sections" ref={desktopMenu} onKeyDown={escape}>
      <button type="button" ref={trigger} className="workspace-desktop-trigger" aria-expanded={more}
        aria-controls="desktop-school-sections" onClick={() => setMore(!more)}>
        <LayoutGrid size={19} aria-hidden="true" /> Sections
      </button>
      {more && <nav id="desktop-school-sections" className="workspace-desktop-panel" aria-label="School sections">
        {items.concat(rest).map(section => <button type="button" key={section.name}
          aria-current={current === section.name ? "page" : undefined} onClick={() => navigate(section.name)}>
          <section.icon size={19} aria-hidden="true" />{sectionLabel(section.name)}
        </button>)}
      </nav>}
    </div>, desktopHeader);
  return <nav className="workspace-nav" aria-label="School sections" onKeyDown={escape}>
    <div className="workspace-nav-inner">
      {items.map(section => <button type="button" key={section.name}
        aria-current={current === section.name ? "page" : undefined} onClick={() => navigate(section.name)}>
        <section.icon size={21} aria-hidden="true" /><span>{sectionLabel(section.name)}</span>
      </button>)}
      {!!rest.length && <div className="workspace-more">
        <button type="button" ref={trigger} aria-expanded={more} aria-controls="workspace-more-sections"
          className={rest.some(section => section.name === current) ? "is-current" : ""} onClick={() => setMore(!more)}>
          <MoreHorizontal size={23} aria-hidden="true" /><span>More</span>
        </button>
        {more && <>
          <button type="button" className="workspace-menu-dismiss" aria-label="Close more sections" onClick={() => setMore(false)} />
          <div className="workspace-more-panel" id="workspace-more-sections">
            <strong>More sections</strong>
            {rest.map(section => <button type="button" key={section.name}
              aria-current={current === section.name ? "page" : undefined} onClick={() => navigate(section.name)}>
              <section.icon size={20} aria-hidden="true" /><span>{sectionLabel(section.name)}</span><ChevronRight size={16} aria-hidden="true" />
            </button>)}
          </div>
        </>}
      </div>}
    </div>
  </nav>;
}

export function WorkspaceCards({ sections, onNavigate, title = "School sections" }: {
  sections: WorkspaceSection[]; onNavigate: (name: string) => void; title?: string;
}) {
  return <section className="workspace-sections" aria-label={title}>
    <div className="workspace-section-heading"><h2>{title}</h2><p>Choose a section to get started.</p></div>
    <div className="workspace-card-grid">
      {sections.filter(section => section.name !== "Dashboard").map((section, index) => <button
        type="button" className={`workspace-card tint-${index % 4}`} key={section.name} onClick={() => onNavigate(section.name)}>
        <span className="workspace-card-icon"><section.icon size={27} strokeWidth={1.7} aria-hidden="true" /></span>
        <span className="workspace-card-copy"><strong>{sectionLabel(section.name)}</strong><span>{descriptions[section.name] || "View school information"}</span></span>
        <ChevronRight size={21} className="workspace-card-chevron" aria-hidden="true" />
      </button>)}
    </div>
  </section>;
}
