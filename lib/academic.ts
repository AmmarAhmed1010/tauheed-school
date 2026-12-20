import * as M from "./management.ts";
export type Actor = { role: "Teacher" | "Student"; id: string };
export type Homework = {
  id: string;
  teacherId: string;
  classId: string;
  title: string;
  subject: string;
  instructions: string;
  due: string;
  maxMarks: number;
};
export type Submission = {
  id: string;
  homeworkId: string;
  studentId: string;
  text: string;
  submittedOn: string;
  score?: number;
  feedback: string;
  gradedOn?: string;
};
export type Exam = {
  passingMarks?: number;
  subjectId?: string;
  sessionId?: string;
  createdBy?: string;
  id: string;
  teacherId: string;
  classId: string;
  title: string;
  subject: string;
  date: string;
  location: string;
  maxMarks: number;
  published: boolean;
};
export type ExamMark = {
  examId: string;
  studentId: string;
  score: number;
  feedback: string;
};
export type Lesson = {
  id: string;
  classId: string;
  teacherId: string;
  subject: string;
  weekday: number;
  start: string;
  end: string;
  room: string;
};
export type AcademicData = {
  homework: Homework[];
  submissions: Submission[];
  exams: Exam[];
  marks: ExamMark[];
  lessons: Lesson[];
};
export type SchoolData = M.ManagementData & { academic: AcademicData };
export const SCHOOL_KEY = "school-pk-management-v1";
const required = (s: string, label: string) => {
  if (!s.trim()) throw Error(`Enter ${label}.`);
};
function validDate(s: string) {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(s) ||
    !Number.isFinite(Date.parse(s)) ||
    new Date(`${s}T12:00:00Z`).toISOString().slice(0, 10) !== s
  )
    throw Error("Choose a valid date.");
}
function maxMarks(n: number) {
  if (!Number.isInteger(n) || n < 1 || n > 1000)
    throw Error("Maximum marks must be a whole number from 1 to 1,000.");
}
function score(value: number, max: number) {
  if (
    !Number.isFinite(value) ||
    value < 0 ||
    value > max ||
    Math.abs(M.round(value) - value) > 0.000001
  )
    throw Error(
      `Marks must be between 0 and ${max}, with at most two decimal places.`,
    );
}
export function teacherClasses(d: M.ManagementData, teacherId: string) {
  if (!d.teachers.some((t) => t.id === teacherId && t.status !== "Inactive"))
    return [];
  return d.classes.filter(
    (c) =>
      c.teacherId === teacherId ||
      d.subjects.some((s) => s.teacherId === teacherId && s.classId === c.id),
  );
}
export function requireTeacher(
  d: M.ManagementData,
  actor: Actor,
  classId?: string,
) {
  if (
    actor.role !== "Teacher" ||
    !d.teachers.some((t) => t.id === actor.id && t.status !== "Inactive")
  )
    throw Error("An active teacher preview is required.");
  if (classId && !teacherClasses(d, actor.id).some((c) => c.id === classId))
    throw Error("This class is not assigned to this teacher.");
}
export function requireStudent(d: M.ManagementData, actor: Actor) {
  const s = d.students.find((s) => s.id === actor.id && s.status === "Active");
  if (actor.role !== "Student" || !s)
    throw Error("An active student preview is required.");
  return s;
}
export function ensureAcademic(data: M.ManagementData): SchoolData {
  const d = structuredClone(data) as SchoolData;
  if (!d.academic) {
    d.academic = {
      homework: [],
      submissions: [],
      exams: [],
      marks: [],
      lessons: [],
    };
    const future = (days: number) => {
      const date = new Date(`${M.today()}T12:00:00Z`);
      date.setUTCDate(date.getUTCDate() + days);
      return date.toISOString().slice(0, 10);
    };
    for (const c of d.classes) {
      const t = d.teachers.find((t) => t.id === c.teacherId);
      if (!t) continue;
      const subject =
        d.subjects.find((s) => s.classId === c.id && s.teacherId === t.id)
          ?.name || t.subject;
      d.academic.homework.push({
        id: `hw-${c.id}`,
        teacherId: t.id,
        classId: c.id,
        title: `${subject} practice`,
        subject,
        instructions: `Complete the practice questions from the current ${subject.toLowerCase()} chapter. Show your working and explain your answers.`,
        due: future(2),
        maxMarks: 10,
      });
      for (let weekday = 1; weekday <= 5; weekday++)
        d.academic.lessons.push({
          id: `lesson-${c.id}-${weekday}`,
          classId: c.id,
          teacherId: t.id,
          subject,
          weekday,
          start: "09:00",
          end: "09:45",
          room:
            c.id === "c1"
              ? "Room 204"
              : c.id === "c2"
                ? "Science lab"
                : "Room 108",
        });
    }
    if (
      d.classes.some((c) => c.id === "c1") &&
      d.teachers.some((t) => t.id === "t1")
    ) {
      d.academic.exams.push(
        {
          id: "exam-maths-1",
          teacherId: "t1",
          classId: "c1",
          title: "Mathematics assessment",
          subject: "Mathematics",
          date: M.today(),
          location: "Room 204",
          maxMarks: 100,
          published: true,
        },
        {
          id: "exam-maths-2",
          teacherId: "t1",
          classId: "c1",
          title: "Mathematics mid-term",
          subject: "Mathematics",
          date: future(7),
          location: "Room 204",
          maxMarks: 100,
          published: false,
        },
      );
      for (const [studentId, value] of [
        ["s1", 86],
        ["s2", 78],
      ] as const)
        if (d.students.some((s) => s.id === studentId && s.classId === "c1"))
          d.academic.marks.push({
            examId: "exam-maths-1",
            studentId,
            score: value,
            feedback: "Published assessment result.",
          });
    }
    if (
      d.students.some((s) => s.id === "s1" && s.classId === "c1") &&
      d.academic.homework.some((h) => h.id === "hw-c1")
    )
      d.academic.submissions.push({
        id: "submission-s1",
        homeworkId: "hw-c1",
        studentId: "s1",
        text: "Practice questions completed, with working shown for each answer.",
        submittedOn: M.today(),
        score: 8,
        feedback: "Good working. Check the final simplification in question 3.",
        gradedOn: M.today(),
      });
    if (
      d.students.some((s) => s.id === "s2" && s.classId === "c1") &&
      d.academic.homework.some((h) => h.id === "hw-c1")
    )
      d.academic.submissions.push({
        id: "submission-s2",
        homeworkId: "hw-c1",
        studentId: "s2",
        text: "My completed chapter practice answers and working.",
        submittedOn: M.today(),
        feedback: "",
      });
  }
  if (
    !["homework", "submissions", "exams", "marks", "lessons"].every((k) =>
      Array.isArray((d.academic as unknown as Record<string, unknown>)[k]),
    )
  )
    throw Error(
      "Saved academic records could not be read. Existing data was left untouched.",
    );
  // Link older named leave records only when the applicant is unambiguous.
  for (const r of d.requests) {
    if (r.requesterId || !/leave/i.test(r.name)) continue;
    const people = [
      ...d.teachers
        .filter((t) => t.name === r.person)
        .map((t) => ({ role: "Teacher" as const, id: t.id })),
      ...d.students
        .filter((s) => s.name === r.person)
        .map((s) => ({ role: "Student" as const, id: s.id })),
    ];
    if (people.length === 1) {
      r.requesterRole = people[0].role;
      r.requesterId = people[0].id;
    }
  }
  return d;
}
export function visibleNotices(d: M.ManagementData, role: Actor["role"]) {
  const audiences =
    role === "Teacher"
      ? ["All staff", "Whole school"]
      : ["All families", "All students", "Whole school"];
  return d.notices.filter(
    (n) =>
      n.status === "Published" &&
      n.date <= M.today() &&
      audiences.includes(n.audience),
  );
}
export function ownRequests(d: M.ManagementData, a: Actor) {
  return d.requests.filter(
    (r) => r.requesterRole === a.role && r.requesterId === a.id,
  );
}
export function createHomework(
  data: SchoolData,
  actor: Actor,
  input: Omit<Homework, "id" | "teacherId">,
) {
  const d = structuredClone(data);
  requireTeacher(d, actor, input.classId);
  required(input.title, "a homework title");
  required(input.subject, "a subject");
  required(input.instructions, "the instructions");
  validDate(input.due);
  maxMarks(input.maxMarks);
  d.academic.homework.unshift({ ...input, id: M.id(), teacherId: actor.id });
  return d;
}
export function submitHomework(
  data: SchoolData,
  actor: Actor,
  homeworkId: string,
  text: string,
) {
  const d = structuredClone(data),
    s = requireStudent(d, actor),
    h = d.academic.homework.find((h) => h.id === homeworkId);
  if (!h || h.classId !== s.classId)
    throw Error("This assignment is not for this student's class.");
  required(text, "your homework response");
  if (text.trim().length > 6000)
    throw Error("Keep the response within 6,000 characters.");
  const existing = d.academic.submissions.find(
    (x) => x.homeworkId === h.id && x.studentId === s.id,
  );
  if (existing?.score !== undefined)
    throw Error("Reviewed homework cannot be changed. Contact your teacher.");
  if (existing) {
    existing.text = text.trim();
    existing.submittedOn = M.today();
  } else
    d.academic.submissions.push({
      id: M.id(),
      homeworkId: h.id,
      studentId: s.id,
      text: text.trim(),
      submittedOn: M.today(),
      feedback: "",
    });
  return d;
}
export function gradeHomework(
  data: SchoolData,
  actor: Actor,
  submissionId: string,
  value: number,
  feedback: string,
) {
  const d = structuredClone(data),
    s = d.academic.submissions.find((s) => s.id === submissionId),
    h = d.academic.homework.find((h) => h.id === s?.homeworkId);
  if (!s || !h || h.teacherId !== actor.id)
    throw Error("This submission does not belong to this teacher.");
  requireTeacher(d, actor, h.classId);
  score(value, h.maxMarks);
  required(feedback, "feedback for the student");
  s.score = value;
  s.feedback = feedback.trim();
  s.gradedOn = M.today();
  return d;
}
export function saveTeacherRegister(
  data: SchoolData,
  actor: Actor,
  classId: string,
  date: string,
  marks: Record<string, M.Mark>,
) {
  requireTeacher(data, actor, classId);
  return ensureAcademic(M.saveRegister(data, classId, date, marks));
}
export function createExam(
  data: SchoolData,
  actor: Actor,
  input: Omit<Exam, "id" | "teacherId" | "published">,
) {
  const d = structuredClone(data);
  requireTeacher(d, actor, input.classId);
  required(input.title, "an exam title");
  required(input.subject, "a subject");
  required(input.location, "a room or location");
  validDate(input.date);
  maxMarks(input.maxMarks);
  score(input.passingMarks ?? Math.ceil(input.maxMarks * 0.4), input.maxMarks);
  d.academic.exams.unshift({
    ...input,
    id: M.id(),
    teacherId: actor.id,
    published: false,
  });
  return d;
}
export const passingMarks = (exam: Exam) =>
  exam.passingMarks ?? Math.ceil(exam.maxMarks * 0.4);
