"use client";

import { useEffect, useState } from "react";
import { ManagementWorkspace } from "./ManagementWorkspace";
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  Bell,
  BookMarked,
  BookOpen,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  FileText,
  GraduationCap,
  LayoutDashboard,
  Library,
  Menu,
  MoreHorizontal,
  Plus,
  Search,
  Settings2,
  ShieldCheck,
  Sparkles,
  Users,
  Wallet,
  X,
  type LucideIcon,
} from "lucide-react";

type Role = "Management" | "Teacher" | "Student";
type Row = { name: string; info: string; status: string; extra: string };
type Item = { label: string; icon: LucideIcon; group?: string };
const menus: Record<Role, Item[]> = {
  Management: [
    { label: "Dashboard", icon: LayoutDashboard },
    { label: "Calendar", icon: CalendarDays },
    { label: "Teachers", icon: Users },
    { label: "Students", icon: GraduationCap },
    { label: "Classes", icon: BookMarked },
    { label: "Subjects & books", icon: BookOpen },
    { label: "Attendance", icon: ClipboardCheck },
    { label: "Library", icon: Library },
    { label: "Branches", icon: Activity },
    { label: "Approval center", icon: ShieldCheck },
    { label: "Fee collection", icon: Wallet, group: "FINANCE" },
    { label: "Expenses", icon: FileText, group: "FINANCE" },
    { label: "Notice board", icon: Bell },
  ],
  Teacher: [
    { label: "Dashboard", icon: LayoutDashboard },
    { label: "My classes", icon: BookMarked },
    { label: "My students", icon: GraduationCap },
    { label: "Attendance", icon: ClipboardCheck },
    { label: "Exam management", icon: FileText },
    { label: "Reports", icon: Activity },
    { label: "Books", icon: Library },
    { label: "Leave requests", icon: CalendarDays },
    { label: "Homework", icon: BookOpen },
    { label: "Request management", icon: ShieldCheck },
    { label: "Calendar", icon: CalendarDays },
    { label: "Notice board", icon: Bell },
    { label: "My profile", icon: Users },
  ],
  Student: [
    { label: "Dashboard", icon: LayoutDashboard },
    { label: "Notice board", icon: Bell },
    { label: "Timetable", icon: CalendarDays },
    { label: "Homework", icon: BookOpen },
    { label: "Books", icon: Library },
    { label: "Leave", icon: FileText },
    { label: "Attendance", icon: ClipboardCheck },
    { label: "Exams", icon: GraduationCap },
    { label: "Academic record", icon: Activity },
    { label: "Fees", icon: Wallet },
    { label: "Calendar", icon: CalendarDays },
    { label: "My profile", icon: Users },
  ],
};

