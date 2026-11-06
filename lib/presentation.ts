import * as M from "./management.ts";
import type { Lesson, SchoolData } from "./academic.ts";
export const weekdayNames = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];
export const percent = (value: number, total: number) =>
  total > 0 ? Math.round((value / total) * 100) : null;
export function attendanceSeries(
  d: M.ManagementData,
  options: { classIds?: string[]; studentId?: string; date?: string } = {},
) {
  const counts: { label: string; value: number; color: string }[] = [
    { label: "Present", value: 0, color: "#20976b" },
    { label: "Late", value: 0, color: "#c68a12" },
    { label: "Absent", value: 0, color: "#d34d5b" },
    { label: "Excused", value: 0, color: "#4385c6" },
    { label: "Unmarked", value: 0, color: "#e5e8ef" },
  ];
  const records = options.studentId
    ? d.registers
        .filter((r) => r.marks[options.studentId!])
        .map((r) => r.marks[options.studentId!])
    : d.students
        .filter(
          (s) =>
            s.status === "Active" &&
            (!options.classIds || options.classIds.includes(s.classId)),
        )
        .map(
          (s) =>
            d.registers.find(
              (r) =>
                r.classId === s.classId &&
                r.date === (options.date || M.today()),
            )?.marks[s.id] || "Unmarked",
        );
  for (const mark of records) {
    const item = counts.find((c) => c.label === mark);
    if (item) item.value++;
  }
  const total = counts.reduce((n, c) => n + c.value, 0),
    marked = total - counts[4].value;
  return {
    counts,
    total,
    marked,
    present: counts[0].value + counts[1].value,
    rate: percent(counts[0].value + counts[1].value, marked),
  };
}
export function collectionSeries(fees: M.Fee[]) {
  const total = M.round(fees.reduce((n, f) => n + f.amount, 0)),
    paid = M.round(fees.reduce((n, f) => n + M.paid(f), 0));
  return {
    total,
    paid,
    balance: M.round(total - paid),
    rate: percent(paid, total),
  };
}
export function expenseSeries(expenses: M.Expense[]) {
  const groups = new Map<string, number>();
  for (const expense of expenses)
    groups.set(
      expense.category,
      M.round((groups.get(expense.category) || 0) + expense.amount),
    );
  return [...groups]
    .map(([label, value]) => ({ label, value }))
    .sort((a, b) => b.value - a.value);
}
export function calendarCells(month: string) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))
    throw Error("Invalid calendar month");
  const first = new Date(`${month}-01T12:00:00Z`),
    offset = (first.getUTCDay() + 6) % 7;
  return Array.from({ length: 42 }, (_, i) => {
    const d = new Date(first);
    d.setUTCDate(1 - offset + i);
    return d.toISOString().slice(0, 10);
  });
}
export function lessonSlots(lessons: Lesson[]) {
  return [
    ...new Map(
      lessons.map((l) => [
        `${l.start}-${l.end}`,
        { key: `${l.start}-${l.end}`, start: l.start, end: l.end },
      ]),
    ).values(),
  ].sort(
    (a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end),
  );
}
export function studentResults(d: SchoolData, studentId: string) {
  const student = d.students.find((s) => s.id === studentId);
  if (!student) return [];
  const exams = d.academic.exams
    .filter((e) => e.classId === student.classId && e.published)
    .flatMap((e) => {
      const mark = d.academic.marks.find(
        (m) => m.examId === e.id && m.studentId === studentId,
      );
      return mark
        ? [
            {
              id: e.id,
              title: e.title,
              score: mark.score,
              max: e.maxMarks,
              date: e.date,
              type: "Exam",
            },
          ]
        : [];
    });
  const homework = d.academic.submissions
    .filter((s) => s.studentId === studentId && s.score !== undefined)
    .flatMap((s) => {
      const h = d.academic.homework.find(
        (h) => h.id === s.homeworkId && h.classId === student.classId,
      );
      return h
        ? [
            {
              id: h.id,
              title: h.title,
              score: s.score!,
              max: h.maxMarks,
              date: s.gradedOn || s.submittedOn,
              type: "Homework",
            },
          ]
        : [];
    });
  return [...exams, ...homework].sort((a, b) => b.date.localeCompare(a.date));
}
