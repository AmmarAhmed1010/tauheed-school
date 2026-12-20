// Test fixtures only. Never imported by the application.
import * as M from "../../lib/management.ts";
import * as A from "../../lib/academic.ts";
import { libraryCatalog } from "../../lib/library-catalog.ts";
type ManagementDataWithEdition = M.ManagementData & { demoEdition?: number };
export const classSizes = [32, 35, 31, 38, 34, 36, 33, 40, 37, 30];
const given = [
  "Areeba",
  "Muhammad",
  "Hania",
  "Ibrahim",
  "Sana",
  "Mustafa",
  "Eman",
  "Rayyan",
  "Alina",
  "Usman",
  "Hafsa",
  "Danish",
  "Mehwish",
  "Saad",
  "Inaya",
  "Bilal",
  "Hoorain",
  "Abdullah",
  "Dua",
  "Shahzaib",
  "Aiza",
  "Fahad",
  "Zoya",
  "Haris",
  "Mahnoor",
  "Talha",
  "Minal",
  "Yahya",
  "Laiba",
  "Sameer",
  "Anaya",
  "Huzaifa",
  "Misha",
  "Arham",
  "Saira",
  "Sufyan",
  "Iqra",
  "Azlan",
  "Rida",
  "Hammad",
];
const family = [
  "Khan",
  "Ahmed",
  "Siddiqui",
  "Malik",
  "Hussain",
  "Sheikh",
  "Qureshi",
  "Raza",
  "Farooqi",
  "Iqbal",
  "Ansari",
  "Shah",
  "Butt",
  "Mirza",
  "Abbasi",
  "Yousuf",
  "Rehman",
  "Hashmi",
  "Akhtar",
  "Nawaz",
];
const subjects = [
  "Mathematics",
  "English",
  "Urdu",
  "Science",
  "Islamiat",
  "Computer Studies",
];
function demoMonths(today: string) {
  const end = new Date(`${today}T12:00:00Z`);
  return Array.from({ length: 6 }, (_, index) => {
    const first = new Date(
      Date.UTC(end.getUTCFullYear(), end.getUTCMonth() - 5 + index, 1),
    );
    const year = first.getUTCFullYear(),
      month = first.getUTCMonth(),
      key = `${year}-${String(month + 1).padStart(2, "0")}`,
      days = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    return {
      key,
      days,
      isCurrent: key === today.slice(0, 7),
      cutoff: key === today.slice(0, 7) ? end.getUTCDate() : days,
      label: new Intl.DateTimeFormat("en", {
        month: "long",
        timeZone: "UTC",
      }).format(first),
    };
  });
}
function monthDate(month: { key: string; days: number }, day: number) {
  return `${month.key}-${String(Math.min(month.days, day)).padStart(2, "0")}`;
}
function monthEndSchoolDay(month: { key: string; days: number }) {
  const date = new Date(`${monthDate(month, month.days)}T12:00:00Z`);
  while ([0, 6].includes(date.getUTCDay())) date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}
function monthSchoolDay(month: { key: string; days: number }, day: number) {
  const date = new Date(`${monthDate(month, day)}T12:00:00Z`);
  while ([0, 6].includes(date.getUTCDay())) date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}
