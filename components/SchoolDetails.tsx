"use client";
import { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Users,
  GraduationCap,
  MapPin,
  Mail,
  Phone,
  Plus,
  Search,
  Building2,
  CalendarDays,
  ArrowUpRight,
} from "lucide-react";
import * as M from "@/lib/management";
import { Badge } from "./SchoolBadge";
import { AttendanceChart, WeekTimetable } from "./SchoolVisuals";
type Action = {
  page: string;
  id?: string;
  classId?: string;
  branchId?: string;
};
type Base = {
  data: M.ManagementData;
  id: string;
  onBack: () => void;
  onAction?: (action: Action) => void;
};
export function ClassDetail({ data, id, onBack, onAction }: Base) {
  const [tab, setTab] = useState("Overview"),
    [search, setSearch] = useState(""),
    [page, setPage] = useState(1),
    [studentId, setStudentId] = useState(""),
    [lessonId, setLessonId] = useState("");
  const c = data.classes.find((c) => c.id === id);
  if (!c) return <p>Class no longer available.</p>;
  const branch = data.branches.find((b) => b.id === c.branchId),
    teacher = data.teachers.find((t) => t.id === c.teacherId),
    students = data.students.filter((s) => s.classId === id),
    subjects = data.subjects.filter((s) => s.classId === id),
    active = students.filter((s) => s.status === "Active");
  const filtered = students
      .filter((s) =>
        `${s.name} ${s.roll} ${s.guardian}`
          .toLowerCase()
          .includes(search.toLowerCase()),
      )
      .sort((a, b) => Number(a.roll) - Number(b.roll)),
    pages = Math.max(1, Math.ceil(filtered.length / 12)),
    current = Math.min(page, pages),
    selected = students.find((s) => s.id === studentId);
  return (
    <div className="school-detail">
      <button className="sd-back" onClick={onBack}>
        <ArrowLeft size={15} />
        Back to classes
      </button>
      <section className="sd-hero">
        <span className="sd-hero-icon">
          <GraduationCap size={30} />
        </span>
        <div>
          <span className="sv-overline">CLASS WORKSPACE</span>
          <h1>{c.name}</h1>
          <p>
            <MapPin size={13} />
            {branch?.name} <span>·</span> Class teacher:{" "}
            {teacher?.name || "Unassigned"}
          </p>
        </div>
        {onAction && (
          <button
            className="primary"
            onClick={() =>
              onAction({ page: "Students", classId: id, branchId: c.branchId })
            }
          >
            <Plus size={16} />
            Admit student
          </button>
        )}
      </section>
      <div className="sd-metrics">
        <span>
          <small>Students enrolled</small>
          <strong>{students.length}</strong>
        </span>
        <span>
          <small>Active students</small>
          <strong>{active.length}</strong>
        </span>
        <span>
          <small>Subjects</small>
          <strong>{subjects.length}</strong>
        </span>
        <span>
          <small>Teaching team</small>
          <strong>{new Set(subjects.map((s) => s.teacherId)).size}</strong>
        </span>
      </div>
      <nav className="sd-tabs" aria-label="Class sections">
        {["Overview", "Students", "Subjects & books", "Timetable"].map(
          (name) => (
            <button
              key={name}
              aria-current={tab === name ? "page" : undefined}
              onClick={() => setTab(name)}
            >
              {name}
              {name === "Students" && <span>{students.length}</span>}
            </button>
          ),
        )}
      </nav>
      {tab === "Overview" && (
        <div className="sd-overview">
          <AttendanceChart
            data={data}
            classIds={[id]}
            title="Today's attendance"
          />
          <section className="sv-panel">
            <h3 className="sd-panel-title">Class information</h3>
            <dl className="sd-info">
              <div>
                <dt>Branch</dt>
                <dd>{branch?.name}</dd>
              </div>
              <div>
                <dt>Class teacher</dt>
                <dd>{teacher?.name || "Not assigned"}</dd>
              </div>
              <div>
                <dt>Teacher email</dt>
                <dd>{teacher?.email || "Not provided"}</dd>
              </div>
              <div>
                <dt>Teaching schedule</dt>
                <dd>
                  {data.academic?.lessons.filter((l) => l.classId === id)
                    .length || 0}{" "}
                  weekly lessons
                </dd>
              </div>
            </dl>
            <button
              className="sv-text-button"
              onClick={() => setTab("Subjects & books")}
            >
              View subjects and reading lists
              <ArrowRight size={14} />
            </button>
          </section>
        </div>
      )}
      {tab === "Students" && (
        <section className="sv-panel sd-roster">
          <div className="sd-section-header">
            <div>
              <h3>Class register</h3>
              <p>
                {filtered.length} students · select a student for guardian
                details
              </p>
            </div>
            <label className="sd-search">
              <Search size={15} />
              <input
                aria-label="Search class students"
                placeholder="Search name or roll number"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
            </label>
          </div>
          {selected && (
            <div
              className="sd-student-detail"
              id="class-student-detail"
              tabIndex={-1}
            >
              <div>
                <h3>{selected.name}</h3>
                <span>
                  Roll {selected.roll} · {c.name}
                </span>
              </div>
              <dl className="sd-info">
                <div>
                  <dt>Guardian</dt>
                  <dd>{selected.guardian}</dd>
                </div>
                <div>
                  <dt>Guardian phone</dt>
                  <dd>{selected.phone}</dd>
                </div>
                <div>
                  <dt>Status</dt>
                  <dd>
                    <Badge text={selected.status} />
                  </dd>
                </div>
                {selected.note && (
                  <div>
                    <dt>Note</dt>
                    <dd>{selected.note}</dd>
                  </div>
                )}
              </dl>
              <button
                className="sv-text-button"
                onClick={() => setStudentId("")}
              >
                Close student details
              </button>
            </div>
          )}
          <div className="sd-roster-grid">
            {filtered.slice((current - 1) * 12, current * 12).map((s) => (
              <button
                key={s.id}
                className="sd-student-row"
                onClick={() => {
                  setStudentId(s.id);
                  requestAnimationFrame(() => {
                    const panel = document.getElementById(
                      "class-student-detail",
                    );
                    panel?.focus({ preventScroll: true });
                    panel?.scrollIntoView({
                      block: "nearest",
                      behavior: window.matchMedia(
                        "(prefers-reduced-motion: reduce)",
                      ).matches
                        ? "instant"
                        : "smooth",
                    });
                  });
                }}
              >
                <span className="sd-roll">{s.roll}</span>
                <span>
                  <strong>{s.name}</strong>
                  <small>{s.guardian}</small>
                </span>
                <Badge text={s.status} />
                <ArrowUpRight size={15} />
              </button>
            ))}
          </div>
          {!filtered.length && (
            <p className="scope-note">No students match this search.</p>
          )}
          <Pagination current={current} pages={pages} onChange={setPage} />
        </section>
      )}
      {tab === "Subjects & books" && (
        <>
          <div className="sd-section-header">
            <div>
              <h3>Subjects & reading lists</h3>
              <p>Each subject has its own teacher and class books.</p>
            </div>
            {onAction && (
              <button
                className="primary"
                onClick={() =>
                  onAction({ page: "Subjects & books", classId: id })
                }
              >
                <Plus size={16} />
                Assign subject
              </button>
            )}
          </div>
          <div className="sd-subject-grid">
            {subjects.map((subject) => {
              const t = data.teachers.find((t) => t.id === subject.teacherId);
              return (
                <article className="sd-subject-card" key={subject.id}>
                  <header>
                    <span className="sd-subject-icon">
                      <BookOpen size={20} />
                    </span>
                    <h3>{subject.name}</h3>
                  </header>
                  <div className="sd-subject-teacher">
                    <span>
                      {t?.name
                        .split(" ")
                        .map((n) => n[0])
                        .slice(0, 2)
                        .join("")}
                    </span>
                    <div>
                      <strong>{t?.name || "Unassigned"}</strong>
                      <small>Subject teacher</small>
                    </div>
                  </div>
                  <div className="sd-reading">
                    <span>CLASS BOOKS</span>
                    {subject.books ? (
                      <p>{subject.books}</p>
                    ) : (
                      <p>No reading list added yet.</p>
                    )}
                  </div>
                  {onAction && (
                    <button
                      className="sv-text-button"
                      onClick={() =>
                        onAction({
                          page: "Subjects & books",
                          id: subject.id,
                          classId: id,
                        })
                      }
                    >
                      Edit teacher & books
                      <ArrowRight size={14} />
                    </button>
                  )}
                </article>
              );
            })}
          </div>
          {!subjects.length && (
            <p className="scope-note">
              Assign the first subject to build this class's teaching team.
            </p>
          )}
        </>
      )}
      {tab === "Timetable" && lessonId && (
        <section className="sv-panel">
          <h3>
            {data.academic?.lessons.find((l) => l.id === lessonId)?.subject}
          </h3>
          <p className="sd-description">
            {(() => {
              const l = data.academic?.lessons.find((l) => l.id === lessonId);
              return l
                ? `${["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][l.weekday]} · ${l.start}–${l.end} · ${l.room} · ${data.teachers.find((t) => t.id === l.teacherId)?.name}`
                : "";
            })()}
          </p>
          <button className="sv-text-button" onClick={() => setLessonId("")}>
            Close lesson details
          </button>
        </section>
      )}
      {tab === "Timetable" && (
        <WeekTimetable
          data={data}
          lessons={data.academic?.lessons.filter((l) => l.classId === id) || []}
          onOpen={setLessonId}
        />
      )}
    </div>
  );
}
export function Pagination({
  current,
  pages,
  onChange,
}: {
  current: number;
  pages: number;
  onChange: (n: number) => void;
}) {
  return (
    <div className="sd-pagination">
      <span>
        Page {current} of {pages}
      </span>
      <div>
        <button
          className="secondary"
          disabled={current <= 1}
          onClick={() => onChange(current - 1)}
        >
          Previous
        </button>
        <button
          className="secondary"
          disabled={current >= pages}
          onClick={() => onChange(current + 1)}
        >
          Next
        </button>
      </div>
    </div>
  );
}
export function BranchDetail({
  data,
  id,
  onBack,
  onAction,
  onClass,
}: Base & { onClass: (id: string) => void }) {
  const [tab, setTab] = useState("Overview");
  const b = data.branches.find((b) => b.id === id);
  if (!b) return <p>Branch no longer available.</p>;
  const classes = data.classes.filter((c) => c.branchId === id),
    students = data.students.filter((s) =>
      classes.some((c) => c.id === s.classId),
    ),
    staff = data.teachers.filter((t) => t.branchId === id),
    active = students.filter((s) => s.status === "Active").length;
  return (
    <div className="school-detail">
      <button className="sd-back" onClick={onBack}>
        <ArrowLeft size={15} />
        Back to branches
      </button>
      <section className="sd-hero">
        <span className="sd-hero-icon branch">
          <Building2 size={30} />
        </span>
        <div>
          <span className="sv-overline">BRANCH WORKSPACE</span>
          <h1>{b.name}</h1>
          <p>
            <MapPin size={13} />
            {b.city || b.address}
          </p>
        </div>
        {onAction && (
          <button
            className="secondary"
            onClick={() => onAction({ page: "Branches", id })}
          >
            Edit branch details
          </button>
        )}
      </section>
      <div className="sd-metrics">
        <span>
          <small>Students</small>
          <strong>{students.length}</strong>
        </span>
        <span>
          <small>Classes</small>
          <strong>{classes.length}</strong>
        </span>
        <span>
          <small>Teaching staff</small>
          <strong>{staff.length}</strong>
        </span>
        <span>
          <small>Branch status</small>
          <strong className="sd-text-value">
            {b.active ? "Active" : "Inactive"}
          </strong>
        </span>
      </div>
      <nav className="sd-tabs" aria-label="Branch sections">
        {["Overview", "Classes", "Staff"].map((name) => (
          <button
            key={name}
            aria-current={tab === name ? "page" : undefined}
            onClick={() => setTab(name)}
          >
            {name}
          </button>
        ))}
      </nav>
      {tab === "Overview" && (
        <div className="sd-overview">
          <section className="sv-panel">
            <h3 className="sd-panel-title">Branch information</h3>
            <p className="sd-description">
              {b.description ||
                "Add information about this campus, its facilities and student support."}
            </p>
            <dl className="sd-info">
              <div>
                <dt>Branch head</dt>
                <dd>{b.principal || "Not assigned"}</dd>
              </div>
              <div>
                <dt>Address</dt>
                <dd>{b.address}</dd>
              </div>
              <div>
                <dt>Phone</dt>
                <dd>{b.phone || "Not provided"}</dd>
              </div>
              <div>
                <dt>Email</dt>
                <dd>{b.email || "Not provided"}</dd>
              </div>
              <div>
                <dt>Opened</dt>
                <dd>{b.openedOn ? M.dateLabel(b.openedOn) : "Not provided"}</dd>
              </div>
            </dl>
          </section>
          <section className="sv-panel">
            <h3 className="sd-panel-title">Enrolment & capacity</h3>
            <div className="sd-capacity">
              <strong>
                {active}
                <small> / {b.capacity || "—"}</small>
              </strong>
              <span>Active students / branch capacity</span>
            </div>
            {b.capacity && (
              <progress
                value={active}
                max={Math.max(active, b.capacity)}
                aria-label={`${active} active students, capacity ${b.capacity}`}
              />
            )}
            <p className="sd-description">
              {b.capacity
                ? `${Math.max(0, b.capacity - active)} places available across ${classes.length} classes.`
                : "Set branch capacity to track available places."}
            </p>
            <button
              className="sv-text-button"
              onClick={() => setTab("Classes")}
            >
              Explore branch classes
              <ArrowRight size={14} />
            </button>
          </section>
        </div>
      )}
      {tab === "Classes" && (
        <>
          <div className="sd-section-header">
            <div>
              <h3>Classes at {b.name}</h3>
              <p>
                Open a class to see students, subjects and teaching assignments.
              </p>
            </div>
            {onAction && (
              <button
                className="primary"
                onClick={() => onAction({ page: "Classes", branchId: id })}
              >
                <Plus size={15} />
                Create class
              </button>
            )}
          </div>
          <div className="sd-subject-grid">
            {classes.map((c) => (
              <button
                key={c.id}
                className="sd-class-link"
                onClick={() => onClass(c.id)}
              >
                <GraduationCap size={24} />
                <h3>{c.name}</h3>
                <p>
                  {data.teachers.find((t) => t.id === c.teacherId)?.name ||
                    "Teacher unassigned"}
                </p>
                <footer>
                  <span>
                    {students.filter((s) => s.classId === c.id).length} students
                  </span>
                  <ArrowRight size={16} />
                </footer>
              </button>
            ))}
          </div>
          {!classes.length && (
            <p className="scope-note">
              No classes yet. Create the first class for this branch.
            </p>
          )}
        </>
      )}
      {tab === "Staff" && (
        <div className="sd-subject-grid">
          {staff.map((t) => (
            <article className="sd-subject-card" key={t.id}>
              <h3>{t.name}</h3>
              <p className="sd-description">{t.subject}</p>
              <Badge text={t.status} />
              <dl className="sd-info">
                <div>
                  <dt>Email</dt>
                  <dd>{t.email || "Not provided"}</dd>
                </div>
                <div>
                  <dt>Phone</dt>
                  <dd>{t.phone || "Not provided"}</dd>
                </div>
              </dl>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