export const examStatus = (exam: Exam) =>
  exam.published
    ? "Results published"
    : exam.date > M.today()
      ? "Upcoming"
      : "Completed";
export function scheduleExamPapers(
  data: SchoolData,
  actor: Actor,
  input: {
    title: string;
    classId: string;
    location: string;
    papers: {
      subjectId: string;
      date: string;
      maxMarks: number;
      passingMarks: number;
    }[];
  },
) {
  requireTeacher(data, actor, input.classId);
  required(input.title, "an exam title");
  required(input.location, "a location");
  if (!input.papers.length) throw Error("Select at least one subject.");
  const seen = new Set<string>();
  let d = structuredClone(data);
  const sessionId = M.id();
  for (const paper of input.papers) {
    if (seen.has(paper.subjectId))
      throw Error("A subject can only be selected once.");
    seen.add(paper.subjectId);
    const subject = data.subjects.find(
      (s) => s.id === paper.subjectId && s.classId === input.classId,
    );
    if (!subject) throw Error("Choose a subject assigned to this class.");
    const teacher = data.teachers.find(
      (t) => t.id === subject.teacherId && t.status !== "Inactive",
    );
    if (!teacher)
      throw Error(`Assign an active teacher to ${subject.name} first.`);
    d = createExam(d, actor, {
      title: input.title,
      classId: input.classId,
      location: input.location,
      subject: subject.name,
      date: paper.date,
      maxMarks: paper.maxMarks,
      passingMarks: paper.passingMarks,
      subjectId: subject.id,
      sessionId,
      createdBy: actor.id,
    });
    d.academic.exams[0].teacherId = subject.teacherId;
  }
  return d;
}
export function saveExamMarks(
  data: SchoolData,
  actor: Actor,
  examId: string,
  entries: { studentId: string; score: number }[],
) {
  const seen = new Set<string>();
  let d = data;
  if (!entries.length) throw Error("Enter at least one mark.");
  for (const entry of entries) {
    if (seen.has(entry.studentId))
      throw Error("A student appears more than once.");
    seen.add(entry.studentId);
    const old = data.academic.marks.find(
      (m) => m.examId === examId && m.studentId === entry.studentId,
    );
    d = recordExamMark(
      d,
      actor,
      examId,
      entry.studentId,
      entry.score,
      old?.feedback || "",
    );
  }
  return d;
}
export function recordExamMark(
  data: SchoolData,
  actor: Actor,
  examId: string,
  studentId: string,
  value: number,
  feedback: string,
) {
  const d = structuredClone(data),
    e = d.academic.exams.find((e) => e.id === examId);
  if (!e || (e.teacherId !== actor.id && e.createdBy !== actor.id))
    throw Error("This exam does not belong to this teacher.");
  requireTeacher(d, actor, e.classId);
  if (e.published) throw Error("Published results cannot be changed.");
  if (e.date > M.today())
    throw Error("Marks can be entered on or after the exam date.");
  if (
    !d.students.some(
      (s) =>
        s.id === studentId && s.classId === e.classId && s.status === "Active",
    )
  )
    throw Error("Choose an active student in the exam class.");
  score(value, e.maxMarks);
  const found = d.academic.marks.find(
    (m) => m.examId === e.id && m.studentId === studentId,
  );
  if (found) Object.assign(found, { score: value, feedback: feedback.trim() });
  else
    d.academic.marks.push({
      examId: e.id,
      studentId,
      score: value,
      feedback: feedback.trim(),
    });
  return d;
}
export function publishExam(data: SchoolData, actor: Actor, examId: string) {
  const e = data.academic.exams.find((e) => e.id === examId);
  if (!e || (e.teacherId !== actor.id && e.createdBy !== actor.id))
    throw Error("This exam does not belong to this teacher.");
  requireTeacher(data, actor, e.classId);
  return publishSchoolExam(data, examId);
}
export function publishSchoolExam(data: SchoolData, examId: string) {
  const d = structuredClone(data);
  const e = d.academic.exams.find(e => e.id === examId);
  if (!e) throw Error("Exam not found.");
  if (e.published) throw Error("Results are already published.");
  if (e.date > M.today()) throw Error("A future exam cannot be published.");
  const students = d.students.filter(
    (s) => s.classId === e.classId && s.status === "Active",
  );
  if (
    !students.length ||
    students.some(
      (s) =>
        !d.academic.marks.some(
          (m) => m.examId === e.id && m.studentId === s.id,
        ),
    )
  )
    throw Error("Enter marks for every active student before publishing.");
  e.published = true;
  return d;
}
export function studentExams(d: SchoolData, studentId: string) {
  const s = d.students.find((s) => s.id === studentId);
  return s
    ? d.academic.exams
        .filter((e) => e.classId === s.classId)
        .map((e) => ({
          exam: e,
          mark: e.published
            ? d.academic.marks.find(
                (m) => m.examId === e.id && m.studentId === s.id,
              )
            : undefined,
        }))
    : [];
}
export function sendRequest(
  data: SchoolData,
  actor: Actor,
  input: {
    kind: "Leave" | "Book request";
    from: string;
    to: string;
    reason: string;
    classId?: string;
    bookId?: string;
    copies?: number;
  },
) {
  let name: string,
    branchId: string,
    person: string,
    reason = input.reason;
  required(reason, "a reason");
  if (actor.role === "Teacher") {
    requireTeacher(
      data,
      actor,
      input.kind === "Book request" ? input.classId : undefined,
    );
    const t = data.teachers.find((t) => t.id === actor.id)!;
    branchId = t.branchId;
    person = t.name;
    name = input.kind === "Leave" ? "Teacher leave" : "Book request";
    if (input.kind === "Book request") {
      const b = data.books.find((b) => b.id === input.bookId);
      if (!b || !input.classId)
        throw Error("Choose a book and assigned class.");
      if (
        !Number.isInteger(input.copies) ||
        input.copies! < 1 ||
        input.copies! > 100
      )
        throw Error("Request between 1 and 100 copies.");
      reason = `${b.title} · ${input.copies} copies · ${data.classes.find((c) => c.id === input.classId)?.name}\n${reason}`;
    }
  } else {
    const s = requireStudent(data, actor);
    if (input.kind !== "Leave")
      throw Error("Students can only submit their own leave request.");
    branchId = data.classes.find((c) => c.id === s.classId)?.branchId || "";
    person = s.name;
    name = "Student leave";
  }
  const next = M.addRequest(data, {
    name,
    person,
    branchId,
    from: input.from,
    to: input.to,
    reason,
    requesterRole: actor.role,
    requesterId: actor.id,
    ...(input.classId ? { classId: input.classId } : {}),
  });
  return ensureAcademic(next);
}
export function updateTeacherProfile(
  data: SchoolData,
  actor: Actor,
  input: { phone: string; email: string },
) {
  const d = structuredClone(data);
  requireTeacher(d, actor);
  const t = d.teachers.find((t) => t.id === actor.id)!;
  required(input.phone, "a contact phone number");
  if (input.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email))
    throw Error("Enter a valid email address.");
  if (
    input.email &&
    d.teachers.some(
      (t) =>
        t.id !== actor.id &&
        t.email.toLowerCase() === input.email.toLowerCase(),
    )
  )
    throw Error("This email belongs to another teacher.");
  t.phone = input.phone.trim();
  t.email = input.email.trim();
  return d;
}
export function studentAttendance(d: SchoolData, studentId: string) {
  return d.registers
    .filter((r) => r.marks[studentId] !== undefined)
    .map((r) => ({
      id: r.id,
      date: r.date,
      classId: r.classId,
      mark: r.marks[studentId],
    }))
    .sort((a, b) => b.date.localeCompare(a.date));
}
export function studentFees(d: SchoolData, actor: Actor) {
  requireStudent(d, actor);
  return d.fees.filter((f) => f.studentId === actor.id);
}
