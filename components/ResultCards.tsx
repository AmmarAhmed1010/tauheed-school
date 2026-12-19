"use client";
import { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { Download, Printer, GraduationCap } from "lucide-react";
import * as M from "@/lib/management";
import * as A from "@/lib/academic";
import {
  buildResultCard,
  resultSessions,
  type StudentResultCard,
} from "@/lib/result-cards";
function ResultPaper({ card }: { card: StudentResultCard }) {
  return (
    <article className="rc-paper" aria-label={`Result card for ${card.name}`}>
      <header className="rc-school">
        <span className="rc-school-icon">
          <GraduationCap size={31} />
        </span>
        <div>
          <h2>Tauheed School</h2>
          <p>{card.branch}</p>
          <small>{card.address}</small>
        </div>
        <span className="rc-document-label">
          STUDENT
          <br />
          RESULT CARD
        </span>
      </header>
      <div className="rc-title">
        <h3>{card.assessment}</h3>
        <p>{card.examDates}</p>
      </div>
      <dl className="rc-student-info">
        <div>
          <dt>Student name</dt>
          <dd>{card.name}</dd>
        </div>
        <div>
          <dt>Father name</dt>
          <dd>{card.fatherName}</dd>
        </div>
        <div>
          <dt>Class</dt>
          <dd>{card.className}</dd>
        </div>
        <div>
          <dt>Roll number</dt>
          <dd>{card.roll}</dd>
        </div>
      </dl>
      <div className="rc-table-wrap">
        <table className="rc-table">
          <caption className="sr-only">
            Subject-wise examination results
          </caption>
          <thead>
            <tr>
              <th scope="col">Subject</th>
              <th scope="col">Obtained</th>
              <th scope="col">Total</th>
              <th scope="col">Passing</th>
              <th scope="col">Result</th>
            </tr>
          </thead>
          <tbody>
            {card.rows.map((r) => (
              <tr key={r.subject}>
                <th scope="row">{r.subject}</th>
                <td>{r.obtained === null ? "—" : r.obtained}</td>
                <td>{r.total ?? "—"}</td>
                <td>{r.passing ?? "—"}</td>
                <td>
                  <span className={`rc-status ${r.status.toLowerCase()}`}>
                    {r.status}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="rc-summary">
        <div>
          <small>Obtained marks</small>
          <strong>{card.obtained}</strong>
        </div>
        <div>
          <small>Total marks</small>
          <strong>{card.total ?? "—"}</strong>
        </div>
        <div>
          <small>Percentage</small>
          <strong>
            {card.percentage === null ? "—" : `${card.percentage}%`}
          </strong>
        </div>
        <div>
          <small>Overall result</small>
          <strong className={`rc-overall ${card.overall.toLowerCase()}`}>
            {card.overall}
          </strong>
        </div>
      </div>
      {card.overall === "Pending" ? (
        <p className="rc-note">
          {card.released} of {card.rows.length} subjects released. Unreleased or
          missing scores remain pending; no overall result is declared yet.
        </p>
      ) : (
        <p className="rc-note">
          Overall pass requires passing every listed subject.
        </p>
      )}
      <div className="rc-signatures">
        <span>Class teacher</span>
        <span>Principal / authorised signatory</span>
      </div>
      <footer className="rc-footer">
        <span>Published results only · Tauheed School</span>
        <span>Issued {card.issued}</span>
      </footer>
    </article>
  );
}
export function ResultCardsWorkspace({
  data,
  actor,
  campus = "",
  initialStudentId,
}: {
  data: M.ManagementData;
  actor?: A.Actor;
  campus?: string;
  initialStudentId?: string;
}) {
  const d = data.academic ? (data as A.SchoolData) : A.ensureAcademic(data),
    allowed =
      actor?.role === "Student"
        ? d.classes.filter(
            (c) => c.id === d.students.find((s) => s.id === actor.id)?.classId,
          )
        : actor?.role === "Teacher"
          ? A.teacherClasses(d, actor.id)
          : M.scope(d, campus).classes;
  const initial = d.students.find(
    (s) =>
      s.id === (actor?.role === "Student" ? actor.id : initialStudentId) &&
      allowed.some((c) => c.id === s.classId),
  );
  const [classId, setClassId] = useState(
      initial?.classId || allowed[0]?.id || "",
    ),
    [studentId, setStudentId] = useState(initial?.id || ""),
    [sessionKey, setSessionKey] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [printing, setPrinting] = useState(false);
  const c = allowed.find((c) => c.id === classId) || allowed[0],
    students = c
      ? d.students
          .filter(
            (s) =>
              s.classId === c.id &&
              (actor?.role !== "Student" || s.id === actor.id),
          )
          .sort((a, b) => Number(a.roll) - Number(b.roll))
      : [],
    student = students.find((s) => s.id === studentId) || students[0],
    sessions = c ? resultSessions(d, c.id) : [],
    session = sessions.find((s) => s.key === sessionKey) || sessions[0];
  let card: StudentResultCard | undefined;
  if (student && session)
    card = buildResultCard(d, student.id, session.key, actor);
  useEffect(() => {
    if (!printing) return;
    const done = () => {
      document.body.classList.remove("printing-result-card");
      setPrinting(false);
    };
    document.body.classList.add("printing-result-card");
    window.addEventListener("afterprint", done, { once: true });
    const frame = requestAnimationFrame(() => {
      try {
        window.print();
      } finally {
        done();
      }
    });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("afterprint", done);
      document.body.classList.remove("printing-result-card");
    };
  }, [printing]);
  async function download() {
    if (!card) return;
    setError("");
    setBusy(true);
    try {
      const { createResultCardPdf } = await import("@/lib/result-card-pdf");
      const bytes = await createResultCardPdf(card);
      const url = URL.createObjectURL(
          new Blob([new Uint8Array(bytes)], { type: "application/pdf" }),
        ),
        a = document.createElement("a");
      a.href = url;
      a.download = `${card.className.replaceAll(" ", "-")}-${card.roll}-result-card.pdf`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      setError(
        e instanceof Error
          ? `PDF could not be created: ${e.message}`
          : "PDF could not be created. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="result-workspace">
      <div className="rc-controls">
        {actor?.role !== "Student" && (
          <>
            <label>
              Class
              <select
                aria-label="Result card class"
                value={c?.id || ""}
                onChange={(e) => {
                  setClassId(e.target.value);
                  setStudentId("");
                  setSessionKey("");
                  setError("");
                }}
              >
                {allowed.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Student
              <select
                aria-label="Result card student"
                value={student?.id || ""}
                onChange={(e) => {
                  setStudentId(e.target.value);
                  setError("");
                }}
              >
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.roll} · {s.name}
                  </option>
                ))}
              </select>
            </label>
          </>
        )}
        <label>
          Examination
          <select
            aria-label="Result card examination"
            value={session?.key || ""}
            disabled={!sessions.length}
            onChange={(e) => {
              setSessionKey(e.target.value);
              setError("");
            }}
          >
            {!sessions.length && <option>No published examinations</option>}
            {sessions.map((s) => (
              <option key={s.key} value={s.key}>
                {s.title} · {M.dateLabel(s.date)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="rc-toolbar">
        <p>
          {card
            ? `${card.released} of ${card.rows.length} subjects released · published marks only`
            : "Result cards appear when examination results are published."}
        </p>
        <div>
          <button
            className="secondary"
            disabled={!card || busy}
            onClick={() => setPrinting(true)}
          >
            <Printer size={15} />
            Print
          </button>
          <button
            className="primary"
            disabled={!card || busy}
            onClick={download}
          >
            <Download size={15} />
            {busy ? "Preparing PDF…" : "Download PDF"}
          </button>
        </div>
      </div>
      {error && (
        <p className="management-error" role="alert">
          {error}
        </p>
      )}
      {card ? (
        <ResultPaper card={card} />
      ) : (
        <div className="sv-empty">
          <GraduationCap size={30} />
          <h3>No published result card yet</h3>
          <p>
            {student
              ? "Choose another examination, or publish the completed subject results first."
              : "Select a class with enrolled students to view result cards."}
          </p>
        </div>
      )}
      {printing &&
        card &&
        createPortal(
          <div className="rc-print-copy">
            <ResultPaper card={card} />
          </div>,
          document.body,
        )}
    </section>
  );
}
