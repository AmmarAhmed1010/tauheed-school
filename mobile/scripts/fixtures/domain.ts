// Test fixtures only. Never bundled into the application.
import { Account, localDay, Role, SchoolData } from "../../src/types/school";

export function fixtureAccount(role: Role): Account {
  return { role, person_id: role === "Teacher" ? "t1" : null,
    ...(role === "Parent" ? { student_ids: ["s1", "s2"] } : {}) };
}
export function makeFixture(role: Role): SchoolData {
  const day = localDay();
  const d: SchoolData = {
    version: 1,
    branches: [{ id: "b1", name: "Tauheed School", address: "", active: true }],
    teachers: [
      { id: "t1", name: "Ayesha Khan", subject: "Mathematics", branchId: "b1", email: "", phone: "", status: "Active", note: "" },
      { id: "t2", name: "Hamza Ali", subject: "Science", branchId: "b1", email: "", phone: "", status: "Active", note: "" }
    ],
    classes: [{ id: "c1", name: "Grade 6A", branchId: "b1", teacherId: "t1" },
      { id: "c2", name: "Grade 7B", branchId: "b1", teacherId: "t2" }],
    students: ["Sara Ahmed", "Omar Khan", "Maryam Shah", "Zain Ali"].map((name, i) => ({
      id: `s${i + 1}`, name, classId: i < 3 ? "c1" : "c2", roll: String(i + 1),
      status: "Active", guardian: "", phone: "", note: ""
    })),
    subjects: [{ id: "sub1", name: "Mathematics", classId: "c1", teacherId: "t1", books: "" },
      { id: "sub2", name: "Science", classId: "c2", teacherId: "t2", books: "" }], registers: [{ id: "r1", classId: "c1", date: day,
      marks: { s1: "Present", s2: "Present", s3: "Late" } }],
    fees: [1, 2, 3, 4].map(i => ({ id: `f${i}`, studentId: `s${i}`, month: day.slice(0, 7),
      amount: 5000, payments: i === 1 ? [{ id: "p1", amount: 5000, date: day, reference: "Receipt 1" }] : [] })),
    expenses: [], books: [], loans: [],
    requests: [{ id: "q1", name: "Student leave", branchId: "b1", person: "Omar Khan",
      from: day, to: day, reason: "Family appointment", status: "Pending", decisionNote: "",
      requesterRole: "Parent", requesterId: "s2" }],
    notices: [{ id: "n1", title: "Welcome to the new term", content: "Please bring your timetable on the first day.",
      audience: "Whole school", date: day, status: "Published" }],
    events: [{ id: "e1", title: "School assembly", date: day, time: "09:00", location: "Main hall", note: "" }],
    academic: { homework: [{ id: "h1", teacherId: "t1", title: "Practice fractions", classId: "c1", subject: "Mathematics",
      due: day, maxMarks: 20, instructions: "Complete questions 1–10." }],
      submissions: [{ id: "hs1", homeworkId: "h1", studentId: "s1", text: "Completed exercises 1–10.",
        submittedOn: day, score: 18, feedback: "Good work." },
        { id: "hs2", homeworkId: "h1", studentId: "s2", text: "Completed the worksheet.", submittedOn: day, feedback: "" }],
      exams: [{ id: "x1", teacherId: "t1", subjectId: "sub1", title: "Mathematics assessment", classId: "c1", subject: "Mathematics",
        date: day, location: "Room 204", published: true, maxMarks: 50 },
        { id: "x2", teacherId: "t1", subjectId: "sub1", title: "Practice test", classId: "c1", subject: "Mathematics",
          date: day, location: "Room 204", published: false, maxMarks: 20 }],
      marks: [{ examId: "x1", studentId: "s1", score: 42, feedback: "Well done." },
        { examId: "x1", studentId: "s2", score: 39, feedback: "Keep practising." }],
      lessons: [{ id: "l1", teacherId: "t1", classId: "c1", subject: "Mathematics", weekday: 1, start: "09:00", end: "09:45", room: "Room 204" }] }
  };
  if (role === "Teacher") {
    d.classes = d.classes.filter(c => c.teacherId === "t1");
    d.students = d.students.filter(s => s.classId === "c1");
    d.teachers = d.teachers.filter(t => t.id === "t1");
    d.subjects = d.subjects.filter(s => s.classId === "c1");
    d.fees = []; d.requests = [];
  }
  if (role === "Parent") {
    d.students = d.students.filter(s => ["s1", "s2"].includes(s.id));
    d.classes = d.classes.filter(c => c.id === "c1");
    d.teachers = []; d.fees = d.fees.filter(f => ["s1", "s2"].includes(f.studentId));
    d.subjects = d.subjects.filter(s => s.classId === "c1");
    d.academic.exams = d.academic.exams.filter(e => e.published && e.classId === "c1");
    d.academic.submissions = d.academic.submissions.filter(s => ["s1", "s2"].includes(s.studentId));
    d.notices = d.notices.filter(n => ["All families", "All students", "Whole school"].includes(n.audience));
    d.requests = d.requests.filter(r => ["s1", "s2"].includes(r.requesterId || ""));
    d.registers = d.registers.filter(r => r.classId === "c1").map(r => ({
      ...r, marks: Object.fromEntries(Object.entries(r.marks).filter(([id]) => ["s1", "s2"].includes(id)))
    }));
  }
  return d;
}
