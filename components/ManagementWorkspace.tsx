"use client";
import {
  Badge,
  AttendanceMark,
  AttendanceLegend,
  attendanceLabels,
} from "./SchoolBadge";
export { Badge } from "./SchoolBadge";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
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
  ClipboardCheck,
  Download,
  FileText,
  GraduationCap,
  LayoutDashboard,
  Library,
  Plus,
  Printer,
  Search,
  ShieldCheck,
  Users,
  Wallet,
  X,
  CircleHelp,
  LogOut,
} from "lucide-react";
import * as M from "@/lib/management";
import { DashboardCharts, SchoolRecords, ExpenseChart } from "./SchoolVisuals";
import { ClassDetail, BranchDetail } from "./SchoolDetails";
import { bookCover } from "@/lib/library-catalog";
import { ResultCardsWorkspace } from "./ResultCards";
import { roleLabel, type LoginRole } from "./LoginScreen";
import { schoolStorage as schoolRecords } from "@/lib/hosted-client";
import { RequirementsWorkspace } from "./RequirementsWorkspace";
import * as A from "@/lib/academic";
const KEY = "school-pk-management-v1";
const pages = [
  { name: "Dashboard", icon: LayoutDashboard },
  { name: "Calendar", icon: CalendarDays },
  { name: "Teachers", icon: Users },
  { name: "Students", icon: GraduationCap },
  { name: "Classes", icon: BookMarked },
  { name: "Attendance", icon: ClipboardCheck },
  { name: "Approval center", icon: ShieldCheck },
  { name: "Notice board", icon: Bell },
  { name: "Fee collection", icon: Wallet },
  { name: "Result cards", icon: BookMarked },
  { name: "Exams", icon: FileText },
  { name: "Library", icon: Library },
  { name: "Branches", icon: GraduationCap },
  { name: "Expenses", icon: Activity },
];
type ViewRow = {
  id: string;
  name: string;
  info: string;
  extra: string;
  status: string;
  fields: [string, string][];
};
type Target = {
  page: string;
  id?: string;
  classId?: string;
  branchId?: string;
};
type Commit = (
  fn: (d: M.ManagementData) => M.ManagementData,
  message: string,
) => boolean;
const descriptions: Record<string, string> = {
  Requirements: "Review platform deliverables and release acceptance criteria.",
  Dashboard: "Your school’s records, payments and priorities in one place.",
  Calendar: "School events and dates, in chronological order.",
  Teachers: "Teaching staff, campus assignments and contact details.",
  Students: "Admissions, class placement and guardian contacts.",
  "Result cards":
    "Published subject results, student report cards and PDF downloads.",
  Exams: "Review examination papers and publish completed results.",
  Classes: "Class teachers and enrolment across your campuses.",
  "Subjects & books": "Subjects, assigned teachers and reading lists.",
  Attendance: "Mark and save a dated register for each class.",
  Library: "Track copies, student loans and book returns.",
  Branches: "Manage campus locations and see their actual enrolment.",
  "Approval center": "Review pending leave and school requests.",
  "Fee collection": "Issue monthly student vouchers and record payments.",
  Expenses: "Dated expenses with campus, category and notes.",
  "Notice board": "Write announcements and choose when to publish them.",
};
const addLabels: Record<string, string> = {
  Calendar: "Add event",
  Teachers: "Add teacher",
  Students: "Admit student",
  Classes: "Create class",
  "Subjects & books": "Assign subject",
  Library: "Add book",
  Branches: "Add branch",
  "Approval center": "Add request",
  "Fee collection": "Issue fee vouchers",
  Expenses: "Record expense",
  "Notice board": "Write notice",
};
const getSlug = (name: string) =>
  name.toLowerCase().replaceAll(" & ", "-").replaceAll(" ", "-");
