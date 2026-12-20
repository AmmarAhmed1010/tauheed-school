"use client";
import { useState, type ReactNode } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock3,
  GraduationCap,
  MapPin,
  Wallet,
} from "lucide-react";
import * as M from "@/lib/management";
import * as A from "@/lib/academic";
import * as V from "@/lib/presentation";
import { bookCover } from "@/lib/library-catalog";
import { Badge, AttendanceMark, AttendanceLegend } from "./SchoolBadge";
export type VisualRecord = {
  id: string;
  title: string;
  info: string;
  extra: string;
  status: string;
  fields: [string, string][];
  kind?: string;
};
type Props = {
  page: string;
  rows: VisualRecord[];
  data: M.ManagementData;
  role?: "Management" | "Teacher" | "Student";
  actorId?: string;
  onOpen: (id: string) => void;
};
const initials = (name: string) =>
  name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((n) => n[0])
    .join("");
function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="sv-empty">
      <CalendarDays size={27} />
      <h3>No matching records</h3>
      <p>{children}</p>
    </div>
  );
}
function CardHeading({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <div className="sv-panel-heading">
      <div>
        <h3>{title}</h3>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}
export function AttendanceChart({
  data,
  classIds,
  studentId,
  date,
  title,
}: {
  data: M.ManagementData;
  classIds?: string[];
  studentId?: string;
  date?: string;
  title?: string;
}) {
  const s = V.attendanceSeries(data, { classIds, studentId, date });
  return (
    <section className="sv-panel">
      <CardHeading
        title={title || "Attendance overview"}
        subtitle={
          studentId
            ? "Your saved registers · all dates"
            : M.dateLabel(date || M.today())
        }
      />
      <div className="sv-attendance-top">
        <strong>{s.rate === null ? "—" : `${s.rate}%`}</strong>
        <div>
          <b>{s.marked ? "Attendance rate" : "No register saved"}</b>
          <span>
            {s.present} present including late · {s.marked} marked
          </span>
        </div>
        <span className="sv-mini-label">
          {s.total} {studentId ? "registers" : "students"}
        </span>
      </div>
      <div
        className="sv-stacked"
        role="img"
        aria-label={s.counts.map((c) => `${c.label}: ${c.value}`).join(", ")}
      >
        {s.total ? (
          s.counts
            .filter((c) => c.value > 0)
            .map((c) => (
              <span
                key={c.label}
                style={{
                  width: `${(c.value / s.total) * 100}%`,
                  background: c.color,
                }}
                title={`${c.label}: ${c.value}`}
              />
            ))
        ) : (
          <span style={{ width: "100%", background: "#edf0f5" }} />
        )}
      </div>
      <div className="sv-chart-legend">
        {s.counts
          .filter(
            (c) => c.value || ["Present", "Late", "Absent"].includes(c.label),
          )
          .map((c) => (
            <div key={c.label}>
              <i style={{ background: c.color }} />
              <span aria-label={c.label} title={c.label}>
                {c.label[0]}
              </span>
              <b>{c.value}</b>
            </div>
          ))}
      </div>
      <p className="sv-chart-note">
        Late students count as present. Unmarked records are excluded from the
        rate.
      </p>
    </section>
  );
}
export function CollectionChart({
  fees,
  title = "Fee collection",
  subtitle = "All visible vouchers",
}: {
  fees: M.Fee[];
  title?: string;
  subtitle?: string;
}) {
  const s = V.collectionSeries(fees);
  return (
    <section className="sv-panel">
      <CardHeading title={title} subtitle={subtitle} />
      <div className="sv-collection">
        <div
          className="sv-ring"
          role="img"
          aria-label={`${s.rate ?? 0}% collected, ${M.currency(s.paid)} of ${M.currency(s.total)}`}
          style={{
            background: `conic-gradient(#6a58cd ${s.rate || 0}%,#ece9f7 0)`,
          }}
        >
          <div>
            <b>{s.rate === null ? "—" : `${s.rate}%`}</b>
            <small>collected</small>
          </div>
        </div>
        <div className="sv-money-legend">
          <span>
            <i className="paid" />
            Collected<strong>{M.currency(s.paid)}</strong>
          </span>
          <span>
            <i className="due" />
            Outstanding<strong>{M.currency(s.balance)}</strong>
          </span>
          <p>
            {M.currency(s.total)} issued · {fees.length} vouchers
          </p>
        </div>
      </div>
    </section>
  );
}
export function ResultsChart({
  data,
  studentId,
}: {
  data: A.SchoolData;
  studentId: string;
}) {
  const results = V.studentResults(data, studentId).slice(0, 5);
  return (
    <section className="sv-panel">
      <CardHeading
        title="Your reviewed work"
        subtitle="Published exams and graded homework"
      />
      {results.length ? (
        <div className="sv-result-bars">
          {results.map((r) => (
            <div key={r.type + r.id}>
              <div>
                <span>
                  {r.title}
                  <small>{r.type}</small>
                </span>
                <b>
                  {r.score} / {r.max}
                </b>
              </div>
              <progress
                value={r.score}
                max={r.max}
                aria-label={`${r.title}: ${r.score} out of ${r.max}`}
              />
            </div>
          ))}
        </div>
      ) : (
        <Empty>Reviewed work appears here when your teacher releases it.</Empty>
      )}
    </section>
  );
}
export function DashboardCharts({
  data,
  campus = "",
  actor,
}: {
  data: M.ManagementData;
  campus?: string;
  actor?: A.Actor;
}) {
  const academic = data.academic ? (data as A.SchoolData) : undefined;
  if (actor?.role === "Student")
    return (
      <div className="sv-chart-grid">
        <AttendanceChart data={data} studentId={actor.id} />
        {academic && <ResultsChart data={academic} studentId={actor.id} />}
      </div>
    );
  const ids = actor
    ? A.teacherClasses(data, actor.id).map((c) => c.id)
    : M.scope(data, campus).classes.map((c) => c.id);
  if (actor && academic) {
    const homework = academic.academic.homework.filter(
        (h) => h.teacherId === actor.id && ids.includes(h.classId),
      ),
      responses = academic.academic.submissions.filter((s) =>
        homework.some((h) => h.id === s.homeworkId),
      ),
      reviewed = responses.filter((s) => s.score !== undefined).length;
    return (
      <div className="sv-chart-grid">
        <AttendanceChart data={data} classIds={ids} />
        <section className="sv-panel">
          <CardHeading
            title="Homework reviews"
            subtitle={`${homework.length} assignments in your classes`}
          />
          <div className="sv-attendance-top">
            <strong>{responses.length - reviewed}</strong>
            <div>
              <b>Responses awaiting review</b>
              <span>
                {reviewed} reviewed of {responses.length} submitted
              </span>
            </div>
          </div>
          <div
            className="sv-stacked"
            role="img"
            aria-label={`${reviewed} reviewed, ${responses.length - reviewed} awaiting review`}
          >
            <span
              style={{
                width: `${responses.length ? (reviewed / responses.length) * 100 : 0}%`,
                background: "#6a58cd",
              }}
            />
            <span style={{ flex: 1, background: "#e9e3f8" }} />
          </div>
          <div className="sv-review-counts">
            <span>
              <b>{reviewed}</b>Reviewed
            </span>
            <span>
              <b>{responses.length - reviewed}</b>Awaiting review
            </span>
            <span>
              <b>{responses.length}</b>Submitted
            </span>
          </div>
        </section>
      </div>
    );
  }
  return (
    <div className="sv-chart-grid">
      <AttendanceChart data={data} classIds={ids} />
      <CollectionChart fees={M.scope(data, campus).fees} />
    </div>
  );
}
export function WeekTimetable({
  lessons,
  data,
  onOpen,
}: {
  lessons: A.Lesson[];
  data: M.ManagementData;
  onOpen: (id: string) => void;
}) {
  const current = new Date(`${M.today()}T12:00:00Z`).getUTCDay(),
    [day, setDay] = useState(current),
    [view, setView] = useState<"Week" | "Day">("Week"),
    slots = V.lessonSlots(lessons),
    byDay = lessons
      .filter((l) => l.weekday === day)
      .sort((a, b) => a.start.localeCompare(b.start));
  function lessonCard(l: A.Lesson) {
    return (
      <button key={l.id} className="sv-lesson" onClick={() => onOpen(l.id)}>
        <strong>{l.subject}</strong>
        <span>
          {data.teachers.find((t) => t.id === l.teacherId)?.name ||
            "Teacher unassigned"}
        </span>
        <small>
          <MapPin size={12} />
          {l.room}
        </small>
        <i>
          {l.start} – {l.end}
        </i>
      </button>
    );
  }
  return (
    <section className="sv-panel sv-timetable">
      <div className="sv-timetable-toolbar">
        <div>
          <span className="sv-overline">WEEKLY SCHEDULE</span>
          <h2>
            {data.classes.find((c) => c.id === lessons[0]?.classId)?.name ||
              "Class timetable"}
          </h2>
          <p>Lessons, teachers and rooms at a glance.</p>
        </div>
        <div className="sv-view-switch" aria-label="Timetable format">
          {["Week", "Day"].map((v) => (
            <button
              key={v}
              aria-pressed={view === v}
              onClick={() => setView(v as "Week" | "Day")}
            >
              {v}
            </button>
          ))}
        </div>
      </div>
      <div className="sv-day-tabs" aria-label="Timetable day">
        {[1, 2, 3, 4, 5, 6, 0].map((n, i) => (
          <button key={n} aria-pressed={day === n} onClick={() => setDay(n)}>
            <span>{V.weekdayNames[i].slice(0, 3)}</span>
            {n === current && <small>Today</small>}
          </button>
        ))}
      </div>
      {view === "Week" && (
        <div className="sv-week-table-wrap">
          <table className="sv-week-table">
            <caption className="sr-only">
              Weekly lesson timetable. Open a lesson for details.
            </caption>
            <thead>
              <tr>
                <th scope="col">TIME</th>
                {[1, 2, 3, 4, 5, 6, 0].map((n, i) => (
                  <th
                    key={n}
                    scope="col"
                    className={n === current ? "today" : ""}
                  >
                    {V.weekdayNames[i]}
                    {n === current && <small>Today</small>}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {slots.map((slot) => (
                <tr key={slot.key}>
                  <th scope="row">
                    <Clock3 size={14} />
                    <b>{slot.start}</b>
                    <span>{slot.end}</span>
                  </th>
                  {[1, 2, 3, 4, 5, 6, 0].map((n) => (
                    <td key={n} className={n === current ? "today" : ""}>
                      {lessons
                        .filter(
                          (l) =>
                            l.weekday === n &&
                            l.start === slot.start &&
                            l.end === slot.end,
                        )
                        .map(lessonCard)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {!slots.length && (
            <Empty>No lessons have been scheduled for this class.</Empty>
          )}
        </div>
      )}
      <div className={`sv-day-agenda ${view === "Day" ? "show" : ""}`}>
        <h3>
          {V.weekdayNames[(day + 6) % 7]} lessons <span>{byDay.length}</span>
        </h3>
        {byDay.length ? (
          byDay.map((l) => (
            <div className="sv-day-lesson" key={l.id}>
              <time>
                {l.start}
                <small>{l.end}</small>
              </time>
              {lessonCard(l)}
            </div>
          ))
        ) : (
          <Empty>No lessons scheduled on this day.</Empty>
        )}
      </div>
      <footer className="sv-panel-footer">
        <span>
          <i />
          Scheduled lesson
        </span>
        <span>
          {lessons.length} weekly lessons · open any lesson for details
        </span>
      </footer>
    </section>
  );
}
function CalendarView({
  rows,
  data,
  onOpen,
}: {
  rows: VisualRecord[];
  data: M.ManagementData;
  onOpen: (id: string) => void;
}) {
  const [month, setMonth] = useState(M.month()),
    [selected, setSelected] = useState<string | null>(null);
  const events = data.events.filter((e) => rows.some((r) => r.id === e.id)),
    cells = V.calendarCells(month),
    title = new Intl.DateTimeFormat("en-GB", {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }).format(new Date(`${month}-01T12:00:00Z`)),
    agenda = events
      .filter((e) =>
        selected ? e.date === selected : e.date.startsWith(month),
      )
      .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  function move(step: number) {
    const d = new Date(`${month}-01T12:00:00Z`);
    d.setUTCMonth(d.getUTCMonth() + step);
    setMonth(d.toISOString().slice(0, 7));
    setSelected(null);
  }
  return (
    <div className="sv-calendar-layout">
      <section className="sv-panel sv-calendar">
        <div className="sv-calendar-toolbar">
          <h2>{title}</h2>
          <div>
            <button
              className="secondary"
              onClick={() => {
                setMonth(M.month());
                setSelected(M.today());
              }}
            >
              Today
            </button>
            <button
              className="icon"
              aria-label="Previous month"
              onClick={() => move(-1)}
            >
              <ChevronLeft size={18} />
            </button>
            <button
              className="icon"
              aria-label="Next month"
              onClick={() => move(1)}
            >
              <ChevronRight size={18} />
            </button>
          </div>
        </div>
        <div className="sv-month-grid" aria-label={title}>
          <div className="sv-month-weekdays">
            {V.weekdayNames.map((day) => (
              <span key={day}>{day.slice(0, 3)}</span>
            ))}
          </div>
          <div className="sv-month-dates">
            {cells.map((date) => {
              const dayEvents = events.filter((e) => e.date === date);
              return (
                <button
                  key={date}
                  className={`${date.startsWith(month) ? "" : "muted-day"} ${date === M.today() ? "today" : ""} ${selected === date ? "selected" : ""}`}
                  aria-label={`${M.dateLabel(date)}, ${dayEvents.length} events`}
                  aria-pressed={selected === date}
                  onClick={() => {
                    setSelected(date);
                    if (!date.startsWith(month)) setMonth(date.slice(0, 7));
                  }}
                >
                  <span>{Number(date.slice(-2))}</span>
                  {dayEvents.slice(0, 2).map((e) => (
                    <small key={e.id}>
                      {e.time} {e.title}
                    </small>
                  ))}
                  {dayEvents.length > 2 && (
                    <em>+{dayEvents.length - 2} more</em>
                  )}
                  {dayEvents.length > 0 && <i className="sv-event-dot" />}
                </button>
              );
            })}
          </div>
        </div>
      </section>
      <section className="sv-panel sv-calendar-agenda">
        <CardHeading
          title={selected ? M.dateLabel(selected) : "This month"}
          subtitle={`${agenda.length} scheduled events`}
          action={
            selected ? (
              <button
                className="sv-text-button"
                onClick={() => setSelected(null)}
              >
                Month view
              </button>
            ) : undefined
          }
        />
        {agenda.length ? (
          agenda.map((e) => (
            <button
              className="sv-agenda-event"
              key={e.id}
              onClick={() => onOpen(e.id)}
            >
              <span className="sv-date-tile">
                <b>{Number(e.date.slice(-2))}</b>
                <small>{M.dateLabel(e.date).split(" ")[1]}</small>
              </span>
              <span>
                <strong>{e.title}</strong>
                <small>
                  <Clock3 size={12} />
                  {e.time}
                </small>
                <small>
                  <MapPin size={12} />
                  {e.location}
                </small>
              </span>
              <ArrowUpRight size={15} />
            </button>
          ))
        ) : (
          <Empty>
            {selected
              ? "No events on this date."
              : "No matching events this month. Try another month."}
          </Empty>
        )}
      </section>
    </div>
  );
}
function RequestBoard({
  rows,
  onOpen,
}: {
  rows: VisualRecord[];
  onOpen: (id: string) => void;
}) {
  return (
    <div className="sv-request-board">
      {[
        { status: "Pending", label: "Awaiting review" },
        { status: "Approved", label: "Approved" },
        { status: "Declined", label: "Declined" },
      ].map(({ status, label }) => (
        <section
          className={`sv-request-column ${status.toLowerCase()}`}
          key={status}
        >
          <header>
            <h3>
              <i />
              {label}
            </h3>
            <b>{rows.filter((r) => r.status === status).length}</b>
          </header>
          {rows
            .filter((r) => r.status === status)
            .map((r) => (
              <button
                className="sv-request-card"
                key={r.id}
                onClick={() => onOpen(r.id)}
              >
                <span className="sv-overline">
                  {r.kind === "request" ? "YOUR REQUEST" : "SCHOOL REQUEST"}
                </span>
                <h3>{r.title}</h3>
                <p>{r.info}</p>
                <span className="sv-card-snippet">
                  {r.fields.find(([label]) => label === "Reason")?.[1] ||
                    r.extra}
                </span>
                <footer>
                  <Badge text={r.status} />
                  <ArrowUpRight size={16} />
                </footer>
              </button>
            ))}
          {!rows.some((r) => r.status === status) && (
            <p className="sv-column-empty">
              No {status.toLowerCase()} requests
            </p>
          )}
        </section>
      ))}
    </div>
  );
}
function FeeRecords({
  rows,
  data,
  onOpen,
}: {
  rows: VisualRecord[];
  data: M.ManagementData;
  onOpen: (id: string) => void;
}) {
  return (
    <div className="sv-fee-grid">
      {rows.map((r) => {
        const fee = data.fees.find((f) => f.id === r.id);
        if (!fee) return null;
        const paid = M.paid(fee),
          rate = V.percent(paid, fee.amount) || 0;
        return (
          <button
            key={r.id}
            className="sv-fee-card"
            onClick={() => onOpen(r.id)}
          >
            <header>
              <span className="sv-small-icon">
                <Wallet size={19} />
              </span>
              <Badge text={r.status} />
            </header>
            <h3>{r.title}</h3>
            <p>{r.info}</p>
            <div className="sv-fee-amount">
              {M.currency(M.balance(fee))}
              <small>balance remaining</small>
            </div>
            <progress
              max={fee.amount}
              value={paid}
              aria-label={`${r.title}, ${rate}% paid`}
            />
            <div className="sv-fee-progress-label">
              <span>{M.currency(paid)} paid</span>
              <b>{rate}%</b>
            </div>
            <footer>
              <span>Total {M.currency(fee.amount)}</span>
              <span>
                View voucher
                <ArrowRight size={14} />
              </span>
            </footer>
          </button>
        );
      })}
    </div>
  );
}
function DirectoryCards({
  page,
  rows,
  onOpen,
}: {
  page: string;
  rows: VisualRecord[];
  onOpen: (id: string) => void;
}) {
  const people =
    page === "Teachers" || page === "My students" || page === "Students";
  const [pageNumber, setPageNumber] = useState(1);
  const pageSize = 12;
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
  const current = Math.min(pageNumber, pageCount);
  return (
    <>
    <div className={`sv-directory-grid ${people ? "people" : ""}`}>
      {rows.slice((current - 1) * pageSize, current * pageSize).map((r, i) => (
        <button
          className={`sv-directory-card color-${i % 4}`}
          key={r.id}
          onClick={() => onOpen(r.id)}
        >
          <header>
            {people ? (
              <span className="sv-person-avatar">{initials(r.title)}</span>
            ) : (
              <span className="sv-directory-icon">
                {page.includes("book") ? (
                  <BookOpen size={23} />
                ) : page === "Branches" ? (
                  <MapPin size={23} />
                ) : (
                  <GraduationCap size={23} />
                )}
              </span>
            )}
            <ArrowUpRight size={17} />
          </header>
          <h3>{r.title}</h3>
          <p>{r.info}</p>
          <div className="sv-directory-meta">
            {r.fields
              .filter(
                ([k]) =>
                  !(["Classes", "My classes"].includes(page) && k === "Campus"),
              )
              .filter(([k]) =>
                people
                  ? ["Email", "Guardian phone"].includes(k)
                  : [
                      "Class teacher",
                      "Teacher",
                      "Campus",
                      "Active students",
                      "Classes",
                    ].includes(k),
              )
              .slice(0, 2)
              .map(([k, v]) => (
                <div key={k}>
                  <small>{k}</small>
                  <strong>{v}</strong>
                </div>
              ))}
          </div>
          <footer>
            <Badge text={r.status} />
            <span>{r.extra}</span>
          </footer>
        </button>
      ))}
    </div>
    {pageCount > 1 && <nav className="workspace-pagination" aria-label={`${page} pages`}>
      <button type="button" className="secondary" disabled={current === 1} onClick={() => setPageNumber(current - 1)}><ChevronLeft size={18} /> Previous</button>
      <span aria-live="polite">Page {current} of {pageCount}</span>
      <button type="button" className="secondary" disabled={current === pageCount} onClick={() => setPageNumber(current + 1)}>Next <ChevronRight size={18} /></button>
    </nav>}
    </>
  );
}
function BookCards({
  rows,
  data,
  onOpen,
}: {
  rows: VisualRecord[];
  data: M.ManagementData;
  onOpen: (id: string) => void;
}) {
  const [page, setPage] = useState(1);
  const pages = Math.max(1, Math.ceil(rows.length / 18)),
    current = Math.min(page, pages);
  return (
    <>
      <div className="sd-library-grid">
        {rows.slice((current - 1) * 18, current * 18).map((r) => {
          const book = data.books.find((b) => b.id === r.id);
          if (!book) return null;
          const available = M.availableCopies(data, book.id);
          return (
            <button
              className="sd-library-book"
              key={book.id}
              onClick={() => onOpen(book.id)}
            >
              <div className="sd-cover-wrap">
                <img
                  src={bookCover(book)}
                  alt={`Cover of ${book.title}`}
                  loading="lazy"
                  width="300"
                  height="430"
                />
                <span>{book.category || "School collection"}</span>
              </div>
              <div className="sd-book-meta">
                <h3>{book.title}</h3>
                <p>{book.author}</p>
                <footer>
                  <span
                    className={
                      available ? "sd-book-available" : "sd-book-unavailable"
                    }
                  >
                    <i />
                    {available} available
                  </span>
                  <span>{book.shelf || `${book.copies} copies`}</span>
                </footer>
              </div>
            </button>
          );
        })}
      </div>
      <div className="sd-pagination">
        <span>
          Page {current} of {pages} · {rows.length} titles
        </span>
        <div>
          <button
            className="secondary"
            disabled={current === 1}
            onClick={() => setPage(current - 1)}
          >
            Previous
          </button>
          <button
            className="secondary"
            disabled={current === pages}
            onClick={() => setPage(current + 1)}
          >
            Next
          </button>
        </div>
      </div>
    </>
  );
}
function HomeworkCards({
  rows,
  data,
  role,
  actorId,
  onOpen,
}: {
  rows: VisualRecord[];
  data: M.ManagementData;
  role: string;
  actorId?: string;
  onOpen: (id: string) => void;
}) {
  return (
    <div className="sv-task-grid">
      {rows.map((r) => {
        const h = data.academic?.homework.find((h) => h.id === r.id),
          sub = data.academic?.submissions.find(
            (s) => s.homeworkId === r.id && s.studentId === actorId,
          ),
          responses =
            data.academic?.submissions.filter((s) => s.homeworkId === r.id) ||
            [],
          reviewed = responses.filter((s) => s.score !== undefined).length;
        return (
          <button
            className="sv-task-card"
            key={r.id}
            onClick={() => onOpen(r.id)}
          >
            <header>
              <span className="sv-subject-tag">{h?.subject || "Homework"}</span>
              <Badge text={r.status} />
            </header>
            <h3>{r.title}</h3>
            <p>{r.info}</p>
            <div className="sv-task-description">
              {h?.instructions || r.extra}
            </div>
            {role === "Teacher" ? (
              <div className="sv-task-progress">
                <span>
                  {reviewed} reviewed / {responses.length} responses
                </span>
                <progress
                  value={reviewed}
                  max={Math.max(responses.length, 1)}
                  aria-label={`${reviewed} of ${responses.length} responses reviewed`}
                />
              </div>
            ) : sub?.score !== undefined ? (
              <div className="sv-task-score">
                <b>
                  {sub.score}
                  <small> / {h?.maxMarks}</small>
                </b>
                <span>Teacher’s review available</span>
              </div>
            ) : (
              <div className="sv-task-due">
                <Clock3 size={15} />
                {h && h.due < M.today() ? "Past due · " : ""}
                {h ? `Due ${M.dateLabel(h.due)}` : "Open assignment"}
              </div>
            )}
            <footer>
              <span>{h?.maxMarks || 0} maximum marks</span>
              <strong>
                {role === "Teacher"
                  ? "Review work"
                  : sub?.score !== undefined
                    ? "View feedback"
                    : sub
                      ? "View response"
                      : "Open assignment"}
                <ArrowRight size={15} />
              </strong>
            </footer>
          </button>
        );
      })}
    </div>
  );
}
function ExamCards({
  rows,
  onOpen,
}: {
  rows: VisualRecord[];
  onOpen: (id: string) => void;
}) {
  return (
    <div className="sv-exam-list">
      {rows.map((r) => {
        const date = r.fields.find(([k]) =>
          ["Exam date", "Date"].includes(k),
        )?.[1];
        return (
          <button
            key={r.id}
            className="sv-exam-card"
            onClick={() => onOpen(r.id)}
          >
            <span className="sv-exam-symbol">
              <GraduationCap size={24} />
            </span>
            <span className="sv-exam-body">
              <span className="sv-overline">{r.info}</span>
              <h3>{r.title}</h3>
              <span className="sv-exam-info">
                <span>
                  <CalendarDays size={14} />
                  {date || "Reviewed result"}
                </span>
                <span>
                  {r.fields.find(([k]) => k === "Location")?.[1] || r.extra}
                </span>
              </span>
            </span>
            <span className="sv-exam-status">
              <Badge text={r.status} />
              <small>{r.extra}</small>
              {r.kind === "exam" && (
                <strong className="ex-card-action">
                  {r.status === "Upcoming"
                    ? "View exam"
                    : r.status === "Results published"
                      ? "View results"
                      : "Update marks"}
                </strong>
              )}
            </span>
            <ArrowUpRight size={18} />
          </button>
        );
      })}
    </div>
  );
}
function Notices({
  rows,
  onOpen,
}: {
  rows: VisualRecord[];
  onOpen: (id: string) => void;
}) {
  return (
    <div className="sv-notice-grid">
      {rows.map((r) => (
        <button
          className="sv-notice-card"
          key={r.id}
          onClick={() => onOpen(r.id)}
        >
          <header>
            <span className="sv-notice-pin" />
            <Badge text={r.status} />
          </header>
          <span className="sv-overline">
            {r.fields.find(([k]) => k === "Audience")?.[1] ||
              "School announcement"}
          </span>
          <h3>{r.title}</h3>
          <p>{r.fields.find(([k]) => k === "Content")?.[1] || r.extra}</p>
          <footer>
            <span>
              <CalendarDays size={14} />
              {r.fields.find(([k]) => k === "Date")?.[1] || r.info}
            </span>
            <ArrowUpRight size={16} />
          </footer>
        </button>
      ))}
    </div>
  );
}
function DataTable({
  page,
  rows,
  onOpen,
}: {
  page: string;
  rows: VisualRecord[];
  onOpen: (id: string) => void;
}) {
  const financial = page === "Expenses",
    attendance = page === "Attendance";
  return (
    <div className="sv-table-wrap">
      <table className="sv-data-table">
        <caption className="sr-only">{page} records</caption>
        <thead>
          <tr>
            <th scope="col">
              {financial
                ? "Expense"
                : attendance
                  ? "Register date"
                  : "Name / record"}
            </th>
            <th scope="col">{financial ? "Category & date" : "Details"}</th>
            <th scope="col">{financial ? "Campus" : "Information"}</th>
            <th scope="col">{financial ? "Amount" : "Status"}</th>
            <th scope="col">
              <span className="sr-only">Open record</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td>
                <button className="sv-table-title" onClick={() => onOpen(r.id)}>
                  {page === "Students" && (
                    <span className="sv-small-avatar">{initials(r.title)}</span>
                  )}
                  {r.title}
                </button>
              </td>
              <td data-label="Details">{r.info}</td>
              <td data-label={financial ? "Campus" : "Information"}>
                {r.extra}
              </td>
              <td>
                <Badge text={r.status} />
              </td>
              <td>
                <button
                  className="sv-table-open"
                  aria-label={`Open ${r.title}`}
                  onClick={() => onOpen(r.id)}
                >
                  <ArrowUpRight size={17} />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
function StudentAttendance({ data, rows, actorId, onOpen }: Props) {
  const [month, setMonth] = useState(M.month());
  const registers = data.registers.filter(
    (r) => rows.some((row) => row.id === r.id) && r.marks[actorId || ""],
  );
  const visible = data.registers.filter(
    (r) => r.marks[actorId || ""] && r.date.startsWith(month),
  );
  const present = visible.filter((r) =>
    ["Present", "Late"].includes(r.marks[actorId || ""]),
  ).length;
  const rate = V.percent(present, visible.length);
  const monthLabel = new Intl.DateTimeFormat("en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${month}-01T12:00:00Z`));
  function move(step: number) {
    const d = new Date(`${month}-01T12:00:00Z`);
    d.setUTCMonth(d.getUTCMonth() + step);
    setMonth(d.toISOString().slice(0, 7));
  }
  return (
    <section className="sa-calendar">
      <header className="sa-header">
        <div>
          <span className="sv-overline">ATTENDANCE RECORD</span>
          <h2>{monthLabel}</h2>
          <p>Your saved attendance, day by day.</p>
        </div>
        <div className="sa-month-controls">
          <button
            className="icon"
            aria-label="Previous attendance month"
            onClick={() => move(-1)}
          >
            <ChevronLeft size={17} />
          </button>
          <button className="sa-today" onClick={() => setMonth(M.month())}>
            This month
          </button>
          <button
            className="icon"
            aria-label="Next attendance month"
            onClick={() => move(1)}
          >
            <ChevronRight size={17} />
          </button>
        </div>
      </header>
      <div className="sa-summary">
        <div>
          <strong>{rate === null ? "—" : `${rate}%`}</strong>
          <span>Attendance rate</span>
        </div>
        <div>
          <strong>
            {present}
            <small> / {visible.length}</small>
          </strong>
          <span>Present / marked days</span>
        </div>
        <p>
          Late counts as present.
          <br />
          Blank dates have no saved record.
        </p>
      </div>
      <div className="sa-weekdays">
        {V.weekdayNames.map((day) => (
          <span key={day}>{day.slice(0, 3)}</span>
        ))}
      </div>
      <div className="sa-days">
        {V.calendarCells(month).map((date) => {
          const daily = registers.filter((r) => r.date === date);
          return (
            <div
              key={date}
              className={`sa-day ${date.startsWith(month) ? "" : "outside"} ${date === M.today() ? "today" : ""}`}
            >
              <time dateTime={date}>{Number(date.slice(-2))}</time>
              <div>
                {daily.map((r) => (
                  <button
                    key={r.id}
                    aria-label={`${M.dateLabel(date)}: ${r.marks[actorId || ""]}. Open record`}
                    onClick={() => onOpen(r.id)}
                  >
                    <AttendanceMark text={r.marks[actorId || ""]} />
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>
      <footer>
        <AttendanceLegend />
        <span>
          {visible.length} saved {visible.length === 1 ? "record" : "records"}{" "}
          this month
        </span>
      </footer>
    </section>
  );
}
export function SchoolRecords(props: Props) {
  const { page, rows, data, onOpen } = props;
  if (page === "Attendance" && props.role === "Student")
    return <StudentAttendance {...props} />;
  if (page === "Reports")
    return (
      <div className="sv-chart-grid">
        {rows.map((r) => (
          <div key={r.id}>
            <AttendanceChart data={data} classIds={[r.id]} title={r.title} />
            <button className="sv-text-button" onClick={() => onOpen(r.id)}>
              Open class report <ArrowRight size={14} />
            </button>
          </div>
        ))}
      </div>
    );
  if (page === "Calendar")
    return <CalendarView rows={rows} data={data} onOpen={onOpen} />;
  if (!rows.length)
    return (
      <Empty>Try another search or filter, or add your first record.</Empty>
    );
  if (
    [
      "Approval center",
      "Leave",
      "Leave requests",
      "Request management",
    ].includes(page)
  )
    return <RequestBoard rows={rows} onOpen={onOpen} />;
  if (
    [
      "Teachers",
      "Students",
      "My students",
      "Classes",
      "My classes",
      "Subjects & books",
      "Branches",
    ].includes(page)
  )
    return <DirectoryCards key={page + rows.map(row => row.id).join(",")} page={page} rows={rows} onOpen={onOpen} />;
  if (page === "Library" || page === "Books")
    return (
      <BookCards
        key={rows.map((r) => r.id).join(",")}
        rows={rows}
        data={data}
        onOpen={onOpen}
      />
    );
  if (page === "Fees" || page === "Fee collection")
    return <FeeRecords rows={rows} data={data} onOpen={onOpen} />;
  if (page === "Homework")
    return (
      <HomeworkCards
        rows={rows}
        data={data}
        role={props.role || "Teacher"}
        actorId={props.actorId}
        onOpen={onOpen}
      />
    );
  if (["Exam management", "Exams", "Academic record"].includes(page))
    return <ExamCards rows={rows} onOpen={onOpen} />;
  if (page === "Notice board") return <Notices rows={rows} onOpen={onOpen} />;
  return <DataTable page={page} rows={rows} onOpen={onOpen} />;
}
export function ExpenseChart({ expenses }: { expenses: M.Expense[] }) {
  const bars = V.expenseSeries(expenses),
    max = Math.max(...bars.map((b) => b.value), 1),
    total = M.round(bars.reduce((n, b) => n + b.value, 0));
  return (
    <section className="sv-panel sv-expense-chart">
      <CardHeading
        title="Spending by category"
        subtitle={`${M.currency(total)} recorded across ${bars.length} categories`}
      />
      {bars.length ? (
        <div className="sv-category-bars">
          {bars.map((b) => (
            <div key={b.label}>
              <span>{b.label}</span>
              <div>
                <span style={{ width: `${(b.value / max) * 100}%` }} />
              </div>
              <b>{M.currency(b.value)}</b>
            </div>
          ))}
        </div>
      ) : (
        <Empty>Recorded expenses will appear here.</Empty>
      )}
    </section>
  );
}
