"use client";

import { ChevronRight, type LucideIcon } from "lucide-react";

// Every role moves between sections with home-page cards and a Back button;
// there is no tab bar.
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
  "Student remarks": "Enter teachers' remarks class by class",
  Accounts: "Parent, teacher and staff logins",
  "My profile": "Your details and contact information", Library: "Books, loans and returns",
  Books: "School books and reading lists",
  Expenses: "School expenses and costs", Exams: "Exam schedules and results",
  Reports: "Class attendance reports", "Request management": "Requests and decisions",
  Timetable: "Your weekly lessons", Fees: "Vouchers and recorded payments", Leave: "Leave requests and decisions",
  Report: "Published report and teacher remarks", Results: "Published results and report cards", Notices: "School announcements and updates",
};
export const sectionLabel = (name: string) => labels[name] || name;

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