/** Idempotent demo expansion: retains IDs, payments, decisions and user-entered records. */
export function populateDemo(base: M.ManagementData): A.SchoolData {
  if ((base as ManagementDataWithEdition).demoEdition === 7) return A.ensureAcademic(base);
  const d = A.ensureAcademic(base);
  const timeline = demoMonths(M.today()),
    historyMonths = timeline.slice(0, -1);
  for (const subject of d.subjects) {
    if (subject.id === "sub1" && subject.books === "Mathematics for Year 7")
      subject.books = "Class 1 Mathematics textbook\nNumber skills workbook";
  }
  const oldBook = d.books.find(
    (b) => b.id === "bk1" && b.title === "Mathematics for Year 7",
  );
  if (oldBook) oldBook.title = "Class 1 Mathematics";
  for (const student of d.students) {
    const match = /^demo-student-(\d+)-(\d+)$/.exec(student.id);
    if (!match) continue;
    const index = (Number(match[1]) - 1) * 41 + Number(match[2]) - 1,
      oldFamily = family[Math.floor(index / 40) % family.length],
      newFamily = family[(index * 7 + Math.floor(index / 40)) % family.length];
    if (student.name === `${given[index % given.length]} ${oldFamily}`)
      student.name = `${given[index % given.length]} ${newFamily}`;
    if (
      student.guardian === `${given[(index + 9) % given.length]} ${oldFamily}`
    )
      student.guardian = `${given[(index + 9) % given.length]} ${newFamily}`;
  }

  for (const [index, b] of d.branches.entries()) {
    b.city ||= "Karachi";
    b.phone ||= index === 0 ? "021-34920010" : "021-36610020";
    b.email ||= index === 0 ? "main@tauheed.example" : "west@tauheed.example";
    b.principal ||= index === 0 ? "Dr. Farah Siddiqui" : "Nadia Hassan";
    b.capacity ||= index === 0 ? 240 : 280;
    b.openedOn ||= index === 0 ? "2012-08-01" : "2017-04-03";
    b.description ||=
      "A purpose-built school campus with science and computer labs, a reading room, play areas and dedicated student support.";
  }
  const branchIds = ["b1", "b2"].filter((id) =>
    d.branches.some((b) => b.id === id),
  );
  for (const [bi, bid] of branchIds.entries())
    for (const [si, subject] of subjects.entries()) {
      if (
        d.teachers.some(
          (t) =>
            t.branchId === bid &&
            t.subject === subject &&
            t.status === "Active",
        )
      )
        continue;
      d.teachers.push({
        id: `demo-teacher-${bid}-${si}`,
        name: [
          [
            "Rabia Hassan",
            "Nabeel Ahmed",
            "Sadia Qureshi",
            "Faisal Iqbal",
            "Hina Ansari",
            "Kamran Shah",
          ],
          [
            "Shoaib Malik",
            "Nimra Siddiqui",
            "Fatima Rehman",
            "Adil Hussain",
            "Asma Farooqi",
            "Salman Akhtar",
          ],
        ][bi][si],
        branchId: bid,
        subject,
        phone: `030${bi + 1} ${4500000 + si * 10117}`,
        email: `${bid}.${subject.toLowerCase().replaceAll(" ", "")}@tauheed.example`,
        status: "Active",
        note: "Demo teaching staff",
      });
    }
  for (let i = 1; i <= 10; i++) {
    let c = d.classes.find((c) => c.id === `c${i}`);
    if (!c) {
      const bid = branchIds[i <= 5 ? 0 : 1] || d.branches[0]?.id;
      if (!bid) continue;
      c = {
        id: `c${i}`,
        name: `Class ${i}`,
        branchId: bid,
        teacherId:
          d.teachers.filter((t) => t.branchId === bid && t.status === "Active")[
            (i - 1) % 6
          ]?.id || "",
      };
      d.classes.push(c);
    }
    if (/^Year\s|^Class\s\d/.test(c.name)) c.name = `Class ${i}`;
    const roster = d.students.filter((s) => s.classId === c!.id);
    for (let j = roster.length; j < classSizes[i - 1]; j++) {
      let roll = 1;
      while (
        d.students.some((s) => s.classId === c!.id && Number(s.roll) === roll)
      )
        roll++;
      const index = (i - 1) * 41 + j,
        surname = family[(index * 7 + Math.floor(index / 40)) % family.length];
      d.students.push({
        id: `demo-student-${i}-${j + 1}`,
        name: `${given[index % given.length]} ${surname}`,
        classId: c.id,
        roll: String(roll).padStart(3, "0"),
        guardian: `${given[(index + 9) % given.length]} ${surname}`,
        phone: `03${(index % 4) + 1}${String(10000000 + index * 1763).slice(-8)}`,
        status: "Active",
        note: "Demo admission",
      });
    }
    for (const [si, name] of subjects.entries()) {
      const teacher = d.teachers.find(
        (t) =>
          t.branchId === c!.branchId &&
          t.subject === name &&
          t.status === "Active",
      );
      if (!teacher) continue;
      const existing = d.subjects.find(
        (s) =>
          s.classId === c!.id && s.name.toLowerCase() === name.toLowerCase(),
      );
      if (!existing)
        d.subjects.push({
          id: `demo-subject-${i}-${si}`,
          classId: c.id,
          name,
          teacherId: teacher.id,
          books:
            si === 1
              ? `${i < 4 ? "The Tale of Peter Rabbit" : i < 7 ? "Charlotte's Web" : "The Secret Garden"}\nClass ${i} English workbook`
              : `Class ${i} ${name} textbook\nPractice workbook and class notes`,
        });
    }
    const seedLessons = d.academic.lessons.filter(
      (l) =>
        l.classId === c!.id &&
        (l.id.startsWith("lesson-") || l.id.startsWith("demo-lesson-")),
    );
    d.academic.lessons = d.academic.lessons.filter(
      (l) => !seedLessons.includes(l),
    );
    for (let weekday = 1; weekday <= 5; weekday++)
      for (let slot = 0; slot < 5; slot++) {
        const subject = d.subjects.find(
          (s) =>
            s.classId === c!.id &&
            s.name ===
              subjects[
                (slot +
                  weekday -
                  1 +
                  d.classes
                    .filter((other) => other.branchId === c!.branchId)
                    .findIndex((other) => other.id === c!.id)) %
                  6
              ],
        );
        if (!subject) continue;
        const hour = 8 + Math.floor((slot * 45) / 60),
          minute = (slot * 45) % 60,
          end = hour * 60 + minute + 40;
        d.academic.lessons.push({
          id: `demo-lesson-${i}-${weekday}-${slot}`,
          classId: c.id,
          teacherId: subject.teacherId,
          subject: subject.name,
          weekday,
          start: `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`,
          end: `${String(Math.floor(end / 60)).padStart(2, "0")}:${String(end % 60).padStart(2, "0")}`,
          room:
            subject.name === "Computer Studies"
              ? "Computer lab"
              : subject.name === "Science"
                ? "Science lab"
                : `Room ${100 + i}`,
        });
      }
    if (!d.academic.homework.some((h) => h.classId === c!.id))
      d.academic.homework.push({
        id: `demo-homework-${i}`,
        classId: c.id,
        teacherId: c.teacherId,
        title: "Weekly practice",
        subject: "Mathematics",
        instructions:
          "Complete the chapter review questions and show each step of your working.",
        due: M.today(),
        maxMarks: 10,
      });
    for (const [monthIndex, month] of historyMonths.entries()) {
      const homeworkId = `demo-history-homework-${c.id}-${month.key}`;
      if (!d.academic.homework.some((h) => h.id === homeworkId))
        d.academic.homework.push({
          id: homeworkId,
          classId: c.id,
          teacherId: c.teacherId,
          title: `${month.label} class practice`,
          subject: subjects[(monthIndex + i - 1) % subjects.length],
          instructions:
            "Complete the monthly review questions and bring your working to class for feedback.",
          due: monthEndSchoolDay(month),
          maxMarks: 10,
        });
    }
  }
  for (const book of libraryCatalog)
    if (
      !d.books.some((b) => b.title.toLowerCase() === book.title.toLowerCase())
    )
      d.books.push(book);
  const students = d.students.filter((s) => /^c([1-9]|10)$/.test(s.classId));
  for (const [index, s] of students.entries()) {
    for (const [monthIndex, month] of timeline.entries()) {
      if (d.fees.some((f) => f.studentId === s.id && f.month === month.key))
        continue;
      const amount = 5500 + Number(s.classId.slice(1)) * 500,
        pattern = (index + monthIndex * 7) % 20,
        currentPaid = (index + monthIndex) % 10,
        payments: M.Fee["payments"] = [],
        paymentDate = (day: number) =>
          monthDate(month, month.isCurrent ? Math.min(day, month.cutoff) : day),
        receipt = (part: number) =>
          `Demo ${month.label} receipt ${String(index + 1).padStart(4, "0")}-${part}`;
      if (month.isCurrent) {
        if (currentPaid < 5)
          payments.push({
            id: `demo-payment-${s.id}-${month.key}-1`,
            amount,
            date: paymentDate(5),
            reference: receipt(1),
          });
        else if (currentPaid < 8)
          payments.push({
            id: `demo-payment-${s.id}-${month.key}-1`,
            amount: Math.round(amount * 0.6),
            date: paymentDate(5),
            reference: receipt(1),
          });
      } else if (pattern >= 2 && pattern < 5) {
        payments.push({
          id: `demo-payment-${s.id}-${month.key}-1`,
          amount: Math.round(amount * 0.7),
          date: paymentDate(8),
          reference: receipt(1),
        });
      } else if (pattern >= 5 && pattern < 9) {
        payments.push(
          {
            id: `demo-payment-${s.id}-${month.key}-1`,
            amount: Math.round(amount * 0.6),
            date: paymentDate(5),
            reference: receipt(1),
          },
          {
            id: `demo-payment-${s.id}-${month.key}-2`,
            amount: amount - Math.round(amount * 0.6),
            date: paymentDate(20),
            reference: receipt(2),
          },
        );
      } else if (!month.isCurrent && pattern >= 9) {
        payments.push({
          id: `demo-payment-${s.id}-${month.key}-1`,
          amount,
          date: paymentDate(12),
          reference: receipt(1),
        });
      }
      d.fees.push({
        id: `demo-fee-${s.id}-${month.key}`,
        studentId: s.id,
        month: month.key,
        amount,
        payments,
      });
    }
  }
  const attendanceStart = new Date(`${timeline[0].key}-01T12:00:00Z`),
    attendanceEnd = new Date(`${M.today()}T12:00:00Z`);
  for (
    const day = new Date(attendanceStart);
    day <= attendanceEnd;
    day.setUTCDate(day.getUTCDate() + 1)
  ) {
    // Two registers per school week keep the six-month local demo below browser storage limits.
    if (![2, 4].includes(day.getUTCDay())) continue;
    const date = day.toISOString().slice(0, 10),
      ordinal = Math.floor((day.getTime() - attendanceStart.getTime()) / 86400000);
    for (const c of d.classes.filter((c) => /^c([1-9]|10)$/.test(c.id))) {
      let register = d.registers.find(
        (r) => r.classId === c.id && r.date === date,
      );
      if (!register) {
        register = {
          id: `demo-register-${c.id}-${date}`,
          classId: c.id,
          date,
          marks: {},
        };
        d.registers.push(register);
      }
      d.students
        .filter((s) => s.classId === c.id && s.status === "Active")
        .forEach((s, idx) => {
          if (!register!.marks[s.id]) {
            const value =
              (idx * 17 + ordinal * 7 + Number(c.id.slice(1)) * 11) % 100;
            register!.marks[s.id] =
              value < 4
                ? "Absent"
                : value < 7
                  ? "Late"
                  : value === 7
                    ? "Excused"
                    : "Present";
          }
        });
    }
  }
  for (const exam of d.academic.exams.filter((e) => e.published))
    for (const [i, s] of d.students
      .filter((s) => s.classId === exam.classId && s.status === "Active")
      .entries())
      if (
        !d.academic.marks.some(
          (m) => m.examId === exam.id && m.studentId === s.id,
        )
      )
        d.academic.marks.push({
          examId: exam.id,
          studentId: s.id,
          score: Math.round(exam.maxMarks * (0.59 + ((i * 7) % 38) / 100)),
          feedback: "Demo assessment result.",
        });
  for (const homework of d.academic.homework.filter((h) =>
    h.id.startsWith("demo-history-homework-"),
  )) {
    const roster = d.students.filter(
      (student) =>
        student.classId === homework.classId && student.status === "Active",
    );
    for (const [index, student] of roster.entries()) {
      if (
        index % 10 === 0 ||
        d.academic.submissions.some(
          (submission) =>
            submission.homeworkId === homework.id &&
            submission.studentId === student.id,
        )
      )
        continue;
      const graded = index % 5 !== 0;
      d.academic.submissions.push({
        id: `demo-submission-${homework.id}-${student.id}`,
        homeworkId: homework.id,
        studentId: student.id,
        text: "Completed the assigned review and attached my working.",
        submittedOn: homework.due,
        ...(graded
          ? {
              score: 6 + ((index * 3 + homework.id.length) % 5),
              feedback: "Good effort. Review the class notes for the next lesson.",
              gradedOn: homework.due,
            }
          : { feedback: "Submitted; awaiting teacher review." }),
      });
    }
  }
  for (const [monthIndex, month] of historyMonths.entries())
    for (const [branchIndex, branchId] of branchIds.entries()) {
      const expenses = [
        ["Staff salaries", "Salaries", 1250000 + branchIndex * 85000],
        ["Utilities and internet", "Utilities", 138000 + branchIndex * 12000],
        ["Classroom supplies", "Supplies", 46500 + branchIndex * 5500],
      ] as const;
      for (const [expenseIndex, [name, category, amount]] of expenses.entries()) {
        const id = `demo-history-expense-${branchId}-${month.key}-${expenseIndex}`;
        if (d.expenses.some((expense) => expense.id === id)) continue;
        d.expenses.push({
          id,
          branchId,
          name,
          category,
          amount: amount + monthIndex * (expenseIndex === 0 ? 12500 : 1800),
          date: monthDate(month, [5, 12, 21][expenseIndex]),
          note: `Demo ${month.label} campus operating expense.`,
        });
      }
    }
  const fathers = [
    "Imran",
    "Faisal",
    "Khalid",
    "Nadeem",
    "Asif",
    "Tariq",
    "Waseem",
    "Shahid",
    "Amir",
    "Sohail",
  ];
  for (const [i, student] of d.students.entries())
    if (!student.fatherName && /^(s[1-6]|demo-student-)/.test(student.id))
      student.fatherName = `${fathers[i % fathers.length]} ${student.name.split(" ").slice(-1)[0]}`;
  const examClass = d.classes.find((c) => c.id === "c1");
  if (examClass)
    for (const subject of d.subjects.filter(
      (s) => s.classId === examClass.id,
    )) {
      const examId = `demo-progress-exam-${subject.id}`;
      if (!d.academic.exams.some((e) => e.id === examId)) {
        const total = subject.name === "English" ? 100 : 50;
        d.academic.exams.push({
          id: examId,
          teacherId: subject.teacherId,
          createdBy: examClass.teacherId,
          subjectId: subject.id,
          sessionId: "demo-progress-exams",
          classId: examClass.id,
          title: "Progress assessment",
          subject: subject.name,
          date: M.today(),
          location: "Main examination hall",
          maxMarks: total,
          passingMarks: total * 0.4,
          published: false,
        });
      }
    }
  for (const classroom of d.classes.filter((c) => /^c([1-9]|10)$/.test(c.id))) {
    const date = new Date(`${M.today()}T12:00:00Z`);
    date.setUTCDate(date.getUTCDate() - 10);
    const roster = d.students.filter(
      (s) => s.classId === classroom.id && s.status === "Active",
    );
    for (const [si, subject] of d.subjects
      .filter((s) => s.classId === classroom.id)
      .entries()) {
      const examId = `demo-term-result-${subject.id}`;
      let exam = d.academic.exams.find((e) => e.id === examId);
      if (!exam) {
        exam = {
          id: examId,
          sessionId: `demo-term-${classroom.id}`,
          title: "First term examination",
          classId: classroom.id,
          teacherId: subject.teacherId,
          createdBy: classroom.teacherId,
          subjectId: subject.id,
          subject: subject.name,
          date: date.toISOString().slice(0, 10),
          location: "Main examination hall",
          maxMarks: 100,
          passingMarks: 40,
          published: true,
        };
        d.academic.exams.push(exam);
      }
      for (const [index, student] of roster.entries())
        if (
          !d.academic.marks.some(
            (mark) => mark.examId === examId && mark.studentId === student.id,
          )
        )
          d.academic.marks.push({
            examId,
            studentId: student.id,
            score:
              index % 9 === 5 && si === 3
                ? 28
                : 65 + ((index * 7 + si * 11) % 32),
            feedback: "Published demo term result.",
          });
    }
  }
  for (const classroom of d.classes.filter((c) => /^c([1-9]|10)$/.test(c.id))) {
    const roster = d.students.filter(
      (student) => student.classId === classroom.id && student.status === "Active",
    );
    for (const [monthIndex, month] of historyMonths.entries()) {
      const sessionId = `demo-monthly-${classroom.id}-${month.key}`,
        examDate = monthSchoolDay(month, 18);
      for (const [subjectIndex, subject] of d.subjects
        .filter((s) => s.classId === classroom.id)
        .entries()) {
        const examId = `${sessionId}-${subject.id}`;
        let exam = d.academic.exams.find((item) => item.id === examId);
        if (!exam) {
          exam = {
            id: examId,
            sessionId,
            title: `${month.label} monthly assessment`,
            classId: classroom.id,
            teacherId: subject.teacherId,
            createdBy: classroom.teacherId,
            subjectId: subject.id,
            subject: subject.name,
            date: examDate,
            location: "Classroom examination",
            maxMarks: 100,
            passingMarks: 40,
            published: true,
          };
          d.academic.exams.push(exam);
        }
        for (const [index, student] of roster.entries())
          if (
            !d.academic.marks.some(
              (mark) => mark.examId === examId && mark.studentId === student.id,
            )
          )
            d.academic.marks.push({
              examId,
              studentId: student.id,
              score:
                index % 13 === 8 && subjectIndex === 2
                  ? 34
                  : 52 + ((index * 9 + subjectIndex * 7 + monthIndex * 5) % 48),
              feedback: `Published ${month.label} demo assessment.`,
            });
      }
    }
  }
  (d as ManagementDataWithEdition).demoEdition = 7;
  return d;
}