const seed: Record<string, Row[]> = {
  Teachers: [
    {
      name: "Ayesha Khan",
      info: "Mathematics · Class teacher, Year 7 A",
      status: "Active",
      extra: "Joined 12 Aug 2023",
    },
    {
      name: "Omar Siddiqui",
      info: "Science · Year 7 A, Year 8 B",
      status: "Active",
      extra: "Joined 04 Jan 2022",
    },
    {
      name: "Sara Ahmed",
      info: "English · Year 6 A, Year 7 A",
      status: "On leave",
      extra: "Joined 18 Mar 2024",
    },
  ],
  Students: [
    {
      name: "Mariam Ali",
      info: "Year 7 A · Roll 007",
      status: "Active",
      extra: "Guardian: Nadia Ali",
    },
    {
      name: "Hamza Yusuf",
      info: "Year 7 A · Roll 008",
      status: "Active",
      extra: "Guardian: Farah Yusuf",
    },
    {
      name: "Zainab Noor",
      info: "Year 8 B · Roll 003",
      status: "Active",
      extra: "Guardian: Imran Noor",
    },
  ],
  Classes: [
    {
      name: "Year 7 A",
      info: "Class teacher: Ayesha Khan",
      status: "32 students",
      extra: "6 subjects",
    },
    {
      name: "Year 8 B",
      info: "Class teacher: Omar Siddiqui",
      status: "28 students",
      extra: "7 subjects",
    },
    {
      name: "Year 6 A",
      info: "Class teacher: Sara Ahmed",
      status: "30 students",
      extra: "6 subjects",
    },
  ],
  Library: [
    {
      name: "Mathematics for Year 7",
      info: "A. Rahman · ISBN 978-1-234",
      status: "Available",
      extra: "18 of 24 copies",
    },
    {
      name: "The Secret Garden",
      info: "Frances Hodgson Burnett",
      status: "On loan",
      extra: "3 of 12 available",
    },
    {
      name: "General Science 7",
      info: "S. Mahmood · ISBN 978-1-568",
      status: "Available",
      extra: "9 of 12 copies",
    },
  ],
  Attendance: [
    {
      name: "Year 7 A · Today",
      info: "Register completed by Ayesha Khan",
      status: "30 present",
      extra: "1 late · 1 absent",
    },
    {
      name: "Year 8 B · Today",
      info: "Register completed by Omar Siddiqui",
      status: "26 present",
      extra: "2 late · 0 absent",
    },
    {
      name: "Year 6 A · Today",
      info: "Register pending",
      status: "Not started",
      extra: "Due by 09:00",
    },
  ],
  "Fee collection": [
    {
      name: "Year 7 A · November fee",
      info: "32 student vouchers issued",
      status: "24 paid",
      extra: "PKR 192,000 collected",
    },
    {
      name: "Year 8 B · November fee",
      info: "28 student vouchers issued",
      status: "19 paid",
      extra: "PKR 152,000 collected",
    },
  ],
  "Approval center": [
    {
      name: "Leave request · Mariam Ali",
      info: "Year 7 A · 06–07 Nov · Family matter",
      status: "Pending",
      extra: "Submitted today",
    },
    {
      name: "Leave request · Sara Ahmed",
      info: "Teacher · 05 Nov · Medical appointment",
      status: "Pending",
      extra: "Submitted yesterday",
    },
  ],
  "Exam management": [
    {
      name: "Mid-term Mathematics",
      info: "Year 7 A · 12 Nov · Room 204",
      status: "Scheduled",
      extra: "Max marks 100",
    },
    {
      name: "Mid-term Science",
      info: "Year 7 A · 14 Nov · Lab 2",
      status: "Marks entry open",
      extra: "21 of 32 entered",
    },
  ],
  Exams: [
    {
      name: "Autumn Maths Assessment",
      info: "Mathematics · 30 Oct 2026",
      status: "86 / 100 · A",
      extra: "Passed",
    },
    {
      name: "Science Mid-term",
      info: "Science · 14 Nov 2026",
      status: "Upcoming",
      extra: "Room 204",
    },
  ],
  Homework: [
    {
      name: "Fractions practice",
      info: "Mathematics · Ayesha Khan · Due 08 Nov",
      status: "In progress",
      extra: "Submitted · 24 / 32",
    },
    {
      name: "Plant cell diagram",
      info: "Science · Omar Siddiqui · Due 10 Nov",
      status: "Reviewing",
      extra: "Submitted · 18 / 32",
    },
  ],
  Books: [
    {
      name: "Mathematics for Year 7",
      info: "A. Rahman",
      status: "Available",
      extra: "Library · 18 copies",
    },
    {
      name: "The Secret Garden",
      info: "F. H. Burnett",
      status: "Borrowed by you",
      extra: "Return by 12 Nov",
    },
  ],
  "Academic record": [
    {
      name: "Autumn Maths Assessment",
      info: "Mathematics · 30 Oct 2026",
      status: "86 / 100 · A",
      extra: "Teacher: Ayesha Khan",
    },
    {
      name: "Science project",
      info: "Science · 28 Oct 2026",
      status: "92 / 100 · A+",
      extra: "Teacher: Omar Siddiqui",
    },
  ],
  Fees: [
    {
      name: "November 2026 fee voucher",
      info: "Year 7 A · Due 10 Nov",
      status: "Unpaid",
      extra: "PKR 8,000",
    },
    {
      name: "October 2026 fee voucher",
      info: "Paid 06 Oct · Receipt #R-1028",
      status: "Paid",
      extra: "PKR 8,000",
    },
  ],
  Calendar: [
    {
      name: "Parent-teacher meetings",
      info: "07 Nov · Main hall",
      status: "School event",
      extra: "09:00–13:00",
    },
    {
      name: "Mid-term examinations",
      info: "12–18 Nov · Exam rooms",
      status: "Examinations",
      extra: "Year 6–8",
    },
  ],
  Timetable: [
    {
      name: "Mathematics",
      info: "Ayesha Khan · Room 204",
      status: "08:30–09:15",
      extra: "Period 1",
    },
    {
      name: "Science",
      info: "Omar Siddiqui · Lab 2",
      status: "09:20–10:05",
      extra: "Period 2",
    },
    {
      name: "English",
      info: "Sara Ahmed · Room 204",
      status: "10:25–11:10",
      extra: "Period 3",
    },
  ],
  "Notice board": [
    {
      name: "Parent-teacher meetings",
      info: "School office · 07 Nov 2026",
      status: "Published",
      extra: "Visible to all families",
    },
    {
      name: "Sports day schedule",
      info: "Administration · 15 Nov 2026",
      status: "Published",
      extra: "Visible to all school",
    },
  ],
  "Subjects & books": [
    {
      name: "Mathematics",
      info: "Year 7 A · Ayesha Khan",
      status: "Core subject",
      extra: "4 books in library",
    },
    {
      name: "Science",
      info: "Year 7 A · Omar Siddiqui",
      status: "Core subject",
      extra: "3 books in library",
    },
    {
      name: "English",
      info: "Year 7 A · Sara Ahmed",
      status: "Core subject",
      extra: "5 books in library",
    },
  ],
  Branches: [
    {
      name: "Main campus",
      info: "North district · 850 students",
      status: "Active",
      extra: "32 teachers",
    },
    {
      name: "West campus",
      info: "West district · 420 students",
      status: "Active",
      extra: "18 teachers",
    },
  ],
  Expenses: [
    {
      name: "Science laboratory supplies",
      info: "Academic supplies · 02 Nov",
      status: "PKR 18,500",
      extra: "Recorded by admin",
    },
    {
      name: "Building maintenance",
      info: "Facilities · 01 Nov",
      status: "PKR 32,000",
      extra: "Recorded by admin",
    },
  ],
  "My classes": [
    {
      name: "Year 7 A",
      info: "Class teacher · 32 students",
      status: "6 subjects",
      extra: "Next: Mathematics 08:30",
    },
    {
      name: "Year 6 A",
      info: "Mathematics · 30 students",
      status: "1 subject",
      extra: "Next: Mathematics 10:25",
    },
  ],
  "My students": [
    {
      name: "Mariam Ali",
      info: "Year 7 A · Roll 007",
      status: "Present",
      extra: "Attendance 96%",
    },
    {
      name: "Hamza Yusuf",
      info: "Year 7 A · Roll 008",
      status: "Late",
      extra: "Attendance 91%",
    },
    {
      name: "Zainab Noor",
      info: "Year 7 A · Roll 012",
      status: "Absent",
      extra: "Attendance 88%",
    },
  ],
  Reports: [
    {
      name: "Year 7 A · Attendance",
      info: "01–04 Nov 2026",
      status: "94% average",
      extra: "32 students",
    },
    {
      name: "Mathematics · Assessment summary",
      info: "Autumn term",
      status: "78% average",
      extra: "32 students",
    },
  ],
  "Leave requests": [
    {
      name: "Leave request · Sara Ahmed",
      info: "05 Nov · Medical appointment",
      status: "Pending",
      extra: "1 day",
    },
  ],
  Leave: [
    {
      name: "My leave request",
      info: "05 Nov · Family appointment",
      status: "Approved",
      extra: "Reviewed by school office",
    },
  ],
  "Request management": [
    {
      name: "Textbook request · Year 7 A",
      info: "Requested by Ayesha Khan",
      status: "Pending",
      extra: "3 copies · Mathematics",
    },
  ],
  "My profile": [
    {
      name: "Ayesha Khan",
      info: "Teacher · Mathematics · Joined Aug 2023",
      status: "Profile complete",
      extra: "Edit contact details",
    },
  ],
};

