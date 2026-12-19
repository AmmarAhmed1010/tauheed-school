"use client";
import { schoolStorage as schoolRecords } from "@/lib/hosted-client";
import { useEffect, useState, type ReactNode } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Bell,
  BookMarked,
  BookOpen,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Download,
  FileText,
  GraduationCap,
  LayoutDashboard,
  Library,
  LogOut,
  Menu,
  Plus,
  Printer,
  Search,
  ShieldCheck,
  Users,
  Wallet,
  X,
} from "lucide-react";
import * as M from "@/lib/management";
import * as A from "@/lib/academic";
import { ExamPlanner, ExamMarksPage } from "./ExamWorkspace";
import { ClassDetail } from "./SchoolDetails";
import {
  DashboardCharts,
  SchoolRecords,
  WeekTimetable,
  AttendanceChart,
  ResultsChart,
} from "./SchoolVisuals";
import { Attendance, Badge, Modal } from "./ManagementWorkspace";
import type { LoginRole } from "./LoginScreen";
import { ResultCardsWorkspace } from "./ResultCards";
const teacherPages = [
  { name: "Dashboard", icon: LayoutDashboard },
  { name: "My classes", icon: BookMarked },
  { name: "My students", icon: GraduationCap },
  { name: "Attendance", icon: ClipboardCheck },
  { name: "Homework", icon: BookOpen },
  { name: "Exam management", icon: FileText },
  { name: "Result cards", icon: BookMarked },
  { name: "Reports", icon: Users },
  { name: "Books", icon: Library },
  { name: "Leave requests", icon: CalendarDays },
  { name: "Request management", icon: ShieldCheck },
  { name: "Calendar", icon: CalendarDays },
  { name: "Notice board", icon: Bell },
  { name: "My profile", icon: Users },
];
const studentPages = [
  { name: "Dashboard", icon: LayoutDashboard },
  { name: "Timetable", icon: CalendarDays },
  { name: "Homework", icon: BookOpen },
  { name: "Books", icon: Library },
  { name: "Leave", icon: FileText },
  { name: "Attendance", icon: ClipboardCheck },
  { name: "Exams", icon: GraduationCap },
  { name: "Result card", icon: BookMarked },
  { name: "Fees", icon: Wallet },
  { name: "Calendar", icon: CalendarDays },
  { name: "Notice board", icon: Bell },
  { name: "My profile", icon: Users },
];
const slug = (s: string) => s.toLowerCase().replaceAll(" ", "-");
type Row = {
  id: string;
  kind: string;
  title: string;
  info: string;
  extra: string;
  status: string;
  fields: [string, string][];
};
type Target = {
  kind:
    | "homework"
    | "exam"
    | "leave"
    | "book-request"
    | "profile"
    | "submission"
    | "grade"
    | "exam-mark";
  id?: string;
  studentId?: string;
  returnTo?: string;
};
type Commit = (
  fn: (d: A.SchoolData) => M.ManagementData,
  message: string,
) => boolean;
type Role = LoginRole;
function readSchool(): A.SchoolData {
  const raw = schoolRecords.getItem(A.SCHOOL_KEY);
  let base: M.ManagementData;
  if (raw) {
    base = JSON.parse(raw);
    if (
      base.version !== 1 ||
      ![
        "students",
        "teachers",
        "classes",
        "subjects",
        "fees",
        "requests",
        "registers",
        "notices",
        "books",
        "loans",
        "events",
      ].every((k) =>
        Array.isArray((base as unknown as Record<string, unknown>)[k]),
      )
    )
      throw Error(
        "Saved school data could not be read. It has been left untouched.",
      );
  } else throw Error("School records have not loaded from Supabase.");
  return base as A.SchoolData;
}
function download(name: string, rows: (string | number)[][]) {
  const body =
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
    url = URL.createObjectURL(
      new Blob([body], { type: "text/csv;charset=utf-8" }),
    ),
    a = document.createElement("a");
  a.href = url;
  a.download = name + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function ErrorMessage({ error }: { error: string }) {
  return error ? (
    <p className="management-error" role="alert">
      {error}
    </p>
  ) : null;
}
function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="empty">
      <BookOpen size={25} />
      <b>Nothing here yet</b>
      <span>{children}</span>
    </div>
  );
}
function homeworkStatus(d: A.SchoolData, h: A.Homework, studentId: string) {
  const s = d.academic.submissions.find(
    (s) => s.homeworkId === h.id && s.studentId === studentId,
  );
  return s?.score !== undefined
    ? "Reviewed"
    : s
      ? s.submittedOn > h.due
        ? "Submitted late"
        : "Submitted"
      : h.due < M.today()
        ? "Overdue"
        : "To do";
}
function portalRows(
  d: A.SchoolData,
  actor: A.Actor,
  page: string,
  weekday: number,
): Row[] {
  const teacher = actor.role === "Teacher",
    classes = A.teacherClasses(d, actor.id),
    student = d.students.find((s) => s.id === actor.id),
    cl = (id: string) =>
      d.classes.find((c) => c.id === id)?.name || "Class unavailable",
    staff = (id: string) =>
      d.teachers.find((t) => t.id === id)?.name || "Teacher unavailable";
  const ownHomeworks = teacher
    ? d.academic.homework.filter(
        (h) =>
          h.teacherId === actor.id && classes.some((c) => c.id === h.classId),
      )
    : d.academic.homework.filter((h) => h.classId === student?.classId);
  if (page === "My classes")
    return classes.map((c) => ({
      id: c.id,
      kind: "class",
      title: c.name,
      info: d.branches.find((b) => b.id === c.branchId)?.name || "",
      extra: `${d.students.filter((s) => s.classId === c.id && s.status === "Active").length} active students`,
      status: "Assigned",
      fields: [
        ["Campus", d.branches.find((b) => b.id === c.branchId)?.name || ""],
        ["Class teacher", staff(c.teacherId)],
        [
          "Subjects",
          d.subjects
            .filter((s) => s.classId === c.id && s.teacherId === actor.id)
            .map((s) => s.name)
            .join(", ") ||
            d.teachers.find((t) => t.id === actor.id)?.subject ||
            "—",
        ],
      ],
    }));
  if (page === "My students")
    return d.students
      .filter((s) => classes.some((c) => c.id === s.classId))
      .map((s) => ({
        id: s.id,
        kind: "student",
        title: s.name,
        info: `${cl(s.classId)} · Roll ${s.roll}`,
        extra: s.guardian,
        status: s.status,
        fields: [
          ["Class", cl(s.classId)],
          ["Roll number", s.roll],
          ["Guardian", s.guardian],
          ["Guardian phone", s.phone],
        ],
      }));
  if (page === "Homework")
    return ownHomeworks.map((h) => {
      const submissions = d.academic.submissions.filter(
          (s) => s.homeworkId === h.id,
        ),
        sub = submissions.find((s) => s.studentId === actor.id);
      return {
        id: h.id,
        kind: "homework",
        title: h.title,
        info: `${h.subject} · ${cl(h.classId)} · due ${M.dateLabel(h.due)}`,
        extra: teacher
          ? `${submissions.length} submitted · ${submissions.filter((s) => s.score !== undefined).length} reviewed`
          : sub?.score !== undefined
            ? `${sub.score} / ${h.maxMarks} marks`
            : staff(h.teacherId),
        status: teacher ? "Assigned" : homeworkStatus(d, h, actor.id),
        fields: [
          ["Subject", h.subject],
          ["Class", cl(h.classId)],
          ["Teacher", staff(h.teacherId)],
          ["Due date", M.dateLabel(h.due)],
          ["Maximum marks", String(h.maxMarks)],
          ["Instructions", h.instructions],
        ],
      };
    });
  if (page === "Exam management")
    return d.academic.exams
      .filter(
        (e) =>
          (e.teacherId === actor.id || e.createdBy === actor.id) &&
          classes.some((c) => c.id === e.classId),
      )
      .map((e) => ({
        id: e.id,
        kind: "exam",
        title: e.title,
        info: `${e.subject} · ${cl(e.classId)} · ${M.dateLabel(e.date)}`,
        extra: `${d.academic.marks.filter((m) => m.examId === e.id).length} marks entered`,
        status: A.examStatus(e),
        fields: [
          ["Class", cl(e.classId)],
          ["Subject", e.subject],
          ["Exam date", M.dateLabel(e.date)],
          ["Location", e.location],
          ["Total marks", String(e.maxMarks)],
          ["Passing marks", String(A.passingMarks(e))],
        ],
      }));
  if (page === "Exams")
    return A.studentExams(d, actor.id).map(({ exam: e, mark }) => ({
      id: e.id,
      kind: "student-exam",
      title: e.title,
      info: `${e.subject} · ${M.dateLabel(e.date)}`,
      extra: mark ? `${mark.score} / ${e.maxMarks}` : e.location,
      status: e.published
        ? mark
          ? "Result published"
          : "Result unavailable"
        : e.date > M.today()
          ? "Upcoming"
          : "Awaiting results",
      fields: [
        ["Subject", e.subject],
        ["Class", cl(e.classId)],
        ["Date", M.dateLabel(e.date)],
        ["Location", e.location],
        ["Total marks", String(e.maxMarks)],
        ["Passing marks", String(A.passingMarks(e))],
        ...(mark
          ? [
              [
                "Result",
                mark.score >= A.passingMarks(e) ? "Pass" : "Fail",
              ] as [string, string],
            ]
          : []),
        ...(mark
          ? ([
              ["Marks", `${mark.score} / ${e.maxMarks}`],
              ["Feedback", mark.feedback || "—"],
            ] as [string, string][])
          : []),
      ],
    }));
  if (page === "Academic record") {
    const exams = A.studentExams(d, actor.id)
      .filter((e) => e.mark)
      .map(({ exam: e, mark }) => ({
        id: e.id,
        kind: "student-exam",
        title: e.title,
        info: `${e.subject} · ${M.dateLabel(e.date)}`,
        extra: "Exam result",
        status: `${mark!.score} / ${e.maxMarks}`,
        fields: [
          ["Date", M.dateLabel(e.date)],
          ["Marks", `${mark!.score} / ${e.maxMarks}`],
          ["Feedback", mark!.feedback || "—"],
        ] as [string, string][],
      }));
    const homework = ownHomeworks.flatMap((h) => {
      const s = d.academic.submissions.find(
        (s) =>
          s.homeworkId === h.id &&
          s.studentId === actor.id &&
          s.score !== undefined,
      );
      return s
        ? [
            {
              id: h.id,
              kind: "homework",
              title: h.title,
              info: `${h.subject} · reviewed ${M.dateLabel(s.gradedOn || s.submittedOn)}`,
              extra: "Homework result",
              status: `${s.score} / ${h.maxMarks}`,
              fields: [
                ["Date", M.dateLabel(s.gradedOn || s.submittedOn)],
                ["Marks", `${s.score} / ${h.maxMarks}`],
                ["Feedback", s.feedback],
              ] as [string, string][],
            },
          ]
        : [];
    });
    return [...exams, ...homework];
  }
  if (page === "Books")
    return d.books.map((b) => {
      const loans = d.loans.filter(
        (l) => l.bookId === b.id && l.studentId === actor.id && !l.returned,
      );
      return {
        id: b.id,
        kind: "book",
        title: b.title,
        info: b.author,
        extra: `${M.availableCopies(d, b.id)} of ${b.copies} copies available`,
        status:
          !teacher && loans.length
            ? loans[0].due < M.today()
              ? "Overdue loan"
              : "Borrowed by you"
            : "Library title",
        fields: [
          ["Author", b.author],
          ["ISBN", b.isbn || "—"],
          ["Available copies", String(M.availableCopies(d, b.id))],
        ],
      };
    });
  if (
    page === "Leave" ||
    page === "Leave requests" ||
    page === "Request management"
  )
    return A.ownRequests(d, actor)
      .filter((r) =>
        page === "Request management"
          ? r.name === "Book request"
          : r.name !== "Book request",
      )
      .map((r) => ({
        id: r.id,
        kind: "request",
        title: r.name,
        info: `${M.dateLabel(r.from)} – ${M.dateLabel(r.to)}`,
        extra: r.reason,
        status: r.status,
        fields: [
          ["Applicant", r.person],
          ["From", M.dateLabel(r.from)],
          ["To", M.dateLabel(r.to)],
          ["Reason", r.reason],
          ["Management note", r.decisionNote || "Awaiting management review"],
          ...(r.decidedOn
            ? [["Reviewed on", M.dateLabel(r.decidedOn)] as [string, string]]
            : []),
        ],
      }));
  if (page === "Fees")
    return d.fees
      .filter((f) => f.studentId === actor.id)
      .map((f) => ({
        id: f.id,
        kind: "fee",
        title: `${f.month} fee voucher`,
        info: student?.name || "",
        extra: `Balance ${M.currency(M.balance(f))}`,
        status:
          M.balance(f) === 0 ? "Paid" : M.paid(f) > 0 ? "Part paid" : "Unpaid",
        fields: [
          ["Student", student?.name || ""],
          ["Month", f.month],
          ["Amount", M.currency(f.amount)],
          ["Paid", M.currency(M.paid(f))],
          ["Balance", M.currency(M.balance(f))],
        ],
      }));
  if (page === "Attendance")
    return A.studentAttendance(d, actor.id).map((r) => ({
      id: r.id,
      kind: "attendance",
      title: M.dateLabel(r.date),
      info: cl(r.classId),
      extra: "Saved class register",
      status: r.mark,
      fields: [
        ["Student", student?.name || ""],
        ["Class", cl(r.classId)],
        ["Date", M.dateLabel(r.date)],
        ["Attendance", r.mark],
      ],
    }));
  if (page === "Timetable")
    return d.academic.lessons
      .filter((l) => l.classId === student?.classId)
      .sort((a, b) => a.start.localeCompare(b.start))
      .map((l) => ({
        id: l.id,
        kind: "lesson",
        title: l.subject,
        info: `${l.start} – ${l.end} · ${l.room}`,
        extra: staff(l.teacherId),
        status: "Lesson",
        fields: [
          ["Class", cl(l.classId)],
          ["Teacher", staff(l.teacherId)],
          [
            "Day",
            [
              "Sunday",
              "Monday",
              "Tuesday",
              "Wednesday",
              "Thursday",
              "Friday",
              "Saturday",
            ][l.weekday],
          ],
          ["Room", l.room],
          ["Start", l.start],
          ["End", l.end],
        ],
      }));
  if (page === "Reports")
    return classes.map((c) => {
      const students = d.students.filter(
          (s) => s.classId === c.id && s.status === "Active",
        ),
        register = d.registers.find(
          (r) => r.classId === c.id && r.date === M.today(),
        ),
        marked = students.filter((s) => register?.marks[s.id]),
        present = marked.filter((s) =>
          ["Present", "Late"].includes(register!.marks[s.id]),
        );
      return {
        id: c.id,
        kind: "report",
        title: c.name,
        info: `Attendance · ${M.dateLabel(M.today())}`,
        extra: `${present.length} present / ${marked.length} marked · ${students.length} enrolled`,
        status: marked.length
          ? `${Math.round((present.length / marked.length) * 100)}% present`
          : "Not marked",
        fields: [
          ["Active students", String(students.length)],
          ["Marked", String(marked.length)],
          ["Present (including late)", String(present.length)],
          ["Unmarked", String(students.length - marked.length)],
        ],
      };
    });
  if (page === "Calendar")
    return [...d.events]
      .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))
      .map((e) => ({
        id: e.id,
        kind: "event",
        title: e.title,
        info: `${M.dateLabel(e.date)} · ${e.time}`,
        extra: e.location,
        status: e.date < M.today() ? "Past event" : "School event",
        fields: [
          ["Date", M.dateLabel(e.date)],
          ["Time", e.time],
          ["Location", e.location],
          ["Notes", e.note || "—"],
        ],
      }));
  if (page === "Notice board")
    return A.visibleNotices(d, actor.role).map((n) => ({
      id: n.id,
      kind: "notice",
      title: n.title,
      info: `${n.audience} · ${M.dateLabel(n.date)}`,
      extra: n.content,
      status: "Published",
      fields: [
        ["Audience", n.audience],
        ["Date", M.dateLabel(n.date)],
        ["Content", n.content],
      ],
    }));
  return [];
}
export function PortalWorkspace({
  role,
  demo = false,
  onSettings,
  onRoleChange,
  lockedPersonId,
  onLogout,
}: {
  role: ActorRole;
  demo?: boolean;
  onSettings: () => void;
  onRoleChange: (r: Role) => void;
  lockedPersonId?: string;
  onLogout: () => void;
}) {
  const menu = role === "Teacher" ? teacherPages : studentPages;
  const [data, setData] = useState<A.SchoolData | null>(null),
    [personId, setPersonId] = useState(""),
    [page, setPage] = useState("Dashboard"),
    [search, setSearch] = useState(""),
    [filter, setFilter] = useState("All"),
    [mobile, setMobile] = useState(false),
    [target, setTarget] = useState<Target | null>(null),
    [detail, setDetail] = useState<string | null>(null),
    [error, setError] = useState(""),
    [toast, setToast] = useState(""),
    [loadError, setLoadError] = useState(""),
    [weekday, setWeekday] = useState(
      new Date(`${M.today()}T12:00:00Z`).getUTCDay(),
    );
  useEffect(() => {
    function restore() {
      try {
        const next = readSchool();
        setData(next);
        const route = window.location.hash.slice(1),
          [path, q] = route.split("?");
        const requested = new URLSearchParams(q).get("person");
        const people =
          role === "Teacher"
            ? next.teachers.filter((t) => t.status !== "Inactive")
            : next.students.filter((s) => s.status === "Active");
        const fallback = role === "Teacher" ? "t1" : "s1";
        setPersonId(
          lockedPersonId || people.find((p) => p.id === requested)?.id ||
            people.find((p) => p.id === fallback)?.id ||
            people[0]?.id ||
            "",
        );
        setPage(
          (role === "Student" && path.split("/")[1] === "academic-record"
            ? "Result card"
            : menu.find((p) => slug(p.name) === path.split("/")[1])?.name) ||
            "Dashboard",
        );
        setSearch("");
        setFilter("All");
        setDetail(new URLSearchParams(q).get("record"));
        setTarget(null);
        setError("");
        setMobile(false);
        setLoadError("");
        window.scrollTo({ top: 0, behavior: "instant" });
      } catch (e) {
        setLoadError(
          e instanceof Error ? e.message : "Browser storage is unavailable.",
        );
      }
    }
    function hash() {
      if (window.location.hash === "#portal-main") return;
      restore();
    }
    function shared(e: StorageEvent) {
      if (e.key === A.SCHOOL_KEY) {
        try {
          setData(readSchool());
        } catch (e) {
          setLoadError(
            e instanceof Error
              ? e.message
              : "Could not read updated school records.",
          );
        }
      }
    }
    restore();
    window.addEventListener("hashchange", hash);
    window.addEventListener("storage", shared);
    const synced = (e: Event) => setData((e as CustomEvent<A.SchoolData>).detail);
    const saved = (e: Event) => setToast((e as CustomEvent<string>).detail);
    window.addEventListener("school-snapshot", synced);
    window.addEventListener("school-saved", saved);
    return () => {
      window.removeEventListener("school-snapshot", synced);
      window.removeEventListener("school-saved", saved);
      window.removeEventListener("hashchange", hash);
      window.removeEventListener("storage", shared);
    };
  }, [role]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 4200);
    return () => clearTimeout(t);
  }, [toast]);
  useEffect(() => {
    if (!mobile) return;
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobile(false);
    };
    document.addEventListener("keydown", escape);
    return () => {
      document.body.style.overflow = old;
      document.removeEventListener("keydown", escape);
    };
  }, [mobile]);
  const actor: A.Actor = { role, id: personId },
    person = data
      ? (role === "Teacher" ? data.teachers : data.students).find(
          (p) => p.id === personId && p.status !== "Inactive",
        )
      : undefined,
    ownClasses = data ? A.teacherClasses(data, personId) : [];
  function go(p: string, id = personId) {
    if (lockedPersonId) id = lockedPersonId;
    window.location.hash = `${role.toLowerCase()}/${slug(p)}?person=${encodeURIComponent(id)}`;
    setPage(p);
    setPersonId(id);
    setTarget(null);
    setDetail(null);
    setError("");
    setSearch("");
    setFilter("All");
    setMobile(false);
  }
  function commit(fn: (d: A.SchoolData) => M.ManagementData, message: string) {
    try {
      const latest = readSchool();
      if (role === "Teacher") A.requireTeacher(latest, actor);
      else A.requireStudent(latest, actor);
      const next = A.ensureAcademic(fn(latest));
      schoolRecords.setItem(A.SCHOOL_KEY, JSON.stringify(next), message);
      setData(next);
      setError("");
      return true;
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Could not save changes. Please try again.",
      );
      return false;
    }
  }
  function open(t: Target) {
    const returnTo = detail || undefined;
    setDetail(null);
    setError("");
    setTarget({ ...t, returnTo });
  }
  const rows = data ? portalRows(data, actor, page, weekday) : [],
    filtered = rows.filter(
      (r) =>
        `${r.title} ${r.info} ${r.extra}`
          .toLowerCase()
          .includes(search.toLowerCase()) &&
        (filter === "All" || r.status === filter),
    ),
    selected = rows.find((r) => r.id === detail);
  const action: Target["kind"] | undefined =
    role === "Teacher"
      ? page === "Homework"
        ? "homework"
        : page === "Exam management"
          ? "exam"
          : page === "Leave requests"
            ? "leave"
            : page === "Request management"
              ? "book-request"
              : undefined
      : page === "Leave"
        ? "leave"
        : undefined;
  return (
    <div className="shell management portal">
      <a className="management-skip" href="#portal-main">
        Skip to content
      </a>
      <aside className={`sidebar ${mobile ? "open" : ""}`}>
        <div className="brand">
          <span className="brandmark">
            <GraduationCap size={21} />
          </span>
          <span>
            <b>Tauheed School</b>
            <small>{role} workspace</small>
          </span>
          <button
            className="close-mobile icon"
            aria-label="Close menu"
            onClick={() => setMobile(false)}
          >
            <X size={20} />
          </button>
        </div>
        {!lockedPersonId && <label className="campus-select">
          <span>Preview person</span>
          <select
            aria-label="Preview person"
            value={personId}
            onChange={(e) => go("Dashboard", e.target.value)}
          >
            {data &&
              (role === "Teacher"
                ? data.teachers.filter((t) => t.status !== "Inactive")
                : data.students.filter((s) => s.status === "Active")
              ).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
          </select>
        </label>}
        <nav aria-label={`${role} navigation`}>
          {menu.map((p) => (
            <button
              className={`navitem ${page === p.name ? "selected" : ""}`}
              key={p.name}
              aria-current={page === p.name ? "page" : undefined}
              onClick={() => go(p.name)}
            >
              <p.icon size={18} />
              {p.name}
            </button>
          ))}
        </nav>
        <div className="sidebar-footer">
          <div className="user-card">
            <span className="avatar">
              {person?.name
                .split(" ")
                .slice(0, 2)
                .map((n) => n[0])
                .join("") || "—"}
            </span>
            <span>
              <b>{person?.name || "Choose a person"}</b>
              <small>{role} preview</small>
            </span>
          </div>
        </div>
      </aside>
      {mobile && (
        <button
          className="scrim"
          aria-label="Close menu"
          onClick={() => setMobile(false)}
        />
      )}
      <main className="main" id="portal-main" inert={mobile}>
        <header className="topbar">
          <button
            className="open-mobile icon"
            aria-label="Open menu"
            onClick={() => setMobile(true)}
          >
            <Menu size={20} />
          </button>
          <div className="crumb">
            <span className="portal-crumb-root">Tauheed School</span>
            <ChevronRight size={14} />
            <b>{page}</b>
          </div>
          <div className="top-right">
            <label className="role-switch">
              <span>Switch role</span>
              <select
                aria-label="Switch role"
                value={role}
                onChange={(e) => onRoleChange(e.target.value as Role)}
              >
                <option>Management</option>
                <option>Teacher</option>
                <option>Student</option>
                <option>Principal</option>
                <option>IT</option>
              </select>
            </label>
            <button
              className="icon"
              aria-label="Open notices"
              onClick={() => go("Notice board")}
            >
              <Bell size={18} />
            </button>
            {!demo && <button className="icon" aria-label="Account settings" title="Account settings" onClick={onSettings}><Users size={18} /></button>}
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
          {!(
            (page === "My classes" || page === "Exam management") &&
            selected
          ) && (
            <>
              <div className="pagehead">
                <div>
                  <div className="eyebrow">
                    {role.toUpperCase()} WORKSPACE
                    <span className="demo-pill">{demo ? "Demo workspace" : "Live workspace"}</span>
                  </div>
                  <h1>
                    {page === "Dashboard"
                      ? `Welcome, ${person?.name.split(" ")[0] || role.toLowerCase()}`
                      : page}
                  </h1>
                  <p>
                    {page === "Dashboard"
                      ? "Your classes, tasks and school updates in one place."
                      : page === "Fees"
                        ? "Your vouchers and recorded payments. Contact the school office to make a payment."
                        : page === "Homework"
                          ? role === "Teacher"
                            ? "Set work, review responses and share marks with your students."
                            : "Read your assignments, submit a response and view teacher feedback."
                          : page === "Exam management"
                            ? "Schedule exams, enter marks and publish results when complete."
                            : page === "Attendance"
                              ? role === "Teacher"
                                ? "Registers for your assigned classes only."
                                : "Your attendance from registers saved by teachers and Management."
                              : page === "Books"
                                ? "Shared school catalogue. The library office manages issuing and returns."
                                : page === "Notice board"
                                  ? "Published announcements for your audience."
                                  : page === "My profile"
                                    ? "Your details from the shared school record."
                                    : "Your records and information from the school workspace."}
                  </p>
                </div>
                {action && (
                  <button
                    className="primary"
                    onClick={() => open({ kind: action })}
                  >
                    <Plus size={17} />
                    {action === "homework"
                      ? "Set homework"
                      : action === "exam"
                        ? "Schedule exam"
                        : action === "book-request"
                          ? "Request books"
                          : "Apply for leave"}
                  </button>
                )}
              </div>
            </>
          )}
          {error && !target && !selected && <ErrorMessage error={error} />}
          {loadError ? (
            <ErrorMessage error={loadError} />
          ) : !data ? (
            <p role="status">Loading shared school records…</p>
          ) : !person ? (
            <Empty>
              No active {role.toLowerCase()} record is available. Create or
              activate one in Management.
            </Empty>
          ) : page === "Exam management" && selected && role === "Teacher" ? (
            <ExamMarksPage
              key={selected.id}
              data={data}
              actor={actor}
              examId={selected.id}
              onBack={() => go("Exam management")}
              commit={commit}
              error={error}
            />
          ) : page === "My classes" && selected ? (
            <ClassDetail
              key={selected.id}
              data={data}
              id={selected.id}
              onBack={() => go("My classes")}
            />
          ) : page === "Result card" || page === "Result cards" ? (
            <ResultCardsWorkspace data={data} actor={actor} />
          ) : page === "Dashboard" ? (
            <PortalDashboard data={data} actor={actor} go={go} />
          ) : page === "My profile" ? (
            <Profile data={data} actor={actor} open={open} />
          ) : page === "Attendance" && role === "Teacher" ? (
            <Attendance
              key={personId}
              data={data}
              campus=""
              allowedClassIds={ownClasses.map((c) => c.id)}
              commit={(fn, message) => commit((d) => fn(d), message)}
              saveRegister={(base, classId, date, marks) =>
                A.saveTeacherRegister(
                  A.ensureAcademic(base),
                  actor,
                  classId,
                  date,
                  marks,
                )
              }
            />
          ) : (
            <>
              {page === "Fees" && (
                <div className="management-summary">
                  <span>
                    Issued
                    <b>
                      {M.currency(
                        data.fees
                          .filter((f) => f.studentId === actor.id)
                          .reduce((n, f) => n + f.amount, 0),
                      )}
                    </b>
                  </span>
                  <span>
                    Paid
                    <b>
                      {M.currency(
                        data.fees
                          .filter((f) => f.studentId === actor.id)
                          .reduce((n, f) => n + M.paid(f), 0),
                      )}
                    </b>
                  </span>
                  <span>
                    Balance
                    <b>
                      {M.currency(
                        data.fees
                          .filter((f) => f.studentId === actor.id)
                          .reduce((n, f) => n + M.balance(f), 0),
                      )}
                    </b>
                  </span>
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
                    download(
                      `school-${role.toLowerCase()}-${slug(page)}-${M.today()}`,
                      [
                        ["Title", "Details", "Information", "Status"],
                        ...filtered.map((r) => [
                          r.title,
                          r.info,
                          r.extra,
                          r.status,
                        ]),
                      ],
                    )
                  }
                >
                  <Download size={15} />
                  Export CSV
                </button>
              </div>
              {role === "Student" && page === "Academic record" && (
                <ResultsChart data={data} studentId={actor.id} />
              )}
              {page === "Timetable" ? (
                <WeekTimetable
                  data={data}
                  lessons={data.academic.lessons.filter((l) =>
                    filtered.some((r) => r.id === l.id),
                  )}
                  onOpen={(id) => {
                    setDetail(id);
                    setError("");
                  }}
                />
              ) : (
                <SchoolRecords
                  page={page}
                  rows={filtered}
                  data={data}
                  role={role}
                  actorId={actor.id}
                  onOpen={(id) => {
                    if (page === "My classes" || page === "Exam management")
                      window.location.hash = `teacher/${slug(page)}?person=${encodeURIComponent(actor.id)}&record=${encodeURIComponent(id)}`;
                    setDetail(id);
                    setError("");
                  }}
                />
              )}
              <div className="tablefoot">
                <span>
                  Showing {filtered.length} of {rows.length} records
                </span>
              </div>
            </>
          )}
          <footer className="footer">
            <span>Tauheed School · {person?.name || role}</span>
            <span>School records · synced with Supabase</span>
          </footer>
        </div>
      </main>
      {data && target?.kind === "exam" && (
        <Modal
          title="Schedule an exam"
          onClose={() => {
            setTarget(null);
            setError("");
          }}
        >
          <ExamPlanner
            data={data}
            actor={actor}
            commit={commit}
            error={error}
            onClose={() => {
              setTarget(null);
              setError("");
            }}
          />
        </Modal>
      )}
      {data && target && target.kind !== "exam" && (
        <PortalForm
          key={personId + target.kind + (target.id || "")}
          data={data}
          actor={actor}
          target={target}
          commit={commit}
          error={error}
          onClose={() => {
            setDetail(target.returnTo || null);
            setTarget(null);
            setError("");
          }}
        />
      )}
      {data &&
        selected &&
        page !== "My classes" &&
        page !== "Exam management" && (
          <PortalDetail
            key={personId + selected.kind + selected.id}
            data={data}
            actor={actor}
            row={selected}
            commit={commit}
            open={open}
            error={error}
            onClose={() => {
              setDetail(null);
              setError("");
            }}
          />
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
type ActorRole = "Teacher" | "Student";
function PortalDashboard({
  data: d,
  actor: a,
  go,
}: {
  data: A.SchoolData;
  actor: A.Actor;
  go: (p: string) => void;
}) {
  const teacher = a.role === "Teacher",
    classes = A.teacherClasses(d, a.id),
    student = d.students.find((s) => s.id === a.id),
    homework = d.academic.homework.filter((h) =>
      teacher
        ? h.teacherId === a.id && classes.some((c) => c.id === h.classId)
        : h.classId === student?.classId,
    ),
    pending = teacher
      ? d.academic.submissions.filter(
          (s) =>
            s.score === undefined &&
            homework.some((h) => h.id === s.homeworkId),
        ).length
      : homework.filter(
          (h) =>
            !d.academic.submissions.some(
              (s) => s.homeworkId === h.id && s.studentId === a.id,
            ),
        ).length,
    attendance = teacher ? [] : A.studentAttendance(d, a.id),
    present = attendance.filter((r) =>
      ["Present", "Late"].includes(r.mark),
    ).length,
    fees = d.fees.filter((f) => f.studentId === a.id),
    requests = A.ownRequests(d, a);
  const cards = teacher
    ? [
        {
          label: "Assigned classes",
          value: String(classes.length),
          hint: "Class teacher or subject assignment",
          page: "My classes",
          icon: BookMarked,
        },
        {
          label: "Active students",
          value: String(
            d.students.filter(
              (s) =>
                s.status === "Active" &&
                classes.some((c) => c.id === s.classId),
            ).length,
          ),
          hint: "Across your assigned classes",
          page: "My students",
          icon: GraduationCap,
        },
        {
          label: "Responses to review",
          value: String(pending),
          hint: "Submitted work awaiting marks",
          page: "Homework",
          icon: BookOpen,
        },
        {
          label: "Registers today",
          value: `${d.registers.filter((r) => r.date === M.today() && classes.some((c) => c.id === r.classId)).length} / ${classes.length}`,
          hint: "Saved class registers",
          page: "Attendance",
          icon: ClipboardCheck,
        },
      ]
    : [
        {
          label: "Attendance",
          value: attendance.length
            ? `${Math.round((present / attendance.length) * 100)}%`
            : "Not marked",
          hint: `${present} present / ${attendance.length} marked days`,
          page: "Attendance",
          icon: ClipboardCheck,
        },
        {
          label: "Homework to do",
          value: String(pending),
          hint: "Your class assignments",
          page: "Homework",
          icon: BookOpen,
        },
        {
          label: "Fee balance",
          value: M.currency(fees.reduce((n, f) => n + M.balance(f), 0)),
          hint: "Payments are recorded by the office",
          page: "Fees",
          icon: Wallet,
        },
        {
          label: "Published exam results",
          value: String(A.studentExams(d, a.id).filter((e) => e.mark).length),
          hint: "Your released results only",
          page: "Exams",
          icon: GraduationCap,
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
            {teacher
              ? "A clear view of your teaching day."
              : "Your next step starts here."}
          </h2>
          <p>
            {teacher
              ? "Manage your assigned classes, review work and share results when ready."
              : `${d.classes.find((c) => c.id === student?.classId)?.name || "Class not assigned"} · ${pending} assignments awaiting your response.`}
          </p>
          <button onClick={() => go("Homework")}>
            {teacher ? "Review homework" : "Open homework"}
            <ArrowRight size={16} />
          </button>
        </div>
      </section>
      <div className="section-title">
        <div>
          <h2>{teacher ? "Teaching at a glance" : "Your school record"}</h2>
          <p>Based on shared school records</p>
        </div>
      </div>
      <div className="stats">
        {cards.map((c) => (
          <article className="stat" key={c.label}>
            <span className="stat-icon purple">
              <c.icon size={19} />
            </span>
            <small>{c.label}</small>
            <b>{c.value}</b>
            <span className="stat-note">{c.hint}</span>
            <button aria-label={`View ${c.label}`} onClick={() => go(c.page)}>
              <ArrowUpRight size={17} />
            </button>
          </article>
        ))}
      </div>
      <DashboardCharts data={d} actor={a} />
      <div className="dash-grid">
        <section className="dash-card">
          <div className="card-head">
            <div>
              <h3>Next steps</h3>
              <p>Tasks and requests that are yours</p>
            </div>
          </div>
          <div className="quick-list">
            {[
              {
                name: teacher ? "Attendance" : "Timetable",
                info: teacher
                  ? "Open your class registers"
                  : "Check the weekly lesson schedule",
                icon: CalendarDays,
              },
              {
                name: teacher ? "Leave requests" : "Leave",
                info: `${requests.filter((r) => r.status === "Pending").length} requests awaiting Management`,
                icon: ShieldCheck,
              },
              {
                name: "Notice board",
                info: `${A.visibleNotices(d, a.role).length} published notices for your audience`,
                icon: Bell,
              },
            ].map((r) => (
              <button key={r.name} onClick={() => go(r.name)}>
                <span>
                  <r.icon size={18} />
                </span>
                <span>
                  <b>{r.name}</b>
                  <small>{r.info}</small>
                </span>
                <ArrowRight size={16} />
              </button>
            ))}
          </div>
        </section>
        <section className="dash-card">
          <div className="card-head">
            <div>
              <h3>Coming up at school</h3>
              <p>Upcoming events and important dates</p>
            </div>
          </div>
          <div className="sv-dashboard-events">
            {d.events
              .filter((e) => e.date >= M.today())
              .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))
              .slice(0, 3)
              .map((e) => (
                <button key={e.id} onClick={() => go("Calendar")}>
                  <CalendarDays size={19} />
                  <span>
                    <b>{e.title}</b>
                    <small>
                      {M.dateLabel(e.date)} · {e.time} · {e.location}
                    </small>
                  </span>
                  <ArrowRight size={16} />
                </button>
              ))}
            {!d.events.some((e) => e.date >= M.today()) && (
              <p className="scope-note">
                No upcoming events scheduled. Check the calendar for past school
                events.
              </p>
            )}
          </div>
          <button className="sv-text-button" onClick={() => go("Calendar")}>
            View school calendar <ArrowRight size={14} />
          </button>
        </section>
      </div>
    </>
  );
}
function Profile({
  data: d,
  actor: a,
  open,
}: {
  data: A.SchoolData;
  actor: A.Actor;
  open: (t: Target) => void;
}) {
  const teacher = d.teachers.find((t) => t.id === a.id),
    student = d.students.find((s) => s.id === a.id);
  const fields: [string, string][] =
    a.role === "Teacher" && teacher
      ? [
          ["Name", teacher.name],
          ["Subject", teacher.subject],
          [
            "Campus",
            d.branches.find((b) => b.id === teacher.branchId)?.name || "—",
          ],
          ["Phone", teacher.phone || "Not provided"],
          ["Email", teacher.email || "Not provided"],
          ["Status", teacher.status],
        ]
      : student
        ? [
            ["Name", student.name],
            [
              "Class",
              d.classes.find((c) => c.id === student.classId)?.name ||
                "Unassigned",
            ],
            ["Roll number", student.roll],
            ["Father name", student.fatherName || "Not provided"],
            ["Guardian", student.guardian],
            ["Guardian phone", student.phone],
            ["Status", student.status],
          ]
        : [];
  return (
    <section className="dash-card sv-profile">
      <div className="sv-profile-heading">
        <span className="sv-profile-avatar">
          {(teacher?.name || student?.name || "School")
            .split(" ")
            .slice(0, 2)
            .map((n) => n[0])
            .join("")}
        </span>
        <div>
          <span className="sv-overline">{a.role} PROFILE</span>
          <h2>{teacher?.name || student?.name}</h2>
          <p>
            {a.role === "Teacher"
              ? teacher?.subject
              : d.classes.find((c) => c.id === student?.classId)?.name}
          </p>
        </div>
        <Badge text={teacher?.status || student?.status || "Active"} />
      </div>
      <div className="management-detail">
        <dl>
          {fields.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        {a.role === "Teacher" ? (
          <div className="dialog-actions">
            <button
              className="primary"
              onClick={() => open({ kind: "profile" })}
            >
              Edit contact details
            </button>
          </div>
        ) : (
          <p className="scope-note">
            Contact the school office to correct your name, class or guardian
            details.
          </p>
        )}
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
};
function PortalForm({
  data: d,
  actor: a,
  target: t,
  commit,
  error,
  onClose,
}: {
  data: A.SchoolData;
  actor: A.Actor;
  target: Target;
  commit: Commit;
  error: string;
  onClose: () => void;
}) {
  const teacher = d.teachers.find((x) => x.id === a.id),
    classes = A.teacherClasses(d, a.id),
    submission = d.academic.submissions.find((s) => s.id === t.id),
    homework = d.academic.homework.find(
      (h) => h.id === (t.kind === "grade" ? submission?.homeworkId : t.id),
    ),
    exam = d.academic.exams.find((e) => e.id === t.id),
    examStudents = d.students.filter(
      (s) => s.classId === exam?.classId && s.status === "Active",
    );
  const initialStudent = t.studentId || examStudents[0]?.id || "",
    existingMark = d.academic.marks.find(
      (m) => m.examId === exam?.id && m.studentId === initialStudent,
    ),
    ownSubmission = d.academic.submissions.find(
      (s) => s.homeworkId === t.id && s.studentId === a.id,
    );
  const [values, setValues] = useState<Record<string, string>>({
    classId: classes[0]?.id || "",
    subject: teacher?.subject || "",
    due: M.today(),
    date: M.today(),
    from: M.today(),
    to: M.today(),
    maxMarks: t.kind === "exam" ? "100" : "10",
    bookId: t.kind === "book-request" && t.id ? t.id : d.books[0]?.id || "",
    copies: "1",
    phone: teacher?.phone || "",
    email: teacher?.email || "",
    text: ownSubmission?.text || "",
    score:
      t.kind === "grade"
        ? submission?.score === undefined
          ? ""
          : String(submission.score)
        : existingMark?.score === undefined
          ? ""
          : String(existingMark.score),
    feedback:
      t.kind === "grade"
        ? submission?.feedback || ""
        : existingMark?.feedback || "",
    studentId: initialStudent,
  });
  const set = (key: string, value: string) =>
    setValues((old) => {
      if (key === "studentId" && t.kind === "exam-mark") {
        const m = d.academic.marks.find(
          (m) => m.examId === exam?.id && m.studentId === value,
        );
        return {
          ...old,
          studentId: value,
          score: m?.score === undefined ? "" : String(m.score),
          feedback: m?.feedback || "",
        };
      }
      return { ...old, [key]: value };
    });
  const classField: Field = {
      key: "classId",
      label: "Assigned class",
      required: true,
      options: classes.map((c) => ({ value: c.id, label: c.name })),
    },
    fields: Field[] = [];
  if (t.kind === "homework" || t.kind === "exam") {
    fields.push(
      {
        key: "title",
        label: t.kind === "homework" ? "Homework title" : "Exam title",
        required: true,
      },
      classField,
      { key: "subject", label: "Subject", required: true },
      {
        key: "maxMarks",
        label: "Maximum marks",
        type: "number",
        min: "1",
        max: "1000",
        step: "1",
        required: true,
      },
    );
    if (t.kind === "homework")
      fields.push(
        { key: "due", label: "Due date", type: "date", required: true },
        {
          key: "instructions",
          label: "Instructions",
          type: "textarea",
          required: true,
        },
      );
    else
      fields.push(
        { key: "date", label: "Exam date", type: "date", required: true },
        { key: "location", label: "Room / location", required: true },
      );
  }
  if (t.kind === "leave")
    fields.push(
      { key: "from", label: "From date", type: "date", required: true },
      {
        key: "to",
        label: "To date",
        type: "date",
        min: values.from,
        required: true,
      },
      { key: "reason", label: "Reason", type: "textarea", required: true },
    );
  if (t.kind === "book-request")
    fields.push(
      classField,
      {
        key: "bookId",
        label: "Book",
        required: true,
        options: d.books.map((b) => ({ value: b.id, label: b.title })),
      },
      {
        key: "copies",
        label: "Copies requested",
        type: "number",
        min: "1",
        max: "100",
        step: "1",
        required: true,
      },
      { key: "reason", label: "Reason", type: "textarea", required: true },
    );
  if (t.kind === "profile")
    fields.push(
      { key: "phone", label: "Contact phone", type: "tel", required: true },
      { key: "email", label: "Email", type: "email" },
    );
  if (t.kind === "submission")
    fields.push({
      key: "text",
      label: "Your response",
      type: "textarea",
      required: true,
    });
  if (t.kind === "exam-mark")
    fields.push({
      key: "studentId",
      label: "Student",
      required: true,
      options: examStudents.map((s) => ({
        value: s.id,
        label: `${s.name} · Roll ${s.roll}`,
      })),
    });
  if (t.kind === "grade" || t.kind === "exam-mark")
    fields.push(
      {
        key: "score",
        label: `Marks (out of ${t.kind === "grade" ? homework?.maxMarks : exam?.maxMarks})`,
        type: "number",
        min: "0",
        max: String(
          (t.kind === "grade" ? homework?.maxMarks : exam?.maxMarks) || 0,
        ),
        step: ".01",
        required: true,
      },
      {
        key: "feedback",
        label: "Feedback",
        type: "textarea",
        required: t.kind === "grade",
      },
    );
  const titles = {
    homework: "Set homework",
    exam: "Schedule an exam",
    leave: "Apply for leave",
    "book-request": "Request library books",
    profile: "Edit your contact details",
    submission: ownSubmission ? "Update your response" : "Submit homework",
    grade: "Review homework",
    "exam-mark": "Enter exam marks",
  };
  function submit(e: React.FormEvent) {
    e.preventDefault();
    const v = (k: string) => (values[k] || "").trim(),
      n = (k: string) => Number(v(k));
    let fn: (d: A.SchoolData) => M.ManagementData;
    if (t.kind === "homework")
      fn = (data) =>
        A.createHomework(data, a, {
          title: v("title"),
          classId: v("classId"),
          subject: v("subject"),
          due: v("due"),
          maxMarks: n("maxMarks"),
          instructions: v("instructions"),
        });
    else if (t.kind === "exam")
      fn = (data) =>
        A.createExam(data, a, {
          title: v("title"),
          classId: v("classId"),
          subject: v("subject"),
          date: v("date"),
          maxMarks: n("maxMarks"),
          location: v("location"),
        });
    else if (t.kind === "leave" || t.kind === "book-request")
      fn = (data) =>
        A.sendRequest(data, a, {
          kind: t.kind === "leave" ? "Leave" : "Book request",
          from: t.kind === "leave" ? v("from") : M.today(),
          to: t.kind === "leave" ? v("to") : M.today(),
          reason: v("reason"),
          ...(t.kind === "book-request"
            ? {
                classId: v("classId"),
                bookId: v("bookId"),
                copies: n("copies"),
              }
            : {}),
        });
    else if (t.kind === "profile")
      fn = (data) =>
        A.updateTeacherProfile(data, a, {
          phone: v("phone"),
          email: v("email"),
        });
    else if (t.kind === "submission")
      fn = (data) => A.submitHomework(data, a, t.id!, v("text"));
    else if (t.kind === "grade")
      fn = (data) => A.gradeHomework(data, a, t.id!, n("score"), v("feedback"));
    else
      fn = (data) =>
        A.recordExamMark(
          data,
          a,
          t.id!,
          v("studentId"),
          n("score"),
          v("feedback"),
        );
    const message =
      t.kind === "grade"
        ? "Review saved. The student can now see their marks and feedback."
        : t.kind === "exam-mark"
          ? "Marks saved privately. Publish the exam when every student is marked."
          : t.kind === "submission"
            ? "Response submitted to your teacher."
            : t.kind === "leave" || t.kind === "book-request"
              ? "Request sent to Management for review."
              : t.kind === "profile"
                ? "Contact details updated in the school record."
                : "Record saved and available to the assigned class.";
    if (commit(fn, message)) onClose();
  }
  return (
    <Modal title={titles[t.kind]} onClose={onClose}>
      <form className="management-form" onSubmit={submit}>
        <ErrorMessage error={error} />
        {(t.kind === "homework" ||
          t.kind === "exam" ||
          t.kind === "book-request") &&
          !classes.length && (
            <p className="form-help">
              Ask Management to assign you a class before creating this record.
            </p>
          )}
        {t.kind === "submission" && homework && (
          <div className="form-help">
            <strong>{homework.title}</strong>
            <p>{homework.instructions}</p>
            <small>
              Due {M.dateLabel(homework.due)} · {homework.maxMarks} marks
              {homework.due < M.today()
                ? " · Late submissions are accepted and labelled."
                : ""}
            </small>
          </div>
        )}
        {t.kind === "grade" && submission && (
          <div className="form-help">
            <strong>
              {d.students.find((s) => s.id === submission.studentId)?.name} ·{" "}
              {homework?.title}
            </strong>
            <p className="response-text">{submission.text}</p>
          </div>
        )}
        {t.kind === "exam-mark" && exam && (
          <p className="form-help">
            {exam.title} · Marks remain hidden from students until you publish
            the completed exam.
          </p>
        )}
        {t.kind === "leave" && (
          <p className="form-help">
            Applicant:{" "}
            {a.role === "Teacher"
              ? teacher?.name
              : d.students.find((s) => s.id === a.id)?.name}
            . Management will review this request. You cannot approve your own
            request.
          </p>
        )}
        {fields.map((f) => (
          <label key={f.key} className="field">
            {f.label}
            {!f.required && <small> Optional</small>}
            {f.options ? (
              <select
                required={f.required}
                value={values[f.key] || ""}
                onChange={(e) => set(f.key, e.target.value)}
              >
                <option value="">Choose an option</option>
                {f.options.map((o) => (
                  <option value={o.value} key={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            ) : f.type === "textarea" ? (
              <textarea
                rows={t.kind === "submission" ? 7 : 4}
                maxLength={t.kind === "submission" ? 6000 : 3000}
                required={f.required}
                value={values[f.key] || ""}
                onChange={(e) => set(f.key, e.target.value)}
              />
            ) : (
              <input
                type={f.type || "text"}
                required={f.required}
                min={f.min}
                max={f.max}
                step={f.step}
                maxLength={f.type ? undefined : 150}
                value={values[f.key] || ""}
                onChange={(e) => set(f.key, e.target.value)}
              />
            )}
          </label>
        ))}
        <div className="dialog-actions">
          <button className="secondary" type="button" onClick={onClose}>
            Cancel
          </button>
          <button className="primary" type="submit">
            <Check size={16} />
            {t.kind === "submission"
              ? "Submit response"
              : t.kind === "grade"
                ? "Save review"
                : t.kind === "leave" || t.kind === "book-request"
                  ? "Send request"
                  : "Save changes"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
function PortalDetail({
  data: d,
  actor: a,
  row: r,
  commit,
  open,
  error,
  onClose,
}: {
  data: A.SchoolData;
  actor: A.Actor;
  row: Row;
  commit: Commit;
  open: (t: Target) => void;
  error: string;
  onClose: () => void;
}) {
  const teacher = a.role === "Teacher",
    h =
      r.kind === "homework"
        ? d.academic.homework.find((h) => h.id === r.id)
        : undefined,
    exam =
      r.kind === "exam"
        ? d.academic.exams.find((e) => e.id === r.id)
        : undefined,
    submissions = h
      ? d.academic.submissions.filter(
          (s) => s.homeworkId === h.id && (teacher || s.studentId === a.id),
        )
      : [],
    fee =
      r.kind === "fee"
        ? d.fees.find((f) => f.id === r.id && f.studentId === a.id)
        : undefined;
  return (
    <Modal title={r.title} onClose={onClose}>
      <div className="management-detail">
        <div className="print-school">
          <strong>Tauheed School</strong>
          <span>
            {a.role === "Student"
              ? d.students.find((s) => s.id === a.id)?.name
              : d.teachers.find((t) => t.id === a.id)?.name}{" "}
            · {r.title}
          </span>
        </div>
        <ErrorMessage error={error} />
        <Badge text={r.status} />
        <p className="detail-subtitle">{r.info}</p>
        <dl>
          {r.fields.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        {h && (
          <>
            <h3>
              {teacher ? "Student responses" : "Your response and feedback"}
            </h3>
            {submissions.length ? (
              submissions.map((s) => (
                <section className="portal-response" key={s.id}>
                  {teacher && (
                    <strong>
                      {d.students.find((p) => p.id === s.studentId)?.name}
                    </strong>
                  )}
                  <small>
                    Submitted {M.dateLabel(s.submittedOn)}
                    {s.submittedOn > h.due ? " · Late submission" : ""}
                  </small>
                  <p className="response-text">{s.text}</p>
                  {s.score !== undefined ? (
                    <div className="portal-feedback">
                      <b>
                        {s.score} / {h.maxMarks} marks
                      </b>
                      <p className="response-text">{s.feedback}</p>
                      <small>
                        Reviewed {M.dateLabel(s.gradedOn || s.submittedOn)}
                      </small>
                    </div>
                  ) : (
                    <p className="scope-note">Awaiting teacher review.</p>
                  )}
                  {teacher && (
                    <div className="dialog-actions">
                      <button
                        className="primary"
                        onClick={() => open({ kind: "grade", id: s.id })}
                      >
                        {s.score === undefined
                          ? "Review response"
                          : "Update review"}
                      </button>
                    </div>
                  )}
                </section>
              ))
            ) : (
              <p className="scope-note">
                {teacher
                  ? "No students have submitted this assignment yet."
                  : "You have not submitted a response yet."}
              </p>
            )}
            {!teacher && !submissions.some((s) => s.score !== undefined) && (
              <div className="dialog-actions">
                <button
                  className="primary"
                  onClick={() => open({ kind: "submission", id: h.id })}
                >
                  <Plus size={16} />
                  {submissions.length ? "Update response" : "Submit response"}
                </button>
              </div>
            )}
          </>
        )}
        {exam && (
          <>
            <h3>Class marks</h3>
            <p className="scope-note">
              {exam.published
                ? "Published results are locked. Students see only their own result."
                : "Enter marks for every active student. Scores stay private until published."}
            </p>
            {d.students
              .filter(
                (s) => s.classId === exam.classId && s.status === "Active",
              )
              .map((s) => {
                const mark = d.academic.marks.find(
                  (m) => m.examId === exam.id && m.studentId === s.id,
                );
                return (
                  <div className="portal-mark" key={s.id}>
                    <span>
                      <b>{s.name}</b>
                      <small>Roll {s.roll}</small>
                    </span>
                    <strong>
                      {mark ? `${mark.score} / ${exam.maxMarks}` : "Not marked"}
                    </strong>
                    {!exam.published && (
                      <button
                        className="secondary"
                        onClick={() =>
                          open({
                            kind: "exam-mark",
                            id: exam.id,
                            studentId: s.id,
                          })
                        }
                      >
                        {mark ? "Edit marks" : "Enter marks"}
                      </button>
                    )}
                  </div>
                );
              })}
            {!exam.published && (
              <div className="dialog-actions">
                <button
                  className="primary"
                  onClick={() =>
                    commit(
                      (data) => A.publishExam(data, a, exam.id),
                      "Exam results published. Students can now see their own marks.",
                    )
                  }
                >
                  <Check size={16} />
                  Publish results
                </button>
              </div>
            )}
          </>
        )}
        {r.kind === "fee" && fee && (
          <>
            <h3>Payment history</h3>
            {fee.payments.length ? (
              fee.payments.map((p) => (
                <div className="history-line" key={p.id}>
                  <span>
                    {M.dateLabel(p.date)}
                    <small>{p.reference}</small>
                  </span>
                  <b>{M.currency(p.amount)}</b>
                </div>
              ))
            ) : (
              <p className="scope-note">No payments recorded yet.</p>
            )}
            <p className="scope-note">
              Payments are recorded by the school office. Contact Management if
              a receipt is missing or a balance is incorrect.
            </p>
            <div className="dialog-actions">
              <button className="secondary" onClick={() => window.print()}>
                <Printer size={16} />
                Print voucher
              </button>
            </div>
          </>
        )}
        {r.kind === "book" && (
          <>
            <h3>
              {teacher ? "Library requests" : "Your loans for this title"}
            </h3>
            {teacher ? (
              <>
                <p className="scope-note">
                  Request books for an assigned class. Management reviews the
                  request; the library office issues copies separately.
                </p>
                <div className="dialog-actions">
                  <button
                    className="primary"
                    onClick={() => open({ kind: "book-request", id: r.id })}
                  >
                    Request for my class
                  </button>
                </div>
              </>
            ) : (
              <>
                {d.loans.filter(
                  (l) => l.bookId === r.id && l.studentId === a.id,
                ).length ? (
                  d.loans
                    .filter((l) => l.bookId === r.id && l.studentId === a.id)
                    .map((l) => (
                      <div className="history-line" key={l.id}>
                        <span>
                          Issued {M.dateLabel(l.issued)}
                          <small>
                            Due {M.dateLabel(l.due)}
                            {l.returned
                              ? ` · returned ${M.dateLabel(l.returned)}`
                              : ""}
                          </small>
                        </span>
                        <Badge
                          text={
                            l.returned
                              ? "Returned"
                              : l.due < M.today()
                                ? "Overdue"
                                : "On loan"
                          }
                        />
                      </div>
                    ))
                ) : (
                  <p className="scope-note">
                    You do not have a loan of this title. Ask the library office
                    to issue a copy.
                  </p>
                )}
                <p className="scope-note">
                  Only the library office records issuing and returns.
                </p>
              </>
            )}
          </>
        )}
        {teacher && r.kind === "class" && (
          <>
            <h3>Class students</h3>
            {d.students
              .filter((s) => s.classId === r.id)
              .map((s) => (
                <div className="history-line" key={s.id}>
                  <span>
                    {s.name}
                    <small>Roll {s.roll}</small>
                  </span>
                  <Badge text={s.status} />
                </div>
              ))}
          </>
        )}
        {r.kind === "request" && (
          <p className="scope-note">
            Management reviews this request.{" "}
            {r.status === "Pending"
              ? "Your decision will appear here after review."
              : "The recorded decision is shown above."}
          </p>
        )}
        <p className="print-note">
          Tauheed School · demo record · printed {M.dateLabel(M.today())}
        </p>
      </div>
    </Modal>
  );
}
