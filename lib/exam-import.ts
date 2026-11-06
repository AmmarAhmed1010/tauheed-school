import type { SchoolData, Exam } from "./academic.ts";
export type ImportedMark = {
  studentId: string;
  roll: string;
  name: string;
  score: number;
};
const norm = (s: unknown) =>
  String(s ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
const rollKey = (s: unknown) =>
  String(s ?? "")
    .trim()
    .replace(/^0+(?=\d)/, "");
export function validateMarkImport(
  data: SchoolData,
  exam: Exam,
  rows: unknown[][],
): ImportedMark[] {
  if (rows.length < 2)
    throw Error("The sheet has no student marks. Use the template below.");
  if (rows.length > 2001) throw Error("Import at most 2,000 student rows.");
  const headers = rows[0].map(norm),
    column = (names: string[]) => headers.findIndex((h) => names.includes(h));
  const roll = column(["rollnumber", "rollno", "roll"]),
    marks = column(["marks", "obtainedmarks", "score"]),
    classCol = column(["class", "classname"]),
    subjectCol = column(["subject", "subjectname"]),
    idCol = column(["studentid"]);
  if ([roll, marks, classCol, subjectCol].some((c) => c < 0))
    throw Error(
      "Required columns: Class, Subject, Roll number, Marks. Download the Excel template.",
    );
  const cl = data.classes.find((c) => c.id === exam.classId)!,
    roster = data.students.filter(
      (s) => s.classId === exam.classId && s.status === "Active",
    ),
    seen = new Set<string>(),
    entries: ImportedMark[] = [];
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    if (!row.some((v) => String(v ?? "").trim())) continue;
    if (String(row[marks] ?? "").trim() === "") continue;
    const prefix = `Row ${i + 1}: `;
    if (
      norm(row[classCol]) !== norm(cl.name) ||
      norm(row[subjectCol]) !== norm(exam.subject)
    )
      throw Error(prefix + "class or subject does not match this exam.");
    const matches = roster.filter(
      (s) => rollKey(s.roll) === rollKey(row[roll]),
    );
    if (matches.length !== 1)
      throw Error(prefix + "roll number is missing, unknown or ambiguous.");
    const student = matches[0];
    if (
      idCol >= 0 &&
      String(row[idCol] ?? "").trim() &&
      String(row[idCol]).trim() !== student.id
    )
      throw Error(prefix + "student ID and roll number do not match.");
    if (seen.has(student.id))
      throw Error(prefix + "duplicate student roll number.");
    seen.add(student.id);
    const raw = String(row[marks]).trim(),
      score = Number(raw);
    if (
      !/^\d+(\.\d{1,2})?$/.test(raw) ||
      !Number.isFinite(score) ||
      score < 0 ||
      score > exam.maxMarks
    )
      throw Error(
        prefix +
          `marks must be between 0 and ${exam.maxMarks}, with at most two decimals.`,
      );
    entries.push({
      studentId: student.id,
      roll: student.roll,
      name: student.name,
      score,
    });
  }
  if (!entries.length)
    throw Error("No filled mark cells were found. Blank marks are skipped.");
  return entries;
}