const desc: Record<string, string> = {
  Teachers: "Manage your teaching team and staff records.",
  Students: "Student directory, admissions, and family contacts.",
  Classes: "Set up classes, class teachers, and subject assignments.",
  Library: "Books, copies, and current availability in your school library.",
  Attendance: "Daily attendance across the school.",
  "Fee collection": "Set class fees, issue vouchers, and track payments.",
  "Approval center": "Review requests that need a management decision.",
  "Exam management": "Schedule assessments, enter marks, and publish results.",
  Exams: "Your exam schedule and published results.",
  Homework: "Assignments, submissions, feedback, and marks.",
  Books: "Browse the books available to your class.",
  Fees: "Your fee vouchers, payment status, and receipts.",
  Timetable: "Your lessons for today.",
  Calendar: "School dates, events, and milestones.",
  "Academic record": "Marks and feedback shared by your teachers.",
  "Notice board": "Announcements shared with your school community.",
  "My classes": "Classes and subjects assigned to you.",
  "My students": "Students in your classes and their daily status.",
  Reports: "Academic and attendance summaries for your classes.",
  "Leave requests": "Apply for leave and track its approval status.",
  Leave: "Apply for leave and track its approval status.",
  "Subjects & books":
    "Subjects taught across your classes and their reading lists.",
  Branches: "Campuses and school locations.",
  Expenses: "A record of school expenses.",
  "Request management": "Requests from your classes that need follow-up.",
  "My profile": "Your school profile and contact information.",
};

