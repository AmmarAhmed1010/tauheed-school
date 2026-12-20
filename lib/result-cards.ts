import * as M from "./management.ts";
import * as A from "./academic.ts";
export type ResultLine = {
  subject: string;
  total: number | null;
  passing: number | null;
  obtained: number | null;
  status: "Pass" | "Fail" | "Pending";
};
export type StudentResultCard = {
  studentId: string;
  name: string;
  fatherName: string;
  roll: string;
  className: string;
  branch: string;
  address: string;
  assessment: string;
  sessionKey: string;
  examDates: string;
  issued: string;
  rows: ResultLine[];
  obtained: number;
  total: number | null;
  percentage: number | null;
  overall: "Pass" | "Fail" | "Pending";
  released: number;
};
const groupKey = (e: A.Exam) =>
  e.sessionId || `legacy:${e.classId}:${e.title}:${e.date}`;
export function resultSessions(data: A.SchoolData, classId: string) {
  const groups = new Map<
    string,
    { key: string; title: string; date: string; published: number }
  >();
  for (const exam of data.academic.exams.filter((e) => e.classId === classId)) {
    const key = groupKey(exam),
      group = groups.get(key) || {
        key,
        title: exam.title,
        date: exam.date,
        published: 0,
      };
    if (exam.published) group.published++;
    if (exam.date > group.date) group.date = exam.date;
    groups.set(key, group);
  }
  return [...groups.values()]
    .filter((g) => g.published > 0)
    .sort((a, b) => b.published - a.published || b.date.localeCompare(a.date));
}
export function buildResultCard(
  data: A.SchoolData,
  studentId: string,
  sessionKey: string,
  actor?: A.Actor,
): StudentResultCard {
  const student = data.students.find((s) => s.id === studentId);
  if (!student) throw Error("Student not found.");
  if (actor?.role === "Student" && actor.id !== studentId)
    throw Error("You can only view your own result card.");
  if (
    actor?.role === "Teacher" &&
    !A.teacherClasses(data, actor.id).some((c) => c.id === student.classId)
  )
    throw Error("This student is outside your assigned classes.");
  const c = data.classes.find((c) => c.id === student.classId);
  if (!c) throw Error("The student has no assigned class.");
  const session = resultSessions(data, c.id).find((g) => g.key === sessionKey);
  if (!session)
    throw Error("No published results are available for this assessment.");
  const papers = data.academic.exams.filter(
      (e) => e.classId === c.id && groupKey(e) === sessionKey,
    ),
    subjects = data.subjects
      .filter((s) => s.classId === c.id)
      .map((s) => s.name);
  for (const e of papers)
    if (!subjects.some((s) => s.toLowerCase() === e.subject.toLowerCase()))
      subjects.push(e.subject);
  const rows: ResultLine[] = subjects.map((subject) => {
    const exam = papers.find(
      (e) => e.subject.toLowerCase() === subject.toLowerCase(),
    );
    const mark = exam?.published
      ? data.academic.marks.find(
          (m) => m.examId === exam.id && m.studentId === studentId,
        )
      : undefined;
    return {
      subject,
      total: exam?.maxMarks ?? null,
      passing: exam ? A.passingMarks(exam) : null,
      obtained: mark?.score ?? null,
      status:
        mark && exam
          ? mark.score >= A.passingMarks(exam)
            ? "Pass"
            : "Fail"
          : "Pending",
    };
  });
  const complete = rows.length > 0 && rows.every((r) => r.status !== "Pending"),
    obtained = M.round(rows.reduce((n, r) => n + (r.obtained ?? 0), 0)),
    total = rows.every((r) => r.total !== null)
      ? M.round(rows.reduce((n, r) => n + r.total!, 0))
      : null,
    branch = data.branches.find((b) => b.id === c.branchId),
    dates = [...new Set(papers.map((e) => e.date))].sort();
  return {
    studentId: student.id,
    name: student.name,
    fatherName: student.fatherName || "Not provided",
    roll: student.roll,
    className: c.name,
    branch: branch?.name || "Tauheed School",
    address: branch?.address || "",
    assessment: session.title,
    sessionKey,
    examDates:
      dates.length === 1
        ? M.dateLabel(dates[0])
        : `${M.dateLabel(dates[0])} - ${M.dateLabel(dates[dates.length - 1])}`,
    issued: M.dateLabel(M.today()),
    rows,
    obtained,
    total,
    percentage: complete && total ? M.round((obtained / total) * 100) : null,
    overall: !complete
      ? "Pending"
      : rows.some((r) => r.status === "Fail")
        ? "Fail"
        : "Pass",
    released: rows.filter((r) => r.status !== "Pending").length,
  };
}
