"use client";
import { useState, useRef } from "react";
import {
  ArrowLeft,
  Upload,
  Download,
  Save,
  Check,
  CalendarDays,
} from "lucide-react";
import * as M from "@/lib/management";
import * as A from "@/lib/academic";
import { validateMarkImport, type ImportedMark } from "@/lib/exam-import";
import { Badge } from "./SchoolBadge";
type Commit = (
  fn: (d: A.SchoolData) => M.ManagementData,
  message: string,
) => boolean;
export function ExamPlanner({
  data,
  actor,
  commit,
  onClose,
  error,
}: {
  data: A.SchoolData;
  actor: A.Actor;
  commit: Commit;
  onClose: () => void;
  error: string;
}) {
  const classes = A.teacherClasses(data, actor.id);
  const [classId, setClassId] = useState(classes[0]?.id || ""),
    [title, setTitle] = useState(""),
    [location, setLocation] = useState(""),
    [date, setDate] = useState(M.today()),
    [selected, setSelected] = useState<string[]>([]),
    [papers, setPapers] = useState<
      Record<string, { total: string; pass: string; date: string }>
    >({});
  const subjects = data.subjects.filter((s) => s.classId === classId),
    all = subjects.length > 0 && subjects.every((s) => selected.includes(s.id));
  function patch(id: string, key: "total" | "pass" | "date", value: string) {
    setPapers((p) => ({
      ...p,
      [id]: {
        total: p[id]?.total ?? "100",
        pass: p[id]?.pass ?? "40",
        date: p[id]?.date ?? "",
        [key]: value,
      },
    }));
  }
  return (
    <form
      className="management-form ex-planner"
      onSubmit={(e) => {
        e.preventDefault();
        if (
          commit(
            (d) =>
              A.scheduleExamPapers(d, actor, {
                title,
                classId,
                location,
                papers: subjects
                  .filter((s) => selected.includes(s.id))
                  .map((s) => ({
                    subjectId: s.id,
                    date: papers[s.id]?.date || date,
                    maxMarks: Number(papers[s.id]?.total ?? 100),
                    passingMarks: Number(papers[s.id]?.pass ?? 40),
                  })),
              }),
            `${selected.length} subject papers scheduled.`,
          )
        )
          onClose();
      }}
    >
      {error && (
        <p className="management-error" role="alert">
          {error}
        </p>
      )}
      <label className="field">
        Exam title
        <input
          required
          value={title}
          placeholder="e.g. First term examination"
          onChange={(e) => setTitle(e.target.value)}
          maxLength={120}
        />
      </label>
      <div className="ex-form-grid">
        <label className="field">
          Class
          <select
            required
            value={classId}
            onChange={(e) => {
              setClassId(e.target.value);
              setSelected([]);
            }}
          >
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Default exam date
          <input
            type="date"
            required
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </label>
      </div>
      <label className="field">
        Room / location
        <input
          required
          value={location}
          placeholder="e.g. Main examination hall"
          onChange={(e) => setLocation(e.target.value)}
          maxLength={150}
        />
      </label>
      <div className="ex-subject-heading">
        <div>
          <h3>Subject papers</h3>
          <p>
            Select one or all subjects. Each paper has its own marks and date.
          </p>
        </div>
        <button
          type="button"
          className="sv-text-button"
          onClick={() => setSelected(all ? [] : subjects.map((s) => s.id))}
        >
          {all ? "Clear selection" : "Select all subjects"}
        </button>
      </div>
      <div className="ex-paper-list">
        {subjects.map((s) => {
          const chosen = selected.includes(s.id),
            teacher = data.teachers.find((t) => t.id === s.teacherId);
          return (
            <section
              className={`ex-paper ${chosen ? "selected" : ""}`}
              key={s.id}
            >
              <label className="ex-paper-check">
                <input
                  type="checkbox"
                  checked={chosen}
                  onChange={(e) =>
                    setSelected((old) =>
                      e.target.checked
                        ? [...old, s.id]
                        : old.filter((id) => id !== s.id),
                    )
                  }
                />
                <span>
                  <strong>{s.name}</strong>
                  <small>{teacher?.name || "Teacher unassigned"}</small>
                </span>
              </label>
              {chosen && (
                <div className="ex-paper-inputs">
                  <label>
                    Date
                    <input
                      type="date"
                      required
                      value={papers[s.id]?.date || date}
                      aria-label={`Exam date for ${s.name}`}
                      onChange={(e) => patch(s.id, "date", e.target.value)}
                    />
                  </label>
                  <label>
                    Total marks
                    <input
                      type="number"
                      required
                      min="1"
                      max="1000"
                      step="1"
                      value={papers[s.id]?.total ?? "100"}
                      aria-label={`Total marks for ${s.name}`}
                      onChange={(e) => patch(s.id, "total", e.target.value)}
                    />
                  </label>
                  <label>
                    Passing marks
                    <input
                      type="number"
                      required
                      min="0"
                      max={papers[s.id]?.total || "100"}
                      step="0.01"
                      value={papers[s.id]?.pass ?? "40"}
                      aria-label={`Passing marks for ${s.name}`}
                      onChange={(e) => patch(s.id, "pass", e.target.value)}
                    />
                  </label>
                </div>
              )}
            </section>
          );
        })}
        {!subjects.length && (
          <p className="scope-note">
            Assign subjects and teachers inside this class before scheduling an
            exam.
          </p>
        )}
      </div>
      <div className="dialog-actions">
        <button type="button" className="secondary" onClick={onClose}>
          Cancel
        </button>
        <button type="submit" className="primary" disabled={!selected.length}>
          <CalendarDays size={16} />
          Schedule {selected.length || ""}{" "}
          {selected.length === 1 ? "paper" : "papers"}
        </button>
      </div>
    </form>
  );
}
export function ExamMarksPage({
  data,
  actor,
  examId,
  onBack,
  commit,
  error,
}: {
  data: A.SchoolData;
  actor: A.Actor;
  examId: string;
  onBack: () => void;
  commit: Commit;
  error: string;
}) {
  const exam = data.academic.exams.find((e) => e.id === examId)!;
  const students = data.students
    .filter((s) => s.classId === exam.classId && s.status === "Active")
    .sort((a, b) => Number(a.roll) - Number(b.roll));
  const [draft, setDraft] = useState<Record<string, string>>(() =>
      Object.fromEntries(
        students.map((s) => {
          const mark = data.academic.marks.find(
            (m) => m.examId === examId && m.studentId === s.id,
          );
          return [s.id, mark ? String(mark.score) : ""];
        }),
      ),
    ),
    [dirty, setDirty] = useState(false),
    [search, setSearch] = useState(""),
    [localError, setLocalError] = useState(""),
    [preview, setPreview] = useState<ImportedMark[]>([]),
    [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const readonly = exam.published || exam.date > M.today(),
    pass = A.passingMarks(exam),
    visible = students.filter((s) =>
      `${s.name} ${s.roll} ${s.fatherName || ""}`
        .toLowerCase()
        .includes(search.toLowerCase()),
    ),
    saved = data.academic.marks.filter(
      (m) => m.examId === examId && students.some((s) => s.id === m.studentId),
    ).length;
  function save() {
    setLocalError("");
    try {
      const entries = students.flatMap((s) => {
        const value = draft[s.id]?.trim();
        if (!value) {
          if (
            data.academic.marks.some(
              (m) => m.examId === examId && m.studentId === s.id,
            )
          )
            throw Error(
              `Restore or enter a mark for ${s.name}; saved marks cannot be cleared.`,
            );
          return [];
        }
        return [{ studentId: s.id, score: Number(value) }];
      });
      if (
        commit(
          (d) => A.saveExamMarks(d, actor, examId, entries),
          "Exam marks saved. Results remain private until published.",
        )
      )
        setDirty(false);
    } catch (e) {
      setLocalError(
        e instanceof Error ? e.message : "Marks could not be saved.",
      );
    }
  }
  async function template() {
    setBusy(true);
    setLocalError("");
    try {
      const { default: Excel } = await import("exceljs/dist/exceljs.min.js");
      const workbook = new Excel.Workbook(),
        sheet = workbook.addWorksheet("Marks");
      sheet.columns = [
        { header: "Class", key: "class", width: 18 },
        { header: "Subject", key: "subject", width: 23 },
        { header: "Student ID", key: "id", width: 30 },
        { header: "Roll number", key: "roll", width: 15 },
        { header: "Student name", key: "name", width: 25 },
        { header: "Father / guardian", key: "father", width: 25 },
        { header: "Marks", key: "marks", width: 14 },
      ];
      for (const s of students)
        sheet.addRow({
          class: data.classes.find((c) => c.id === exam.classId)?.name,
          subject: exam.subject,
          id: s.id,
          roll: s.roll,
          name: s.name,
          father: s.fatherName || s.guardian,
          marks: "",
        });
      sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
      sheet.getRow(1).fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FF65548D" },
      };
      sheet.views = [{ state: "frozen", ySplit: 1 }];
      for (let row = 2; row <= students.length + 1; row++)
        sheet.getCell(`G${row}`).dataValidation = {
          type: "decimal",
          operator: "between",
          allowBlank: true,
          formulae: [0, exam.maxMarks],
          showErrorMessage: true,
          error: `Enter marks from 0 to ${exam.maxMarks}.`,
        };
      const bytes = await workbook.xlsx.writeBuffer(),
        url = URL.createObjectURL(
          new Blob([bytes], {
            type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          }),
        ),
        a = document.createElement("a");
      a.href = url;
      a.download = `${exam.subject.replaceAll(" ", "-")}-marks-template.xlsx`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setLocalError("The template could not be created. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  async function importFile(selected?: File) {
    if (!selected) return;
    setLocalError("");
    setPreview([]);
    setBusy(true);
    try {
      if (!selected.name.toLowerCase().endsWith(".xlsx"))
        throw Error(
          "Choose an Excel .xlsx file. Use the template for the required columns.",
        );
      if (selected.size > 5 * 1024 * 1024)
        throw Error("Choose an Excel file smaller than 5 MB.");
      const { default: Excel } = await import("exceljs/dist/exceljs.min.js"),
        workbook = new Excel.Workbook();
      await workbook.xlsx.load(await selected.arrayBuffer());
      const sheet = workbook.worksheets[0];
      if (!sheet) throw Error("The workbook has no worksheets.");
      if (sheet.columnCount > 30)
        throw Error("The sheet has too many columns. Use the marks template.");
      if (sheet.rowCount > 2001) throw Error("Import at most 2,000 rows.");
      const rows: unknown[][] = [];
      sheet.eachRow({ includeEmpty: true }, (row) => {
        const cells: unknown[] = [];
        for (let i = 1; i <= Math.max(sheet.columnCount, 1); i++) {
          const cell = row.getCell(i);
          cells.push(typeof cell.value === "number" ? cell.value : cell.text);
        }
        rows.push(cells);
      });
      setPreview(validateMarkImport(data, exam, rows));
    } catch (e) {
      setLocalError(
        e instanceof Error ? e.message : "The Excel file could not be read.",
      );
    } finally {
      setBusy(false);
      if (file.current) file.current.value = "";
    }
  }
  return (
    <div className="ex-workspace">
      <button className="sd-back" onClick={onBack}>
        <ArrowLeft size={15} />
        Back to exams
      </button>
      <section className="ex-hero">
        <div>
          <span className="sv-overline">
            {data.classes.find((c) => c.id === exam.classId)?.name} ·{" "}
            {exam.subject}
          </span>
          <h1>{exam.title}</h1>
          <p>
            {M.dateLabel(exam.date)} · {exam.location}
          </p>
        </div>
        <Badge text={A.examStatus(exam)} />
      </section>
      <div className="ex-summary">
        <span>
          <small>Total marks</small>
          <strong>{exam.maxMarks}</strong>
        </span>
        <span>
          <small>Passing marks</small>
          <strong>{pass}</strong>
        </span>
        <span>
          <small>Saved marks</small>
          <strong>
            {saved}
            <small> / {students.length}</small>
          </strong>
        </span>
        <span>
          <small>Results</small>
          <strong className="ex-summary-text">
            {exam.published ? "Published" : "Private"}
          </strong>
        </span>
      </div>
      {exam.date > M.today() && (
        <p className="ex-info">
          This exam is upcoming. Marks entry opens on {M.dateLabel(exam.date)}.
        </p>
      )}
      {exam.published && (
        <p className="ex-info">
          Results are published. Students can see their own scores; this
          register is read-only.
        </p>
      )}
      {(localError || error) && (
        <p className="management-error" role="alert">
          {localError || error}
        </p>
      )}
      <section className="sv-panel ex-register">
        <div className="ex-register-heading">
          <div>
            <h2>Student marks</h2>
            <p>
              {dirty
                ? "Unsaved changes · save before leaving or publishing"
                : exam.published
                  ? "Published scores for this subject paper."
                  : exam.date > M.today()
                    ? "Class roster preview. Marks entry opens on the exam date."
                    : "Enter marks, or import a completed Excel template."}
            </p>
          </div>
          <div className="ex-actions">
            <button className="secondary" disabled={busy} onClick={template}>
              <Download size={15} />
              Excel template
            </button>
            {!readonly && (
              <>
                <button
                  className="secondary"
                  disabled={busy}
                  onClick={() => file.current?.click()}
                >
                  <Upload size={15} />
                  {busy ? "Reading file…" : "Import Excel"}
                </button>
                <input
                  ref={file}
                  className="sr-only"
                  type="file"
                  accept=".xlsx"
                  aria-label="Import exam marks Excel file"
                  onChange={(e) => void importFile(e.target.files?.[0])}
                />
                <button
                  className="primary"
                  disabled={busy || !dirty}
                  onClick={save}
                >
                  <Save size={15} />
                  Save marks
                </button>
              </>
            )}
          </div>
        </div>
        {preview.length > 0 && (
          <section className="ex-import-preview">
            <h3>Import preview · {preview.length} valid rows</h3>
            <p>
              Review the marks below. Apply to the register, then save. Blank
              Excel mark cells are skipped.
            </p>
            <div className="ex-preview-rows">
              {preview.map((row) => (
                <div key={row.studentId}>
                  <span>
                    {row.roll} · {row.name}
                  </span>
                  <strong>
                    {row.score} / {exam.maxMarks}
                  </strong>
                </div>
              ))}
            </div>
            <div className="ex-actions">
              <button className="secondary" onClick={() => setPreview([])}>
                Cancel import
              </button>
              <button
                className="primary"
                onClick={() => {
                  setDraft((old) => ({
                    ...old,
                    ...Object.fromEntries(
                      preview.map((r) => [r.studentId, String(r.score)]),
                    ),
                  }));
                  setDirty(true);
                  setPreview([]);
                }}
              >
                Apply {preview.length} marks
              </button>
            </div>
          </section>
        )}
        <label className="sd-search ex-search">
          Search students
          <input
            value={search}
            placeholder="Name, roll or father name"
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <div className="ex-table-wrap">
          <table className="ex-marks-table">
            <thead>
              <tr>
                <th>Roll no.</th>
                <th>Student</th>
                <th>Father name</th>
                <th>Marks / {exam.maxMarks}</th>
                <th>Result</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((s) => {
                const value = draft[s.id],
                  valid =
                    value !== "" &&
                    value !== undefined &&
                    Number.isFinite(Number(value)) &&
                    Number(value) >= 0 &&
                    Number(value) <= exam.maxMarks;
                return (
                  <tr key={s.id}>
                    <td data-label="Roll no.">{s.roll}</td>
                    <td data-label="Student">
                      <strong>{s.name}</strong>
                    </td>
                    <td data-label="Father name">
                      {s.fatherName || "Not provided"}
                    </td>
                    <td data-label={`Marks / ${exam.maxMarks}`}>
                      <input
                        type="number"
                        min="0"
                        max={exam.maxMarks}
                        step="0.01"
                        disabled={readonly}
                        value={value || ""}
                        aria-label={`Marks for ${s.name}, roll ${s.roll}`}
                        onChange={(e) => {
                          setDraft((old) => ({
                            ...old,
                            [s.id]: e.target.value,
                          }));
                          setDirty(true);
                        }}
                      />
                    </td>
                    <td data-label="Result">
                      <span
                        className={`ex-result ${valid ? (Number(value) >= pass ? "pass" : "fail") : ""}`}
                      >
                        {valid
                          ? Number(value) >= pass
                            ? "Pass"
                            : "Fail"
                          : value
                            ? "Invalid"
                            : "Unmarked"}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {!visible.length && (
          <p className="scope-note">No students match your search.</p>
        )}
        <footer className="ex-register-footer">
          <span>
            {visible.length} of {students.length} students · zero is a valid
            score
          </span>
          {!readonly && (
            <button
              className="secondary"
              disabled={dirty || saved !== students.length || !students.length}
              onClick={() =>
                commit(
                  (d) => A.publishExam(d, actor, examId),
                  "Exam results published.",
                )
              }
            >
              <Check size={15} />
              Publish results
            </button>
          )}
        </footer>
      </section>
    </div>
  );
}