export function SchoolDemo() {
  const [role, setRole] = useState<Role>("Management");
  const [page, setPage] = useState("Dashboard");
  const [rows, setRows] = useState<Record<string, Row[]>>(seed);
  const [search, setSearch] = useState("");
  const [newName, setNewName] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [detail, setDetail] = useState<Row | null>(null);
  const [mobile, setMobile] = useState(false);
  const [toast, setToast] = useState("");
  const [restored, setRestored] = useState(false);
  useEffect(() => {
    try {
      const v = localStorage.getItem("school-pk-demo");
      if (v) setRows({ ...seed, ...JSON.parse(v) });
    } catch {
      /* seed content is enough */
    }
    setRestored(true);
  }, []);
  useEffect(() => {
    if (!restored) return;
    try {
      localStorage.setItem("school-pk-demo", JSON.stringify(rows));
    } catch {
      /* Keep the preview usable when storage is blocked. */
    }
  }, [rows, restored]);
  const items = menus[role];
  const filtered = (rows[page] ?? []).filter((r) =>
    `${r.name} ${r.info} ${r.extra}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  );
  const addable = ![
    "Dashboard",
    "My students",
    "My classes",
    "Reports",
    "Academic record",
    "Timetable",
    "Books",
    "Fees",
    "Exams",
    "Calendar",
    "Attendance",
    "My profile",
  ].includes(page);
  const addLabel =
    (
      {
        Teachers: "Add teacher",
        Students: "Add student",
        Classes: "Create class",
        Library: "Add book",
        "Fee collection": "Create fee plan",
        "Exam management": "Schedule exam",
      } as Record<string, string>
    )[page] ?? `Add ${page.toLowerCase()}`;
  function changeRole(v: Role) {
    setRole(v);
    setPage("Dashboard");
    setMobile(false);
    setSearch("");
  }
  function save() {
    if (!newName.trim()) return;
    const row = {
      name: newName.trim(),
      info: `${page} · Horizon Academy`,
      status: page === "Approval center" ? "Pending" : "Active",
      extra: "Added just now",
    };
    setRows((old) => ({ ...old, [page]: [row, ...(old[page] ?? [])] }));
    setNewName("");
    setShowForm(false);
    flash(`${page} record added`);
  }
  function flash(s: string) {
    setToast(s);
    window.setTimeout(() => setToast(""), 2400);
  }
  function decide(row: Row, status: string) {
    setRows((old) => ({
      ...old,
      [page]: (old[page] ?? []).map((r) =>
        r === row
          ? { ...r, status, extra: `Updated just now · ${r.extra}` }
          : r,
      ),
    }));
    setDetail({ ...row, status });
    flash(`${row.name} · ${status}`);
  }

  if (String(role) === "Management")
    return <ManagementWorkspace onRoleChange={changeRole} />;
  return (
    <div className="shell">
      <aside className={`sidebar ${mobile ? "open" : ""}`}>
        <div className="brand">
          <span className="brandmark">
            <GraduationCap size={20} />
          </span>
          <span>
            <b>Horizon</b>
            <small>School workspace</small>
          </span>
          <button
            className="close-mobile icon"
            onClick={() => setMobile(false)}
          >
            <X size={18} />
          </button>
        </div>
        <button className="school-select">
          <span className="schoolmonogram">H</span>
          <span>
            <b>Horizon Academy</b>
            <small>Main campus</small>
          </span>
          <ChevronDown size={15} />
        </button>
        <div className="caption">WORKSPACE</div>
        <nav>
          {items.map((it, i) => (
            <div key={it.label}>
              {it.group && (i === 0 || items[i - 1]?.group !== it.group) && (
                <div className="caption group-cap">{it.group}</div>
              )}
              <button
                className={`navitem ${page === it.label ? "selected" : ""}`}
                onClick={() => {
                  setPage(it.label);
                  setSearch("");
                  setMobile(false);
                }}
              >
                <it.icon size={18} />
                <span>{it.label}</span>
                {it.label === "Approval center" && (
                  <i className="nav-badge">2</i>
                )}
              </button>
            </div>
          ))}
        </nav>
        <div className="sidebar-foot">
          <div className="preview-card">
            <Sparkles size={17} />
            <b>School PK demo</b>
            <p>Explore the new school experience with sample data.</p>
            <span>FRONTEND PREVIEW</span>
          </div>
          <button className="navitem">
            <Settings2 size={18} />
            <span>Settings</span>
          </button>
          <div className="user-card">
            <span className="avatar">
              {role === "Student" ? "MA" : role === "Teacher" ? "AK" : "SA"}
            </span>
            <span>
              <b>
                {role === "Student"
                  ? "Mariam Ali"
                  : role === "Teacher"
                    ? "Ayesha Khan"
                    : "School Admin"}
              </b>
              <small>{role}</small>
            </span>
            <MoreHorizontal size={18} />
          </div>
        </div>
      </aside>
      {mobile && (
        <button
          className="scrim"
          onClick={() => setMobile(false)}
          aria-label="Close menu"
        />
      )}
      <main className="main">
        <header className="topbar">
          <button className="open-mobile icon" onClick={() => setMobile(true)}>
            <Menu size={20} />
          </button>
          <div className="crumb">
            School PK <ChevronRight size={14} />
            <b>{page}</b>
          </div>
          <div className="top-right">
            <label className="role-switch">
              <span>Preview as</span>
              <select
                value={role}
                onChange={(e) => changeRole(e.target.value as Role)}
                aria-label="Preview as"
              >
                <option>Management</option>
                <option>Teacher</option>
                <option>Student</option>
              </select>
              <ChevronDown size={14} />
            </label>
            <button className="icon notify" aria-label="Notifications">
              <Bell size={18} />
              <i />
            </button>
            <span className="avatar top-avatar">
              {role === "Student" ? "MA" : role === "Teacher" ? "AK" : "SA"}
            </span>
          </div>
        </header>
        <div className="content">
          <div className="pagehead">
            <div>
              <div className="eyebrow">
                {role === "Management"
                  ? "SCHOOL MANAGEMENT"
                  : `${role.toUpperCase()} PORTAL`}{" "}
                <span className="demo-pill">
                  <i /> DEMO DATA
                </span>
              </div>
              <h1>
                {page === "Dashboard"
                  ? `Good morning, ${role === "Management" ? "School Admin" : role === "Teacher" ? "Ayesha" : "Mariam"}`
                  : page}
              </h1>
              <p>
                {page === "Dashboard"
                  ? "Here’s what’s happening at your school today."
                  : (desc[page] ??
                    `Manage ${page.toLowerCase()} for your school.`)}
              </p>
            </div>
            {addable && page !== "Dashboard" && (
              <button className="primary" onClick={() => setShowForm(true)}>
                <Plus size={17} />
                {addLabel}
              </button>
            )}
          </div>
          {page === "Dashboard" ? (
            <Dashboard role={role} open={(p) => setPage(p)} />
          ) : (
            <>
              {page === "Library" && (
                <div className="library-banner">
                  <span className="library-icon">
                    <Library size={20} />
                  </span>
                  <div>
                    <b>School library</b>
                    <small>148 titles · 620 total copies</small>
                  </div>
                  <span>
                    <b>94</b>
                    <small>Available</small>
                  </span>
                  <span>
                    <b>38</b>
                    <small>Borrowed</small>
                  </span>
                </div>
              )}
              {page === "Attendance" && (
                <div className="register-banner">
                  <span>
                    <i /> Today’s register <b>Tuesday, 4 November</b>
                  </span>
                  <button
                    className="primary compact"
                    onClick={() => flash("Attendance register saved")}
                  >
                    <Check size={15} /> Save register
                  </button>
                </div>
              )}
              <div className="toolbar">
                <span>
                  {filtered.length}{" "}
                  {filtered.length === 1 ? "record" : "records"}
                </span>
                <label className="searchbox">
                  <Search size={16} />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={`Search ${page.toLowerCase()}...`}
                  />
                  <kbd>⌘ K</kbd>
                </label>
                <button className="icon toolbar-icon">
                  <Settings2 size={17} />
                </button>
              </div>
              <section className="table">
                <div className="tablehead">
                  <span>
                    {page === "Library" || page === "Books"
                      ? "BOOK / TITLE"
                      : "NAME / DETAILS"}
                  </span>
                  <span>ADDITIONAL DETAILS</span>
                  <span>STATUS</span>
                  <span />
                </div>
                {filtered.length ? (
                  filtered.map((r, i) => (
                    <button
                      className="row"
                      key={`${r.name}-${i}`}
                      onClick={() => setDetail(r)}
                    >
                      <span className="row-title">
                        <span className="row-icon">
                          {page.includes("Book") || page === "Library" ? (
                            <BookOpen size={17} />
                          ) : page.includes("Fee") || page === "Fees" ? (
                            <Wallet size={17} />
                          ) : page.includes("Exam") || page === "Exams" ? (
                            <GraduationCap size={17} />
                          ) : (
                            <FileText size={17} />
                          )}
                        </span>
                        <span>
                          <b>{r.name}</b>
                          <small>{r.info}</small>
                        </span>
                      </span>
                      <span className="extra">{r.extra}</span>
                      <span>
                        <Status text={r.status} />
                      </span>
                      <span className="more">
                        <MoreHorizontal size={19} />
                      </span>
                    </button>
                  ))
                ) : (
                  <div className="empty">
                    <BookOpen size={25} />
                    <b>No matching records</b>
                    <span>Try another search or add a new record.</span>
                  </div>
                )}
              </section>
              <div className="tablefoot">
                <span>
                  Showing {filtered.length} of {filtered.length} records
                </span>
                <div>
                  <button>‹</button>
                  <b>1</b>
                  <button>›</button>
                </div>
              </div>
            </>
          )}
          <footer className="footer">
            <span>Horizon Academy · School PK</span>
            <span>
              <i /> Interactive frontend demo <em /> No backend connection
            </span>
          </footer>
        </div>
      </main>
      {showForm && (
        <div
          className="overlay"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setShowForm(false);
          }}
        >
          <form
            className="dialog"
            onSubmit={(e) => {
              e.preventDefault();
              save();
            }}
          >
            <div className="dialog-head">
              <div>
                <span className="eyebrow">{page.toUpperCase()}</span>
                <h2>{addLabel}</h2>
              </div>
              <button
                type="button"
                className="icon"
                onClick={() => setShowForm(false)}
              >
                <X size={18} />
              </button>
            </div>
            <label className="field">
              Name or title
              <input
                required
                autoFocus
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder={`Enter ${page.toLowerCase()} name`}
              />
            </label>
            <label className="field">
              Details
              <input placeholder="Class, subject, or description" />
            </label>
            <div className="dialog-hint">
              <Sparkles size={15} /> Saved in this browser for the demo.
            </div>
            <div className="dialog-actions">
              <button
                type="button"
                className="secondary"
                onClick={() => setShowForm(false)}
              >
                Cancel
              </button>
              <button className="primary">
                <Plus size={16} /> Create record
              </button>
            </div>
          </form>
        </div>
      )}
      {detail && (
        <div
          className="overlay"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setDetail(null);
          }}
        >
          <section className="detail">
            <div className="detail-top">
              <button className="icon" onClick={() => setDetail(null)}>
                <X size={19} />
              </button>
              <MoreHorizontal size={19} />
            </div>
            <div className="detail-ident">
              <span className="detail-symbol">
                <FileText size={22} />
              </span>
              <div>
                <Status text={detail.status} />
                <h2>{detail.name}</h2>
                <p>{detail.info}</p>
              </div>
            </div>
            <div className="detail-info">
              <span>RECORD DETAILS</span>
              <p>
                <small>Status</small>
                <b>{detail.status}</b>
              </p>
              <p>
                <small>Additional information</small>
                <b>{detail.extra}</b>
              </p>
              <p>
                <small>School</small>
                <b>Horizon Academy</b>
              </p>
            </div>
            {["Approval center", "Leave requests"].includes(page) ? (
              <div className="detail-actions">
                <button
                  className="secondary"
                  onClick={() => decide(detail, "Declined")}
                >
                  Decline
                </button>
                <button
                  className="primary"
                  onClick={() => decide(detail, "Approved")}
                >
                  <Check size={16} /> Approve request
                </button>
              </div>
            ) : ["Fees", "Fee collection"].includes(page) ? (
              <div className="detail-actions">
                <button
                  className="primary"
                  onClick={() => decide(detail, "Paid")}
                >
                  <Check size={16} /> Record payment
                </button>
              </div>
            ) : (
              <div className="detail-hint">
                <ShieldCheck size={17} /> Demo changes are saved in this browser
                only.
              </div>
            )}
          </section>
        </div>
      )}
      {toast && (
        <div className="toast">
          <CheckCircle2 size={18} />
          {toast}
          <button onClick={() => setToast("")}>
            <X size={15} />
          </button>
        </div>
      )}
    </div>
  );
}

function Status({ text }: { text: string }) {
  const x = text.toLowerCase();
  const c = /active|available|paid|approved|present|passed|published/.test(x)
    ? "green"
    : /pending|scheduled|review|progress|loan|unpaid|late|upcoming/.test(x)
      ? "amber"
      : /declined|absent/.test(x)
        ? "red"
        : "blue";
  return (
    <span className={`status ${c}`}>
      <i />
      {text}
    </span>
  );
}

function Dashboard({
  role,
  open,
}: {
  role: Role;
  open: (page: string) => void;
}) {
  const stats: [string, string, string, LucideIcon, string][] =
    role === "Management"
      ? [
          [
            "Total students",
            "1,248",
            "+4.8% this term",
            GraduationCap,
            "purple",
          ],
          ["Teaching staff", "86", "Across 3 campuses", Users, "blue"],
          [
            "Today’s attendance",
            "94.2%",
            "1,176 of 1,248 present",
            ClipboardCheck,
            "green",
          ],
          [
            "Fees collected",
            "PKR 520k",
            "November · 68% paid",
            Wallet,
            "amber",
          ],
        ]
      : role === "Teacher"
        ? [
            ["My classes", "3", "Across 2 year groups", BookMarked, "purple"],
            ["My students", "90", "In your classes", GraduationCap, "blue"],
            [
              "Registers today",
              "2 / 3",
              "One still to complete",
              ClipboardCheck,
              "green",
            ],
            ["To review", "12", "Homework submissions", BookOpen, "amber"],
          ]
        : [
            [
              "Attendance",
              "96%",
              "You’re doing great",
              ClipboardCheck,
              "green",
            ],
            [
              "Next class",
              "08:30",
              "Mathematics · Room 204",
              CalendarDays,
              "blue",
            ],
            [
              "Homework due",
              "2",
              "Next: Fractions · 08 Nov",
              BookOpen,
              "purple",
            ],
            [
              "Latest result",
              "86 / 100",
              "Mathematics · Grade A",
              GraduationCap,
              "amber",
            ],
          ];
  const quick: [string, string, LucideIcon][] =
    role === "Management"
      ? [
          ["Attendance", "Complete today’s registers", ClipboardCheck],
          ["Approval center", "2 requests waiting", ShieldCheck],
          ["Fee collection", "Review November payments", Wallet],
        ]
      : role === "Teacher"
        ? [
            ["Attendance", "Submit today’s register", ClipboardCheck],
            ["Homework", "Review student work", BookOpen],
            ["Exam management", "Enter assessment marks", FileText],
          ]
        : [
            ["Homework", "Continue your assignments", BookOpen],
            ["Exams", "Check your exam schedule", GraduationCap],
            ["Fees", "View your November voucher", Wallet],
          ];
  return (
    <>
      <section className="welcome">
        <span className="welcome-icon">
          <Sparkles size={17} />
        </span>
        <div>
          <span className="eyebrow">TUESDAY, 4 NOVEMBER 2026</span>
          <h2>
            {role === "Management"
              ? "Your school is in good shape."
              : role === "Teacher"
                ? "Ready for a great day of teaching?"
                : "A new day to learn something."}
          </h2>
          <p>
            {role === "Management"
              ? "Attendance is looking strong. There are 2 requests waiting for your review."
              : role === "Teacher"
                ? "You have 3 classes today and 12 homework submissions to review."
                : "You have three lessons and two assignments on your schedule today."}
          </p>
          <button
            onClick={() =>
              open(
                role === "Management"
                  ? "Approval center"
                  : role === "Teacher"
                    ? "Homework"
                    : "Timetable",
              )
            }
          >
            {role === "Management"
              ? "Review requests"
              : role === "Teacher"
                ? "Review homework"
                : "View today’s schedule"}
            <ArrowRight size={15} />
          </button>
        </div>
        <div className="welcome-art">
          <span>
            <GraduationCap size={34} />
          </span>
          <i />
          <i />
        </div>
      </section>
      <div className="section-title">
        <div>
          <h2>School at a glance</h2>
          <p>A quick summary for today</p>
        </div>
        <button>
          <CalendarDays size={15} /> This month <ChevronDown size={14} />
        </button>
      </div>
      <section className="stats">
        {stats.map(([label, value, note, Icon, tone]) => (
          <article className="stat" key={label}>
            <span className={`stat-icon ${tone}`}>
              <Icon size={19} />
            </span>
            <small>{label}</small>
            <b>{value}</b>
            <span className="stat-note">
              <i />
              {note}
            </span>
            <button
              aria-label={`View ${label}`}
              onClick={() =>
                open(
                  label.toLowerCase().includes("fee")
                    ? "Fee collection"
                    : label.toLowerCase().includes("attendance") ||
                        label.toLowerCase().includes("register")
                      ? "Attendance"
                      : label.toLowerCase().includes("class")
                        ? "My classes"
                        : "Students",
                )
              }
            >
              <ArrowUpRight size={16} />
            </button>
          </article>
        ))}
      </section>
      <div className="dash-grid">
        <section className="dash-card">
          <div className="card-head">
            <div>
              <h3>
                {role === "Management"
                  ? "School attendance"
                  : role === "Teacher"
                    ? "Today’s classes"
                    : "Today’s timetable"}
              </h3>
              <p>
                {role === "Student"
                  ? "Tuesday · Year 7 A"
                  : role === "Teacher"
                    ? "Your teaching schedule"
                    : "Daily register summary"}
              </p>
            </div>
            <button
              onClick={() =>
                open(role === "Student" ? "Timetable" : "Attendance")
              }
            >
              View details <ArrowRight size={14} />
            </button>
          </div>
          {role === "Management" ? (
            <>
              <div className="chart-total">
                <b>94.2%</b>
                <span>↑ 2.4% from last week</span>
              </div>
              <div className="bars">
                {[
                  ["Mon", 78],
                  ["Tue", 92],
                  ["Wed", 86],
                  ["Thu", 96],
                  ["Fri", 89],
                  ["Sat", 62],
                  ["Sun", 28],
                ].map(([d, v]) => (
                  <div key={d}>
                    <i style={{ height: `${v}%` }} />
                    <small>{d}</small>
                  </div>
                ))}
              </div>
              <div className="chart-foot">
                <span>
                  <i /> Present
                </span>
                <span>Updated today at 08:42</span>
              </div>
            </>
          ) : (
            <div className="schedule">
              {(role === "Student"
                ? seed.Timetable.slice(0, 3)
                : [
                    {
                      name: "Mathematics · Year 7 A",
                      info: "Room 204 · 32 students",
                      status: "08:30–09:15",
                      extra: "",
                    },
                    {
                      name: "Science · Year 7 A",
                      info: "Laboratory 2 · 32 students",
                      status: "09:20–10:05",
                      extra: "",
                    },
                    {
                      name: "Mathematics · Year 6 A",
                      info: "Room 108 · 30 students",
                      status: "10:25–11:10",
                      extra: "",
                    },
                  ]
              ).map((r, i) => (
                <div key={r.name}>
                  <i className={`schedule-dot d${i}`} />
                  <span>
                    <b>{r.name}</b>
                    <small>{r.info}</small>
                  </span>
                  <small>{r.status}</small>
                </div>
              ))}
            </div>
          )}
        </section>
        <section className="dash-card quick-card">
          <div className="card-head">
            <div>
              <h3>Quick actions</h3>
              <p>Jump back into your work</p>
            </div>
            <Sparkles size={16} />
          </div>
          <div className="quick-list">
            {quick.map(([label, hint, Icon]) => (
              <button key={label} onClick={() => open(label)}>
                <span>
                  <Icon size={18} />
                </span>
                <span>
                  <b>{label}</b>
                  <small>{hint}</small>
                </span>
                <ArrowRight size={16} />
              </button>
            ))}
          </div>
          <div className="upcoming">
            <CalendarDays size={17} />
            <span>
              <small>COMING UP</small>
              <b>
                {role === "Student"
                  ? "Mid-term exams · 12 Nov"
                  : "Parent-teacher meetings · 07 Nov"}
              </b>
            </span>
            <ArrowUpRight size={15} />
          </div>
        </section>
      </div>
      <div className="note">
        <Activity size={17} />
        <span>
          <b>
            {role === "Student"
              ? "Your progress is on track"
              : role === "Teacher"
                ? "Your classes are on track"
                : "Everything’s moving along"}
            <small>
              Sample data is provided to explore the School PK interface.
            </small>
          </b>
          <i>UPDATED JUST NOW</i>
        </span>
      </div>
    </>
  );
}