function download(name: string, body: string, type: string) {
  const u = URL.createObjectURL(new Blob([body], { type })),
    a = document.createElement("a");
  a.href = u;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(u), 1000);
}
function csv(name: string, rows: (string | number)[][]) {
  download(
    name + ".csv",
    "\uFEFF" +
      rows
        .map((r) =>
          r
            .map(
              (v) =>
                '"' +
                (
                  (typeof v === "string" && /^[=+@\-\t\r]/.test(v) ? "'" : "") +
                  String(v)
                ).replaceAll('"', '""') +
                '"',
            )
            .join(","),
        )
        .join("\r\n"),
    "text/csv;charset=utf-8",
  );
}
export function Modal({
  title,
  children,
  onClose,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    el?.showModal();
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      el?.close();
      document.body.style.overflow = old;
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className="management-dialog"
      aria-labelledby="management-dialog-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="dialog-head">
        <h2 id="management-dialog-title">{title}</h2>
        <button
          type="button"
          className="icon"
          aria-label="Close dialog"
          onClick={onClose}
        >
          <X size={20} />
        </button>
      </div>
      {children}
    </dialog>
  );
}
function ErrorMessage({ text }: { text: string }) {
  return text ? (
    <p className="management-error" role="alert">
      {text}
    </p>
  ) : null;
}
function Empty({ text }: { text: string }) {
  return (
    <div className="empty">
      <BookOpen size={25} />
      <b>No records to show</b>
      <span>{text}</span>
    </div>
  );
}
function rowsFor(d: M.ManagementData, page: string, campus: string): ViewRow[] {
  const s = M.scope(d, campus),
    branch = (id: string) =>
      d.branches.find((b) => b.id === id)?.name || "Unassigned",
    cl = (id: string) =>
      d.classes.find((c) => c.id === id)?.name || "Unassigned",
    teacher = (id: string) =>
      d.teachers.find((t) => t.id === id)?.name || "Not assigned",
    student = (id: string) =>
      d.students.find((s) => s.id === id)?.name || "Unknown student";
  if (page === "Teachers")
    return s.teachers.map((t) => ({
      id: t.id,
      name: t.name,
      info: `${t.subject} · ${branch(t.branchId)}`,
      extra: t.email || t.phone,
      status: t.status,
      fields: [
        ["Campus", branch(t.branchId)],
        ["Subject", t.subject],
        ["Phone", t.phone || "Not provided"],
        ["Email", t.email || "Not provided"],
        ["Note", t.note || "—"],
      ],
    }));
  if (page === "Students")
    return s.students.map((t) => ({
      id: t.id,
      name: t.name,
      info: `${cl(t.classId)} · Roll ${t.roll}`,
      extra: `Guardian: ${t.guardian}`,
      status: t.status,
      fields: [
        ["Class", cl(t.classId)],
        ["Roll number", t.roll],
        ["Guardian", t.guardian],
        ["Guardian phone", t.phone],
        ["School email", t.email || "Not provided"],
        ["Note", t.note || "—"],
      ],
    }));
  if (page === "Classes")
    return s.classes.map((c) => ({
      id: c.id,
      name: c.name,
      info: branch(c.branchId),
      extra: `${d.subjects.filter((s) => s.classId === c.id).length} subjects`,
      status: `${d.students.filter((s) => s.classId === c.id && s.status === "Active").length} students`,
      fields: [
        ["Campus", branch(c.branchId)],
        ["Class teacher", teacher(c.teacherId)],
        [
          "Active students",
          String(
            d.students.filter(
              (s) => s.classId === c.id && s.status === "Active",
            ).length,
          ),
        ],
        [
          "Assigned subjects",
          d.subjects
            .filter((s) => s.classId === c.id)
            .map((s) => s.name)
            .join(", ") || "None yet",
        ],
      ],
    }));
  if (page === "Subjects & books")
    return d.subjects
      .filter((r) => s.classes.some((c) => c.id === r.classId))
      .map((r) => ({
        id: r.id,
        name: r.name,
        info: `${cl(r.classId)} · ${teacher(r.teacherId)}`,
        extra: r.books || "No reading list",
        status: "Assigned",
        fields: [
          ["Class", cl(r.classId)],
          ["Teacher", teacher(r.teacherId)],
          ["Reading list", r.books || "Not provided"],
        ],
      }));
  if (page === "Branches")
    return d.branches
      .filter((b) => !campus || b.id === campus)
      .map((b) => ({
        id: b.id,
        name: b.name,
        info: b.address,
        extra: `${d.teachers.filter((t) => t.branchId === b.id && t.status === "Active").length} active teachers`,
        status: `${M.scope(d, b.id).students.filter((s) => s.status === "Active").length} students`,
        fields: [
          ["Address", b.address],
          [
            "Classes",
            String(d.classes.filter((c) => c.branchId === b.id).length),
          ],
          ["Campus status", b.active ? "Active" : "Inactive"],
        ],
      }));
  if (page === "Fee collection")
    return s.fees.map((f) => ({
      id: f.id,
      name: student(f.studentId),
      info: `${f.month} · ${cl(d.students.find((s) => s.id === f.studentId)?.classId || "")}`,
      extra: `${M.currency(f.amount)} · balance ${M.currency(M.balance(f))}`,
      status:
        M.balance(f) === 0 ? "Paid" : M.paid(f) > 0 ? "Part paid" : "Unpaid",
      fields: [
        ["Month", f.month],
        ["Student", student(f.studentId)],
        ["Fee amount", M.currency(f.amount)],
        ["Collected", M.currency(M.paid(f))],
        ["Balance due", M.currency(M.balance(f))],
      ],
    }));
  if (page === "Expenses")
    return s.expenses.map((e) => ({
      id: e.id,
      name: e.name,
      info: `${e.category} · ${M.dateLabel(e.date)}`,
      extra: branch(e.branchId),
      status: M.currency(e.amount),
      fields: [
        ["Campus", branch(e.branchId)],
        ["Category", e.category],
        ["Date", M.dateLabel(e.date)],
        ["Amount", M.currency(e.amount)],
        ["Note", e.note || "—"],
      ],
    }));
  if (page === "Approval center")
    return s.requests.map((r) => ({
      id: r.id,
      name: `${r.name} · ${r.person}`,
      info: `${M.dateLabel(r.from)} – ${M.dateLabel(r.to)}`,
      extra: branch(r.branchId),
      status: r.status,
      fields: [
        ["Applicant", r.person],
        ["Campus", branch(r.branchId)],
        ["From", M.dateLabel(r.from)],
        ["To", M.dateLabel(r.to)],
        ["Reason", r.reason],
        ["Decision note", r.decisionNote || "—"],
        ...(r.decidedOn
          ? [["Reviewed", M.dateLabel(r.decidedOn)] as [string, string]]
          : []),
      ],
    }));
  if (page === "Library")
    return d.books.map((b) => ({
      id: b.id,
      name: b.title,
      info: b.author,
      extra: `${M.availableCopies(d, b.id)} of ${b.copies} copies available`,
      status: M.availableCopies(d, b.id) > 0 ? "Available" : "No copies",
      fields: [
        ["Category", b.category || "School collection"],
        ["Shelf", b.shelf || "Not assigned"],
        ["Author", b.author],
        ["ISBN", b.isbn || "Not provided"],
        ["Total copies", String(b.copies)],
        ["Available", String(M.availableCopies(d, b.id))],
      ],
    }));
  if (page === "Notice board")
    return d.notices.map((n) => ({
      id: n.id,
      name: n.title,
      info: `${n.audience} · ${M.dateLabel(n.date)}`,
      extra: n.content,
      status: n.status,
      fields: [
        ["Audience", n.audience],
        ["Date", M.dateLabel(n.date)],
        ["Content", n.content],
      ],
    }));
  if (page === "Calendar")
    return [...d.events]
      .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))
      .map((e) => ({
        id: e.id,
        name: e.title,
        info: `${M.dateLabel(e.date)} · ${e.time}`,
        extra: e.location,
        status: e.date < M.today() ? "Past event" : "Scheduled",
        fields: [
          ["Date", M.dateLabel(e.date)],
          ["Time", e.time],
          ["Location", e.location],
          ["Notes", e.note || "—"],
        ],
      }));
  return [];
}
export function ManagementWorkspace({
  role = "Management",
  demo = false,
  onSettings,
  onLogout,
}: {
  role?: "Management" | "IT";
  demo?: boolean;
  onSettings: () => void;
  onRoleChange: (r: LoginRole) => void;
  onLogout: () => void;
}) {
  const rolePages = useMemo(() => role === "IT"
    ? pages.filter((p) => ["Dashboard", "Teachers", "Students", "Attendance", "Approval center"].includes(p.name))
    : pages, [role]);
  const rolePrefix = role.toLowerCase();
  const [data, setData] = useState<M.ManagementData | null>(null),
    [page, setPage] = useState("Dashboard"),
    [resultStudentId, setResultStudentId] = useState(""),
    [campus, setCampus] = useState(""),
    [search, setSearch] = useState(""),
    [filter, setFilter] = useState("All"),
    [form, setForm] = useState<Target | null>(null),
    [detail, setDetail] = useState<string | null>(null),
    [error, setError] = useState(""),
    [loadError, setLoadError] = useState(""),
    [toast, setToast] = useState(""),
    [campusPanel, setCampusPanel] = useState(false),
    [help, setHelp] = useState(false);
  useEffect(() => {
    try {
      const raw = schoolRecords.getItem(KEY);
      let next: M.ManagementData;
      if (raw) {
        next = JSON.parse(raw);
        if (
          next.version !== 1 ||
          ![
            "branches",
            "teachers",
            "classes",
            "students",
            "fees",
            "registers",
            "books",
            "loans",
            "requests",
            "notices",
            "events",
            "subjects",
            "expenses",
          ].every((k) =>
            Array.isArray((next as unknown as Record<string, unknown>)[k]),
          )
        )
          throw Error(
            "Saved management data could not be read. Your data has been left untouched.",
          );
      } else throw Error("School records have not loaded from Supabase.");
      setData(next);
    } catch (e) {
      setLoadError(
        e instanceof Error ? e.message : "Browser storage is unavailable.",
      );
    }
    function hash() {
      const value = window.location.hash.slice(1).replace(new RegExp(`^${rolePrefix}/`), "");
      if (value === "management-main") return;
      const [slug, q] = value.split("?");
      setPage(
        slug === "subjects-books" && role !== "IT"
          ? "Classes"
          : slug === "result-cards" && role === "Management"
            ? "Result cards"
          : rolePages.find((p) => getSlug(p.name) === slug)?.name || "Dashboard",
      );
      setCampus(new URLSearchParams(q).get("campus") || "");
      setResultStudentId(new URLSearchParams(q).get("student") || "");
      setSearch("");
      setFilter("All");
      setDetail(new URLSearchParams(q).get("record"));
      setForm(null);
      setError("");
      window.scrollTo({ top: 0, behavior: "instant" });
    }
    hash();
    function shared(e: StorageEvent) {
      if (e.key !== KEY || !e.newValue) return;
      try {
        const next = JSON.parse(e.newValue) as M.ManagementData;
        if (
          next.version !== 1 ||
          !Array.isArray(next.students) ||
          !Array.isArray(next.registers)
        )
          throw Error("Invalid shared records");
        setData(next);
        setLoadError("");
      } catch {
        setLoadError(
          "Updated school data could not be read. Existing records were left untouched.",
        );
      }
    }
    window.addEventListener("hashchange", hash);
    window.addEventListener("storage", shared);
    const synced = (e: Event) => setData((e as CustomEvent<M.ManagementData>).detail);
    const saved = (e: Event) => setToast((e as CustomEvent<string>).detail);
    window.addEventListener("school-snapshot", synced);
    window.addEventListener("school-saved", saved);
    return () => {
      window.removeEventListener("school-snapshot", synced);
      window.removeEventListener("school-saved", saved);
      window.removeEventListener("hashchange", hash);
      window.removeEventListener("storage", shared);
    };
  }, [role, rolePages, rolePrefix]);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 4000);
    return () => clearTimeout(timer);
  }, [toast]);
  function commit(
    fn: (d: M.ManagementData) => M.ManagementData,
    message: string,
  ) {
    try {
      if (!data) return false;
      const raw = schoolRecords.getItem(KEY),
        latest = raw ? (JSON.parse(raw) as M.ManagementData) : data;
      const next = fn(latest);
      schoolRecords.setItem(KEY, JSON.stringify(next), message);
      setData(next);
      setError("");
      return true;
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Could not save. Browser storage may be full.",
      );
      return false;
    }
  }
  function go(p: string, branch = campus) {
    if (!rolePages.some((item) => item.name === p)) return;
    window.location.hash = `${rolePrefix}/${getSlug(p)}${branch ? `?campus=${encodeURIComponent(branch)}` : ""}`;
    setPage(p);
    setCampus(branch);
    setSearch("");
    setFilter("All");
    setDetail(null);
    setForm(null);
    setError("");
  }
  function openRecord(id: string, p = page, branch = campus) {
    if (p === "Classes" || p === "Branches") {
      const q = new URLSearchParams();
      if (branch) q.set("campus", branch);
      q.set("record", id);
      if (!rolePages.some((item) => item.name === p)) return;
      window.location.hash = `${rolePrefix}/${getSlug(p)}?${q}`;
      setPage(p);
      setCampus(branch);
      setDetail(id);
    } else setDetail(id);
    setError("");
  }
  function open(t: Target) {
    if (t.page === "Result cards") {
      const q = new URLSearchParams();
      if (campus) q.set("campus", campus);
      if (t.id) q.set("student", t.id);
      if (role !== "Management") return;
      window.location.hash = `management/result-cards?${q}`;
      return;
    }

    if (page !== "Classes" && page !== "Branches") setDetail(null);
    setError("");
    setForm(t);
  }
  const rows = data ? rowsFor(data, page, campus) : [],
    filtered = rows.filter(
      (r) =>
        `${r.name} ${r.info} ${r.extra} ${r.fields.map((f) => f[1]).join(" ")}`
          .toLowerCase()
          .includes(search.toLowerCase()) &&
        (filter === "All" || r.status === filter),
    ),
    selected = rows.find((r) => r.id === detail);
  const detailPage = !!selected && ["Classes", "Branches"].includes(page);
  return (
    <div className="shell management">
      <a className="management-skip" href="#management-main">
        Skip to content
      </a>
      <main className="main" id="management-main">
        <header className="topbar">
          <button className="management-brand" onClick={() => go("Dashboard")} aria-label="Go to dashboard">
            <span className="brandmark"><GraduationCap size={21} /></span>
            <span><b>Tauheed School</b><small>{page}</small></span>
          </button>
          <div className="top-right">
            <label className="management-campus">
              <span>Campus</span>
              <select aria-label="Campus" value={campus} onChange={e => go(page, e.target.value)}>
                <option value="">All campuses</option>
                {data?.branches.map(b => <option value={b.id} key={b.id}>{b.name}</option>)}
              </select>
            </label>
            <button className="icon management-guide-button" aria-label="Workspace guide" onClick={() => setHelp(true)}>
              <CircleHelp size={18} />
            </button>
            {!demo && <button className="icon" aria-label="Account settings" title="Account settings" onClick={onSettings}><Users size={18} /></button>}
            <span className="demo-pill">{roleLabel(role)}</span>
            <button
              className="icon notify"
              aria-label="Open notices"
              onClick={() => go("Notice board")}
            >
              <Bell size={18} />
            </button>
            <button
              className="icon"
              aria-label="Sign out"
              title="Sign out"
              onClick={onLogout}
            >
              <LogOut size={18} />
            </button>
          </div>
        </header>
        <div className="content">
          {page !== "Dashboard" && (
            <button className="management-back" onClick={() => go("Dashboard")}>
              <ArrowRight size={16} /> School modules
            </button>
          )}
          {!detailPage && (
            <>
              <div className="pagehead">
                <div>
                  <div className="eyebrow">
                    {role === "Management" ? "SCHOOL MANAGEMENT" : `${role.toUpperCase()} WORKSPACE`}
                    <span className="demo-pill">{demo ? "Demo workspace" : "Live workspace"}</span>
                  </div>
                  <h1>
                    {page === "Dashboard" ? "Your school at a glance" : page}
                  </h1>
                  <p>{descriptions[page]}</p>
                </div>
                {role === "Management" && (page === "Dashboard" || page === "Classes") &&
                  <button className="secondary" onClick={() => setCampusPanel(true)}>Manage campuses</button>}
                {addLabels[page] && data && (
                  <button className="primary" onClick={() => open({ page })}>
                    <Plus size={17} />
                    {addLabels[page]}
                  </button>
                )}
              </div>
            </>
          )}
          {!form && !selected && <ErrorMessage text={error} />}
          {loadError ? (
            <div className="management-error" role="alert">
              {loadError}
            </div>
          ) : !data ? (
            <p role="status">Loading saved school records…</p>
          ) : detailPage && selected ? (
            page === "Classes" ? (
              <ClassDetail
                key={selected.id}
                data={data}
                id={selected.id}
                onBack={() => go("Classes")}
                onAction={open}
              />
            ) : (
              <BranchDetail
                key={selected.id}
                data={data}
                id={selected.id}
                onBack={() => go("Branches")}
                onAction={open}
                onClass={(id) => openRecord(id, "Classes", selected.id)}
              />
            )
          ) : page === "Exams" ? (
            <section className="parent-records">
              {A.ensureAcademic(data).academic.exams.length === 0 && <p>No examinations recorded.</p>}
              {A.ensureAcademic(data).academic.exams.map(e => <article key={e.id}>
                <strong>{e.title} · {e.subject}</strong>
                <p>{data.classes.find(c => c.id === e.classId)?.name} · {M.dateLabel(e.date)} · {e.published ? "Published" : "Private"}</p>
                {!e.published && <button className="secondary" onClick={() => commit(
                  d => A.publishSchoolExam(A.ensureAcademic(d), e.id), "Exam results published."
                )}>Publish results</button>}
              </article>)}
            </section>
          ) : page === "Result cards" ? (
            <ResultCardsWorkspace
              key={campus + resultStudentId}
              data={data}
              campus={campus}
              initialStudentId={resultStudentId}
            />
          ) : page === "Requirements" ? (
            <RequirementsWorkspace />
          ) : page === "Dashboard" ? (
            <ManagementDashboard data={data} campus={campus} go={go} modules={rolePages} />
          ) : page === "Attendance" ? (
            <Attendance
              key={campus}
              data={data}
              campus={campus}
              commit={commit}
            />
          ) : (
            <>
              {page === "Fee collection" && (
                <div className="management-summary">
                  <span>
                    Issued{" "}
                    <b>
                      {M.currency(
                        M.scope(data, campus).fees.reduce(
                          (n, f) => n + f.amount,
                          0,
                        ),
                      )}
                    </b>
                  </span>
                  <span>
                    Collected{" "}
                    <b>
                      {M.currency(
                        M.scope(data, campus).fees.reduce(
                          (n, f) => n + M.paid(f),
                          0,
                        ),
                      )}
                    </b>
                  </span>
                  <span>
                    Outstanding{" "}
                    <b>
                      {M.currency(
                        M.scope(data, campus).fees.reduce(
                          (n, f) => n + M.balance(f),
                          0,
                        ),
                      )}
                    </b>
                  </span>
                </div>
              )}
              {page === "Library" && (
                <div className="management-summary">
                  <span>
                    Book titles <b>{data.books.length}</b>
                  </span>
                  <span>
                    Available copies{" "}
                    <b>
                      {data.books.reduce(
                        (n, b) => n + M.availableCopies(data, b.id),
                        0,
                      )}
                    </b>
                  </span>
                  <span>
                    Active loans{" "}
                    <b>{data.loans.filter((l) => !l.returned).length}</b>
                  </span>
                  <small>
                    Shared school library · issue and return from a book’s
                    details.
                  </small>
                </div>
              )}
              {(page === "Calendar" || page === "Notice board") && (
                <p className="scope-note">
                  Shared across the school · campus selection applies to student
                  and financial records.
                </p>
              )}
              <div className="toolbar">
                <span>
                  {filtered.length}{" "}
                  {filtered.length === 1 ? "record" : "records"}
                </span>
                <label className="searchbox">
                  <Search size={16} />
                  <input
                    aria-label={`Search ${page}`}
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={`Search ${page.toLowerCase()}…`}
                  />
                  {search && (
                    <button
                      className="icon"
                      aria-label="Clear search"
                      onClick={() => setSearch("")}
                    >
                      <X size={15} />
                    </button>
                  )}
                </label>
                <select
                  className="management-filter"
                  aria-label="Filter status"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                >
                  <option>All</option>
                  {[
                    ...new Set([
                      ...rows.map((r) => r.status),
                      ...(filter !== "All" ? [filter] : []),
                    ]),
                  ].map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
                <button
                  className="secondary"
                  onClick={() =>
                    csv(`school-${getSlug(page)}-${M.today()}`, [
                      ["Name", "Details", "Additional information", "Status"],
                      ...filtered.map((r) => [
                        r.name,
                        r.info,
                        r.extra,
                        r.status,
                      ]),
                    ])
                  }
                >
                  <Download size={15} />
                  Export CSV
                </button>
              </div>
              {page === "Expenses" && (
                <ExpenseChart expenses={M.scope(data, campus).expenses} />
              )}
              <SchoolRecords
                page={page}
                rows={filtered.map((r) => ({ ...r, title: r.name }))}
                data={data}
                onOpen={(id) => {
                  openRecord(id);
                }}
              />
              <div className="tablefoot">
                <span>
                  Showing {filtered.length} of {rows.length} records
                </span>
              </div>
            </>
          )}
          <footer className="footer">
            <span>Tauheed School · Tauheed School</span>
            <span>School records · synced with Supabase</span>
          </footer>
        </div>
      </main>
      {data && form && (
        <ManagementForm
          key={form.page + (form.id || "")}
          target={form}
          data={data}
          campus={campus}
          commit={commit}
          error={error}
          onClose={() => {
            setForm(null);
            setError("");
          }}
        />
      )}
      {data && campusPanel && <Modal title="School campuses" onClose={() => setCampusPanel(false)}>
        <div className="management-form">
          <p>Add a campus before creating teachers and classes.</p>
          {data.branches.map(b => <div className="history-line" key={b.id}>
            <span>{b.name}<small>{b.address}</small></span>
            <button className="secondary" onClick={() => { setCampusPanel(false); open({ page: "Branches", id: b.id }); }}>Edit</button>
          </div>)}
          <button className="primary" onClick={() => { setCampusPanel(false); open({ page: "Branches" }); }}>Add campus</button>
        </div>
      </Modal>}
      {data && selected && !detailPage && (
        <RecordDetail
          key={page + selected.id}
          page={page}
          row={selected}
          data={data}
          campus={campus}
          canManageAccounts={role === "Management"}
          commit={commit}
          error={error}
          open={open}
          go={go}
          onClose={() => {
            setDetail(null);
            setError("");
          }}
        />
      )}
      {help && (
        <Modal title="School workspace guide" onClose={() => setHelp(false)}>
          <div className="management-guide">
            <p>
              Start with a campus and teacher, create a class, then admit
              students to that class. All management totals use those actual
              school records.
            </p>
            <ol>
              <li>
                Save each student’s attendance for the selected class and date.
              </li>
              <li>
                Issue monthly fee vouchers once per student, then record full or
                partial payments.
              </li>
              <li>Open requests to approve or decline, with a review note.</li>
              <li>
                Open a library title to issue a copy or return a student loan.
              </li>
              <li>Save notices as drafts, then publish when ready.</li>
            </ol>
            <p>
              School records are shared through the school service. Fee entries
              record payments received by the school.
            </p>
            <button
              className="secondary"
              onClick={() =>
                data &&
                download(
                  `school-backup-${M.today()}.json`,
                  JSON.stringify(data, null, 2),
                  "application/json",
                )
              }
            >
              <Download size={16} />
              Download management backup
            </button>
            {data?.legacySnapshot != null && (
              <>
                <p>
                  The earlier preview’s original rows were preserved separately.
                  They are not treated as complete admissions or payment
                  records.
                </p>
                <button
                  className="secondary"
                  onClick={() =>
                    download(
                      "school-original-preview.json",
                      JSON.stringify(data.legacySnapshot, null, 2),
                      "application/json",
                    )
                  }
                >
                  Download original preview records
                </button>
              </>
            )}
          </div>
        </Modal>
      )}
      {toast && (
        <div className="toast" role="status">
          <CheckCircle2 size={18} />
          {toast}
          <button
            aria-label="Dismiss notification"
            onClick={() => setToast("")}
          >
            <X size={16} />
          </button>
        </div>
      )}
    </div>
  );
}
function ManagementDashboard({
  data,
  campus,
  go,
  modules,
}: {
  data: M.ManagementData;
  campus: string;
  go: (p: string) => void;
  modules: typeof pages;
}) {
  const s = M.summary(data, campus),
    scoped = M.scope(data, campus);
  const stats = [
    {
      label: "Active students",
      value: String(s.students),
      note: `${s.classes} classes`,
      icon: GraduationCap,
      page: "Students",
      tone: "purple",
    },
    {
      label: "Active teachers",
      value: String(s.teachers),
      note: `${scoped.teachers.length} staff records`,
      icon: Users,
      page: "Teachers",
      tone: "blue",
    },
    {
      label: "Today’s attendance",
      value: s.attendance === null ? "Not marked" : `${s.attendance}%`,
      note: `${s.present} present / ${s.marked} marked · ${s.students} enrolled`,
      icon: ClipboardCheck,
      page: "Attendance",
      tone: "green",
    },
    {
      label: "Fees collected",
      value: M.currency(s.collected),
      note: `${M.month()} · of ${M.currency(s.fees)} issued`,
      icon: Wallet,
      page: "Fee collection",
      tone: "amber",
    },
  ];
  return (
    <>
      <section className="welcome">
        <div>
          <span className="eyebrow">
            {M.dateLabel(M.today()).toUpperCase()}
          </span>
          <h2>
            {s.pending
              ? `${s.pending} requests need your review.`
              : "Your school day, organised."}
          </h2>
          <p>
            {s.registers} of {s.classes} class registers saved today. Attendance
            includes only marked active students; late students count as
            present.
          </p>
          <button onClick={() => go("Approval center")}>
            Review requests
            <ArrowRight size={15} />
          </button>
        </div>
      </section>
      <section className="dashboard-modules" aria-label="School modules">
        <div className="section-title">
          <div>
            <h2>School modules</h2>
            <p>Open any workspace directly from the dashboard.</p>
          </div>
        </div>
        <div className="dashboard-module-grid">
          {modules.filter(m => m.name !== "Dashboard").map(m => (
            <button type="button" key={m.name} onClick={() => go(m.name)}>
              <span className="dashboard-module-icon"><m.icon size={20} /></span>
              <span>{m.name}</span>
              <ArrowUpRight size={16} className="dashboard-module-arrow" />
            </button>
          ))}
        </div>
      </section>
      <div className="section-title">
        <div>
          <h2>School at a glance</h2>
          <p>
            {campus
              ? data.branches.find((b) => b.id === campus)?.name
              : "All campuses"}{" "}
            · school records
          </p>
        </div>
      </div>
      <section className="stats">
        {stats.map((s) => (
          <article className="stat" key={s.label}>
            <span className={`stat-icon ${s.tone}`}>
              <s.icon size={19} />
            </span>
            <small>{s.label}</small>
            <b>{s.value}</b>
            <span className="stat-note">{s.note}</span>
            <button aria-label={`View ${s.label}`} onClick={() => go(s.page)}>
              <ArrowUpRight size={17} />
            </button>
          </article>
        ))}
      </section>
      <DashboardCharts data={data} campus={campus} />
      <div className="dash-grid">
        <section className="dash-card">
          <div className="card-head">
            <div>
              <h3>Financial position</h3>
              <p>Current balances and this month’s recorded costs</p>
            </div>
            <button onClick={() => go("Fee collection")}>
              View fees
              <ArrowRight size={15} />
            </button>
          </div>
          <div className="finance-lines">
            <button onClick={() => go("Fee collection")}>
              <span>
                Outstanding student fees <small>All unpaid vouchers</small>
              </span>
              <b>{M.currency(s.outstanding)}</b>
            </button>
          </div>
          <p className="scope-note">
            Fee collections are receipts, not profit. The demo does not
            calculate full school accounts.
          </p>
        </section>
        <section className="dash-card">
          <div className="card-head">
            <div>
              <h3>Next steps</h3>
              <p>Follow up without searching through menus</p>
            </div>
          </div>
          <div className="quick-list">
            {[
              {
                label: "Attendance",
                text: `${Math.max(0, s.classes - s.registers)} registers still to complete`,
                icon: ClipboardCheck,
              },
              {
                label: "Approval center",
                text: `${s.pending} pending requests`,
                icon: ShieldCheck,
              },
              {
                label: "Calendar",
                text: `${data.events.filter((e) => e.date >= M.today()).length} upcoming events`,
                icon: CalendarDays,
              },
            ].map((a) => (
              <button key={a.label} onClick={() => go(a.label)}>
                <span>
                  <a.icon size={18} />
                </span>
                <span>
                  <b>{a.label}</b>
                  <small>{a.text}</small>
                </span>
                <ArrowRight size={16} />
              </button>
            ))}
          </div>
        </section>
      </div>
    </>
  );
}
export function Attendance({
  data,
  campus,
  commit,
  allowedClassIds,
  saveRegister,
}: {
  data: M.ManagementData;
  campus: string;
  commit: Commit;
  allowedClassIds?: string[];
  saveRegister?: (
    d: M.ManagementData,
    classId: string,
    date: string,
    marks: Record<string, M.Mark>,
  ) => M.ManagementData;
}) {
  const classes = M.scope(data, campus).classes.filter(
    (c) => !allowedClassIds || allowedClassIds.includes(c.id),
  );
  const [classId, setClassId] = useState(classes[0]?.id || ""),
    [day, setDay] = useState(M.today());
  return (
    <>
      <div className="attendance-controls">
        <label>
          Class
          <select value={classId} onChange={(e) => setClassId(e.target.value)}>
            {classes.map((c) => (
              <option value={c.id} key={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Register date
          <input
            type="date"
            max={M.today()}
            value={day}
            onChange={(e) => setDay(e.target.value)}
          />
        </label>
      </div>
      {classId ? (
        <Register
          key={classId + day}
          data={data}
          classId={classId}
          day={day}
          commit={commit}
          saveRegister={saveRegister}
        />
      ) : (
        <Empty text="Create a class and admit students before taking attendance." />
      )}
    </>
  );
}
function Register({
  data,
  classId,
  day,
  commit,
  saveRegister,
}: {
  data: M.ManagementData;
  classId: string;
  day: string;
  commit: Commit;
  saveRegister?: (
    d: M.ManagementData,
    classId: string,
    date: string,
    marks: Record<string, M.Mark>,
  ) => M.ManagementData;
}) {
  const students = data.students.filter(
      (s) => s.classId === classId && s.status === "Active",
    ),
    saved = data.registers.find((r) => r.classId === classId && r.date === day);
  const [marks, setMarks] = useState<Record<string, M.Mark>>(() =>
    Object.fromEntries(
      students
        .filter((s) => saved?.marks[s.id])
        .map((s) => [s.id, saved!.marks[s.id]]),
    ),
  );
  const [dirty, setDirty] = useState(false);
  return (
    <section className="dash-card register-card">
      <div className="card-head">
        <div>
          <h3>
            {students.length} students ·{" "}
            {day ? M.dateLabel(day) : "Choose a date"}
          </h3>
          <p>
            {saved && !dirty
              ? "Saved register. Changes replace this class/date only."
              : "Mark every student, then save the register."}
          </p>
        </div>
        <button
          onClick={() => {
            setMarks(
              Object.fromEntries(students.map((s) => [s.id, "Present"])),
            );
            setDirty(true);
          }}
        >
          Mark all present
        </button>
      </div>
      <AttendanceLegend />
      <div className="sv-register-counts" aria-live="polite">
        <span className="sv-register-label">
          {dirty ? "Unsaved register" : "Register overview"}
        </span>
        {["Present", "Late", "Absent", "Excused", "Unmarked"].map((mark) => (
          <span key={mark}>
            <b>
              {
                students.filter((s) =>
                  mark === "Unmarked" ? !marks[s.id] : marks[s.id] === mark,
                ).length
              }
            </b>
            <AttendanceMark text={mark} />
          </span>
        ))}
      </div>
      {students.map((s) => (
        <div className="attendance-student" key={s.id}>
          <span>
            <b>{s.name}</b>
            <small>Roll {s.roll}</small>
          </span>
          <div
            className="attendance-choices"
            role="group"
            aria-label={`Attendance for ${s.name}`}
          >
            {attendanceLabels.map((mark) => (
              <button
                type="button"
                key={mark}
                className={`attendance-choice attendance-${mark.toLowerCase()}`}
                aria-label={`${mark} for ${s.name}`}
                aria-pressed={marks[s.id] === mark}
                title={mark}
                onClick={() => {
                  setMarks({ ...marks, [s.id]: mark });
                  setDirty(true);
                }}
              >
                {mark[0]}
              </button>
            ))}
          </div>
        </div>
      ))}
      {!students.length && (
        <Empty text="Admit active students to this class first." />
      )}
      <div className="dialog-actions">
        <button
          className="primary"
          disabled={!students.length || (!dirty && !!saved)}
          onClick={() => {
            if (
              commit(
                (d) =>
                  saveRegister
                    ? saveRegister(d, classId, day, marks)
                    : M.saveRegister(d, classId, day, marks),
                "Attendance register saved.",
              )
            )
              setDirty(false);
          }}
        >
          <Check size={16} />
          Save register
        </button>
      </div>
    </section>
  );
}
type Field = {
  key: string;
  label: string;
  type?: string;
  required?: boolean;
  options?: { value: string; label: string }[];
  min?: string;
  max?: string;
  step?: string;
  placeholder?: string;
};
function ManagementForm({
  target,
  data,
  campus,
  commit,
  error,
  onClose,
}: {
  target: Target;
  data: M.ManagementData;
  campus: string;
  commit: Commit;
  error: string;
  onClose: () => void;
}) {
  const firstClass = M.scope(data, campus).classes[0]?.id || "",
    fee = data.fees.find((f) => f.id === target.id);
  const [values, setValues] = useState<Record<string, string>>({
    branchId:
      target.branchId ||
      campus ||
      data.branches.find((b) => b.active)?.id ||
      "",
    classId: target.classId || firstClass,
    status: target.page === "Notice board" ? "Draft" : "Active",
    date: M.today(),
    from: M.today(),
    to: M.today(),
    month: M.month(),
    time: "09:00",
    copies: "1",
    audience: "All families",
    amount: target.page === "Payment" && fee ? String(M.balance(fee)) : "",
    due: M.today(),
    ...(target.page === "Branches" && target.id
      ? Object.fromEntries(
          Object.entries(
            data.branches.find((b) => b.id === target.id) || {},
          ).map(([k, v]) => [k, String(v)]),
        )
      : {}),
    ...(target.page === "Subjects & books" && target.id
      ? data.subjects.find((subject) => subject.id === target.id)
      : {}),
  });
  const set = (key: string, value: string) =>
    setValues((old) => ({
      ...old,
      [key]: value,
      ...(key === "branchId" || key === "classId" ? { teacherId: "" } : {}),
    }));
  const branchOptions = data.branches
      .filter((b) => b.active)
      .map((b) => ({ value: b.id, label: b.name })),
    classOptions = M.scope(data, campus).classes.map((c) => ({
      value: c.id,
      label: `${c.name} · ${data.branches.find((b) => b.id === c.branchId)?.name}`,
    })),
    classBranch = data.classes.find((c) => c.id === values.classId)?.branchId;
  const teachers = data.teachers
    .filter(
      (t) =>
        t.status !== "Inactive" &&
        t.branchId ===
          (target.page === "Classes" ? values.branchId : classBranch),
    )
    .map((t) => ({ value: t.id, label: t.name }));
  const branchField: Field = {
      key: "branchId",
      label: "Campus",
      options: branchOptions,
      required: true,
    },
    classField: Field = {
      key: "classId",
      label: "Class",
      options: classOptions,
      required: true,
    },
    note: Field = { key: "note", label: "Note", type: "textarea" };
  let fields: Field[] = [];
  if (target.page === "Teachers")
    fields = [
      { key: "name", label: "Teacher name", required: true },
      branchField,
      { key: "subject", label: "Subject / specialism", required: true },
      { key: "phone", label: "Phone", type: "tel" },
      { key: "email", label: "Email", type: "email" },
      {
        key: "status",
        label: "Status",
        options: ["Active", "On leave", "Inactive"].map((v) => ({
          value: v,
          label: v,
        })),
        required: true,
      },
      note,
    ];
  if (target.page === "Students")
    fields = [
      { key: "name", label: "Student name", required: true },
      classField,
      {
        key: "roll",
        label: "Roll number",
        required: true,
        placeholder: "e.g. 009",
      },
      { key: "fatherName", label: "Father name" },
      { key: "guardian", label: "Guardian name", required: true },
      { key: "phone", label: "Guardian phone", type: "tel", required: true },
      { key: "email", label: "Family contact email", type: "email" },
      note,
    ];
  if (target.page === "Classes")
    fields = [
      {
        key: "name",
        label: "Class name",
        required: true,
        placeholder: "e.g. Class 4",
      },
      branchField,
      { key: "teacherId", label: "Class teacher", options: teachers },
    ];
  if (target.page === "Subjects & books")
    fields = [
      { key: "name", label: "Subject name", required: true },
      classField,
      {
        key: "teacherId",
        label: "Assigned teacher",
        options: teachers,
        required: true,
      },
      { key: "books", label: "Reading list", type: "textarea" },
    ];
  if (target.page === "Branches")
    fields = [
      { key: "name", label: "Branch name", required: true },
      {
        key: "address",
        label: "Full address",
        type: "textarea",
        required: true,
      },
      { key: "city", label: "City", required: true },
      { key: "principal", label: "Branch head / principal", required: true },
      { key: "phone", label: "Branch phone", type: "tel", required: true },
      { key: "email", label: "Branch email", type: "email" },
      {
        key: "capacity",
        label: "Student capacity",
        type: "number",
        min: "1",
        step: "1",
        required: true,
      },
      { key: "openedOn", label: "Opening date", type: "date", max: M.today() },
      {
        key: "description",
        label: "Facilities & branch information",
        type: "textarea",
      },
    ];
  if (target.page === "Fee collection")
    fields = [
      classField,
      { key: "month", label: "Fee month", type: "month", required: true },
      {
        key: "amount",
        label: "Monthly fee per student (PKR)",
        type: "number",
        min: ".01",
        max: "100000000",
        step: ".01",
        required: true,
      },
    ];
  if (target.page === "Payment")
    fields = [
      {
        key: "amount",
        label: "Amount received (PKR)",
        type: "number",
        min: ".01",
        max: fee ? String(M.balance(fee)) : "0",
        step: ".01",
        required: true,
      },
      {
        key: "date",
        label: "Payment date",
        type: "date",
        max: M.today(),
        required: true,
      },
      {
        key: "reference",
        label: "Payment method / receipt reference",
        required: true,
        placeholder: "e.g. Cash · R-1003",
      },
    ];
  if (target.page === "Expenses")
    fields = [
      { key: "name", label: "Expense title", required: true },
      branchField,
      {
        key: "category",
        label: "Category",
        required: true,
        placeholder: "e.g. Utilities, facilities, supplies",
      },
      {
        key: "amount",
        label: "Amount (PKR)",
        type: "number",
        min: ".01",
        max: "100000000",
        step: ".01",
        required: true,
      },
      {
        key: "date",
        label: "Expense date",
        type: "date",
        max: M.today(),
        required: true,
      },
      note,
    ];
  if (target.page === "Library")
    fields = [
      { key: "title", label: "Book title", required: true },
      { key: "author", label: "Author", required: true },
      { key: "isbn", label: "ISBN" },
      {
        key: "copies",
        label: "Total copies",
        type: "number",
        min: "1",
        max: "10000",
        step: "1",
        required: true,
      },
    ];
  if (target.page === "Loan")
    fields = [
      {
        key: "studentId",
        label: "Borrowing student",
        options: M.scope(data, campus)
          .students.filter((s) => s.status === "Active")
          .map((s) => ({
            value: s.id,
            label: `${s.name} · ${data.classes.find((c) => c.id === s.classId)?.name}`,
          })),
        required: true,
      },
      {
        key: "due",
        label: "Return by",
        type: "date",
        min: M.today(),
        required: true,
      },
    ];
  if (target.page === "Approval center")
    fields = [
      {
        key: "name",
        label: "Request type / title",
        required: true,
        placeholder: "e.g. Student leave",
      },
      { key: "person", label: "Applicant name", required: true },
      branchField,
      { key: "from", label: "From", type: "date", required: true },
      {
        key: "to",
        label: "To",
        type: "date",
        min: values.from,
        required: true,
      },
      { key: "reason", label: "Reason", type: "textarea", required: true },
    ];
  if (target.page === "Notice board")
    fields = [
      { key: "title", label: "Notice title", required: true },
      {
        key: "content",
        label: "Notice content",
        type: "textarea",
        required: true,
      },
      {
        key: "audience",
        label: "Audience",
        options: [
          "All families",
          "All students",
          "All staff",
          "Whole school",
        ].map((v) => ({ value: v, label: v })),
        required: true,
      },
      { key: "date", label: "Notice date", type: "date", required: true },
      {
        key: "status",
        label: "Publication status",
        options: ["Draft", "Published"].map((v) => ({ value: v, label: v })),
        required: true,
      },
    ];
  if (target.page === "Calendar")
    fields = [
      { key: "title", label: "Event title", required: true },
      { key: "date", label: "Event date", type: "date", required: true },
      { key: "time", label: "Start time", type: "time", required: true },
      { key: "location", label: "Location", required: true },
      note,
    ];
  function save(e: React.FormEvent) {
    e.preventDefault();
    const v = (k: string) => (values[k] || "").trim(),
      n = (k: string) => Number(v(k));
    let nextRecordId = "";
    let fn: (d: M.ManagementData) => M.ManagementData;
    if (target.page === "Teachers")
      fn = (d) =>
        M.addTeacher(d, {
          name: v("name"),
          branchId: v("branchId"),
          subject: v("subject"),
          phone: v("phone"),
          email: v("email"),
          status: v("status") as M.Teacher["status"],
          note: v("note"),
        });
    else if (target.page === "Students")
      fn = (d) =>
        M.addStudent(d, {
          name: v("name"),
          classId: v("classId"),
          roll: v("roll"),
          fatherName: v("fatherName"),
          guardian: v("guardian"),
          phone: v("phone"),
          email: v("email"),
          status: "Active",
          note: v("note"),
        });
    else if (target.page === "Classes")
      fn = (d) => {
        const next = M.addClass(d, {
          name: v("name"),
          branchId: v("branchId"),
          teacherId: v("teacherId"),
        });
        nextRecordId = next.classes[next.classes.length - 1].id;
        return next;
      };
    else if (target.page === "Subjects & books")
      fn = (d) =>
        M.saveSubject(
          d,
          {
            name: v("name"),
            classId: v("classId"),
            teacherId: v("teacherId"),
            books: v("books"),
          },
          target.id,
        );
    else if (target.page === "Branches")
      fn = (d) => {
        const next = M.saveBranch(
          d,
          {
            name: v("name"),
            address: v("address"),
            active: target.id
              ? (data.branches.find((b) => b.id === target.id)?.active ?? true)
              : true,
            city: v("city"),
            principal: v("principal"),
            phone: v("phone"),
            email: v("email"),
            capacity: n("capacity"),
            openedOn: v("openedOn"),
            description: v("description"),
          },
          target.id,
        );
        nextRecordId = target.id || next.branches[next.branches.length - 1].id;
        return next;
      };
    else if (target.page === "Fee collection")
      fn = (d) => M.issueFees(d, v("classId"), v("month"), n("amount"));
    else if (target.page === "Payment")
      fn = (d) =>
        M.recordFeePayment(
          d,
          target.id!,
          n("amount"),
          v("date"),
          v("reference"),
        );
    else if (target.page === "Expenses")
      fn = (d) =>
        M.addExpense(d, {
          name: v("name"),
          branchId: v("branchId"),
          category: v("category"),
          amount: n("amount"),
          date: v("date"),
          note: v("note"),
        });
    else if (target.page === "Library")
      fn = (d) =>
        M.addBook(d, {
          title: v("title"),
          author: v("author"),
          isbn: v("isbn"),
          copies: n("copies"),
        });
    else if (target.page === "Loan")
      fn = (d) => M.issueBook(d, target.id!, v("studentId"), v("due"));
    else if (target.page === "Approval center")
      fn = (d) =>
        M.addRequest(d, {
          name: v("name"),
          person: v("person"),
          branchId: v("branchId"),
          from: v("from"),
          to: v("to"),
          reason: v("reason"),
        });
    else if (target.page === "Notice board")
      fn = (d) =>
        M.addNotice(d, {
          title: v("title"),
          content: v("content"),
          audience: v("audience"),
          date: v("date"),
          status: v("status") as M.Notice["status"],
        });
    else
      fn = (d) =>
        M.addEvent(d, {
          title: v("title"),
          date: v("date"),
          time: v("time"),
          location: v("location"),
          note: v("note"),
        });
    if (
      commit(
        fn,
        target.page === "Fee collection"
          ? "Vouchers issued for students without a voucher for this month."
          : target.page === "Payment"
            ? "Payment recorded. Voucher balance updated."
            : target.page === "Loan"
              ? "Book issued. Available copies updated."
              : "Record saved with all entered details.",
      )
    ) {
      onClose();
      if (nextRecordId && target.page !== "Branches") {
        const q = new URLSearchParams();
        q.set("record", nextRecordId);
        if (target.page === "Classes") q.set("campus", v("branchId"));
        const workspacePrefix = window.location.hash.slice(1).split("/")[0];
        window.location.hash = `${workspacePrefix}/${getSlug(target.page)}?${q}`;
      }
    }
  }
  return (
    <Modal
      title={
        target.page === "Payment"
          ? "Record fee payment"
          : target.page === "Loan"
            ? "Issue a library copy"
            : target.id && target.page === "Branches"
              ? "Edit branch"
              : target.id && target.page === "Subjects & books"
                ? "Edit subject assignment"
                : addLabels[target.page] || "Add record"
      }
      onClose={onClose}
    >
      <form className="management-form" onSubmit={save}>
        <ErrorMessage text={error} />
        {target.page === "Fee collection" && (
          <p className="form-help">
            One voucher per active student, class and month. Existing vouchers
            and payments are preserved; only missing vouchers are created.
          </p>
        )}
        {target.page === "Payment" && fee && (
          <p className="form-help">
            {data.students.find((s) => s.id === fee.studentId)?.name} ·{" "}
            {fee.month} · outstanding {M.currency(M.balance(fee))}
          </p>
        )}
        {target.page === "Loan" && (
          <p className="form-help">
            {data.books.find((b) => b.id === target.id)?.title} ·{" "}
            {M.availableCopies(data, target.id!)} copies available.
          </p>
        )}
        {fields.map((f) => (
          <label className="field" key={f.key}>
            {f.label}
            {!f.required && <small> Optional</small>}
            {f.options ? (
              <select
                required={f.required}
                value={values[f.key] || ""}
                onChange={(e) => set(f.key, e.target.value)}
              >
                <option value="">
                  {f.required ? "Choose an option" : "Not assigned"}
                </option>
                {f.options.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            ) : f.type === "textarea" ? (
              <textarea
                rows={4}
                required={f.required}
                value={values[f.key] || ""}
                onChange={(e) => set(f.key, e.target.value)}
                maxLength={3000}
              />
            ) : (
              <input
                type={f.type || "text"}
                required={f.required}
                value={values[f.key] || ""}
                onChange={(e) => set(f.key, e.target.value)}
                min={f.min}
                max={f.max}
                step={f.step}
                placeholder={f.placeholder}
                maxLength={f.type ? undefined : 150}
              />
            )}
          </label>
        ))}
        <div className="dialog-actions">
          <button type="button" className="secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="primary" type="submit">
            <Check size={16} />
            Save{" "}
            {target.page === "Payment"
              ? "payment"
              : target.page === "Fee collection"
                ? "vouchers"
                : "record"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
function RecordDetail({
  page,
  row,
  data,
  campus,
  canManageAccounts,
  commit,
  error,
  open,
  go,
  onClose,
}: {
  page: string;
  row: ViewRow;
  data: M.ManagementData;
  campus: string;
  canManageAccounts: boolean;
  commit: Commit;
  error: string;
  open: (t: Target) => void;
  go: (p: string) => void;
  onClose: () => void;
}) {
  const [note, setNote] = useState(""),
    [schoolEmail, setSchoolEmail] = useState(
      (page === "Teachers" ? data.teachers : data.students).find(p => p.id === row.id)?.email || ""
    ),
    [status, setStatus] = useState(row.status),
    request = data.requests.find((r) => r.id === row.id),
    fee = data.fees.find((f) => f.id === row.id),
    notice = data.notices.find((n) => n.id === row.id),
    loans = data.loans.filter((l) => l.bookId === row.id);
  return (
    <Modal title={row.name} onClose={onClose}>
      <div className="management-detail">
        <div className="print-school">
          <strong>Tauheed School</strong>
          <span>Tauheed School · {page}</span>
        </div>
        <ErrorMessage text={error} />
        <Badge text={row.status} />
        <p className="detail-subtitle">{row.info}</p>
        <dl>
          {row.fields.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        {page === "Fee collection" && fee && (
          <>
            <h3>Payment history</h3>
            {fee.payments.length ? (
              fee.payments.map((p) => (
                <div className="history-line" key={p.id}>
                  <span>
                    {M.dateLabel(p.date)}
                    <small>{p.reference || "No reference"}</small>
                  </span>
                  <b>{M.currency(p.amount)}</b>
                </div>
              ))
            ) : (
              <p className="scope-note">No payments yet.</p>
            )}
            <div className="dialog-actions">
              <button className="secondary" onClick={() => window.print()}>
                <Printer size={16} />
                Print voucher
              </button>
              {M.balance(fee) > 0 && (
                <button
                  className="primary"
                  onClick={() => open({ page: "Payment", id: fee.id })}
                >
                  <Plus size={16} />
                  Record payment
                </button>
              )}
            </div>
          </>
        )}
        {page === "Approval center" && request?.status === "Pending" && (
          <>
            <label className="field">
              Review note <small>(required when declining)</small>
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                rows={3}
                maxLength={1000}
              />
            </label>
            <div className="dialog-actions">
              <button
                className="secondary"
                onClick={() =>
                  commit(
                    (d) => M.decideRequest(d, row.id, "Declined", note),
                    "Request declined.",
                  )
                }
              >
                Decline request
              </button>
              <button
                className="primary"
                onClick={() =>
                  commit(
                    (d) => M.decideRequest(d, row.id, "Approved", note),
                    "Request approved.",
                  )
                }
              >
                <Check size={16} />
                Approve request
              </button>
            </div>
          </>
        )}
        {page === "Notice board" && notice && (
          <div className="dialog-actions">
            <button
              className="primary"
              onClick={() =>
                commit(
                  (d) =>
                    M.setNoticeStatus(
                      d,
                      row.id,
                      notice.status === "Draft" ? "Published" : "Draft",
                    ),
                  notice.status === "Draft"
                    ? "Notice published."
                    : "Notice moved to draft.",
                )
              }
            >
              {notice.status === "Draft" ? "Publish notice" : "Move to draft"}
            </button>
          </div>
        )}
        {page === "Students" && (
          <div className="dialog-actions">
            <button
              className="primary"
              onClick={() => open({ page: "Result cards", id: row.id })}
            >
              View result card
              <ArrowRight size={15} />
            </button>
          </div>
        )}
        {(page === "Teachers" || page === "Students") && (
          <div className="no-print">
            {canManageAccounts && <form onSubmit={e => {
              e.preventDefault();
              commit(d => M.setSchoolEmail(d, page === "Teachers" ? "teachers" : "students", row.id, schoolEmail),
                "School email updated.");
            }}>
              <label className="field">School login email
                <input type="email" required value={schoolEmail} onChange={e => setSchoolEmail(e.target.value)} />
              </label>
              <p className="scope-note">Use the same verified email in Supabase Auth. Existing linked accounts remain linked.</p>
              <div className="dialog-actions"><button className="secondary" type="submit">Save email</button></div>
            </form>}
            <label className="field">
              Record status
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
              >
                {(page === "Teachers"
                  ? ["Active", "On leave", "Inactive"]
                  : ["Active", "Inactive"]
                ).map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <div className="dialog-actions">
              <button
                className="primary"
                disabled={status === row.status}
                onClick={() =>
                  commit(
                    (d) =>
                      M.setPersonStatus(
                        d,
                        page === "Teachers" ? "teachers" : "students",
                        row.id,
                        status,
                      ),
                    "Record status updated.",
                  )
                }
              >
                Update status
              </button>
            </div>
          </div>
        )}
        {page === "Classes" && (
          <>
            <h3>Enrolled students</h3>
            {data.students
              .filter((s) => s.classId === row.id)
              .map((s) => (
                <div className="history-line" key={s.id}>
                  <span>
                    {s.name}
                    <small>Roll {s.roll}</small>
                  </span>
                  <Badge text={s.status} />
                </div>
              ))}
            <div className="dialog-actions">
              <button className="secondary" onClick={() => go("Students")}>
                Open student directory
                <ArrowRight size={16} />
              </button>
            </div>
          </>
        )}
        {page === "Library" && (
          <>
            <img
              className="sd-detail-cover"
              src={bookCover(data.books.find((b) => b.id === row.id)!)}
              alt={`Cover of ${row.name}`}
            />
            <div className="dialog-actions">
              <button
                className="primary"
                disabled={
                  M.availableCopies(data, row.id) < 1 ||
                  !M.scope(data, campus).students.some(
                    (s) => s.status === "Active",
                  )
                }
                onClick={() => open({ page: "Loan", id: row.id })}
              >
                <Plus size={16} />
                Issue copy
              </button>
            </div>
            <h3>Student loans</h3>
            {loans.length ? (
              loans.map((l) => (
                <div className="library-loan" key={l.id}>
                  <div>
                    <strong>
                      {data.students.find((s) => s.id === l.studentId)?.name}
                    </strong>
                    <small>
                      Issued {M.dateLabel(l.issued)} · due {M.dateLabel(l.due)}
                    </small>
                  </div>
                  {l.returned ? (
                    <Badge text="Returned" />
                  ) : (
                    <>
                      <Badge text={l.due < M.today() ? "Overdue" : "On loan"} />
                      <button
                        className="secondary"
                        onClick={() =>
                          commit(
                            (d) => M.returnBook(d, l.id),
                            "Book returned. Available copies updated.",
                          )
                        }
                      >
                        Return copy
                      </button>
                    </>
                  )}
                </div>
              ))
            ) : (
              <p className="scope-note">No student loans for this title yet.</p>
            )}
          </>
        )}
        <p className="print-note">
          Demo record · printed {M.dateLabel(M.today())}
        </p>
      </div>
    </Modal>
  );
}
