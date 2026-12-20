import assert from "node:assert/strict";
import * as M from "./fixtures/management.ts";
import * as A from "../lib/academic.ts";
import { populateDemo } from "./fixtures/population.ts";
import { validateMarkImport } from "../lib/exam-import.ts";
import ExcelJS from "exceljs";
const base = populateDemo(M.createManagementSeed({})),
  actor = { role: "Teacher", id: "t1" },
  subjects = base.subjects.filter((s) => s.classId === "c1"),
  before = JSON.stringify(base);
const d = A.scheduleExamPapers(base, actor, {
  title: "Term assessment",
  classId: "c1",
  location: "Exam hall",
  papers: subjects.map((s, i) => ({
    subjectId: s.id,
    date: M.today(),
    maxMarks: i === 0 ? 50 : 100,
    passingMarks: i === 0 ? 20 : 40,
  })),
});
assert.equal(JSON.stringify(base), before);
const papers = d.academic.exams.filter((e) => e.title === "Term assessment");
assert.equal(papers.length, 6);
assert.equal(new Set(papers.map((e) => e.sessionId)).size, 1);
assert.ok(
  papers.every(
    (e) =>
      e.createdBy === "t1" &&
      e.teacherId === d.subjects.find((s) => s.id === e.subjectId).teacherId,
  ),
);
assert.throws(() =>
  A.scheduleExamPapers(base, actor, {
    title: "Bad",
    classId: "c1",
    location: "Hall",
    papers: [
      {
        subjectId: subjects[0].id,
        date: M.today(),
        maxMarks: 50,
        passingMarks: 51,
      },
    ],
  }),
);
assert.throws(() =>
  A.scheduleExamPapers(base, actor, {
    title: "Bad",
    classId: "c1",
    location: "Hall",
    papers: [],
  }),
);
const exam = papers.find((e) => e.subject === "Mathematics"),
  students = d.students.filter(
    (s) => s.classId === "c1" && s.status === "Active",
  );
let marked = A.saveExamMarks(d, actor, exam.id, [
  { studentId: students[0].id, score: 0 },
  { studentId: students[1].id, score: 20 },
]);
assert.equal(
  marked.academic.marks.find(
    (m) => m.examId === exam.id && m.studentId === students[0].id,
  ).score,
  0,
);
assert.throws(() =>
  A.saveExamMarks(d, actor, exam.id, [
    { studentId: students[0].id, score: 25 },
    { studentId: students[1].id, score: 51 },
  ]),
);
assert.ok(!d.academic.marks.some((m) => m.examId === exam.id));
assert.throws(() => A.publishExam(marked, actor, exam.id));
marked = A.saveExamMarks(
  marked,
  actor,
  exam.id,
  students.map((s) => ({ studentId: s.id, score: 25 })),
);
marked = A.publishExam(marked, actor, exam.id);
assert.equal(
  A.studentExams(marked, students[0].id).find((e) => e.exam.id === exam.id).mark
    .score,
  25,
);
assert.throws(() =>
  A.saveExamMarks(marked, actor, exam.id, [
    { studentId: students[0].id, score: 30 },
  ]),
);
const english = papers.find((e) => e.subject === "English");
assert.doesNotThrow(() =>
  A.saveExamMarks(d, { role: "Teacher", id: english.teacherId }, english.id, [
    { studentId: students[0].id, score: 66 },
  ]),
);
assert.throws(() =>
  A.saveExamMarks(d, { role: "Teacher", id: "t3" }, english.id, [
    { studentId: students[0].id, score: 66 },
  ]),
);
const tomorrow = new Date(`${M.today()}T12:00:00Z`);
tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
const upcoming = A.scheduleExamPapers(base, actor, {
  title: "Future",
  classId: "c1",
  location: "Hall",
  papers: [
    {
      subjectId: subjects[0].id,
      date: tomorrow.toISOString().slice(0, 10),
      maxMarks: 100,
      passingMarks: 40,
    },
  ],
});
assert.equal(A.examStatus(upcoming.academic.exams[0]), "Upcoming");
assert.throws(() =>
  A.saveExamMarks(upcoming, actor, upcoming.academic.exams[0].id, [
    { studentId: students[0].id, score: 50 },
  ]),
);
const rows = [
  ["Class", "Subject", "Student ID", "Roll number", "Student name", "Marks"],
  [
    "Class 1",
    "Mathematics",
    students[0].id,
    Number(students[0].roll),
    students[0].name,
    0,
  ],
  [
    "Class 1",
    "Mathematics",
    students[1].id,
    students[1].roll,
    students[1].name,
    49.5,
  ],
];
assert.equal(validateMarkImport(d, exam, rows)[0].score, 0);
assert.equal(validateMarkImport(d, exam, rows).length, 2);
assert.throws(() => validateMarkImport(d, exam, [rows[0], rows[1], rows[1]]));
assert.throws(() =>
  validateMarkImport(d, exam, [
    rows[0],
    ["Class 2", "Mathematics", students[0].id, students[0].roll, "", 20],
  ]),
);
assert.throws(() =>
  validateMarkImport(d, exam, [
    rows[0],
    ["Class 1", "English", students[0].id, students[0].roll, "", 20],
  ]),
);
assert.throws(() =>
  validateMarkImport(d, exam, [
    rows[0],
    ["Class 1", "Mathematics", students[0].id, students[0].roll, "", 51],
  ]),
);
const workbook = new ExcelJS.Workbook(),
  sheet = workbook.addWorksheet("Marks");
sheet.addRows(rows);
const bytes = await workbook.xlsx.writeBuffer(),
  read = new ExcelJS.Workbook();
await read.xlsx.load(bytes);
const roundtrip = [];
read.worksheets[0].eachRow((row) => roundtrip.push(row.values.slice(1)));
assert.equal(validateMarkImport(d, exam, roundtrip).length, 2);
console.log(
  "Passed exam flows: six subject papers, independent pass/total marks, teacher ownership, future guards, atomic marks, zero scores, publication locks and Excel roundtrip/import validation.",
);
