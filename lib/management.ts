export type Mark = "Present" | "Late" | "Absent" | "Excused";
export type Branch = {
  id: string;
  name: string;
  address: string;
  active: boolean;
  city?: string;
  phone?: string;
  email?: string;
  principal?: string;
  capacity?: number;
  openedOn?: string;
  description?: string;
};
export type Teacher = {
  id: string;
  name: string;
  branchId: string;
  subject: string;
  phone: string;
  email: string;
  status: "Active" | "On leave" | "Inactive";
  note: string;
};
export type ClassRoom = {
  id: string;
  name: string;
  branchId: string;
  teacherId: string;
};
export type Student = {
  fatherName?: string;
  email?: string;
  id: string;
  name: string;
  classId: string;
  roll: string;
  guardian: string;
  phone: string;
  status: "Active" | "Inactive";
  note: string;
};
export type Subject = {
  id: string;
  name: string;
  classId: string;
  teacherId: string;
  books: string;
};
export type Register = {
  id: string;
  classId: string;
  date: string;
  marks: Record<string, Mark>;
};
export type Fee = {
  id: string;
  studentId: string;
  month: string;
  amount: number;
  payments: { id: string; amount: number; date: string; reference: string }[];
};
export type Expense = {
  id: string;
  branchId: string;
  name: string;
  category: string;
  amount: number;
  date: string;
  note: string;
};
export type Book = {
  category?: string;
  shelf?: string;
  id: string;
  title: string;
  author: string;
  isbn: string;
  copies: number;
};
export type Loan = {
  id: string;
  bookId: string;
  studentId: string;
  issued: string;
  due: string;
  returned?: string;
};
export type Request = {
  id: string;
  name: string;
  branchId: string;
  person: string;
  from: string;
  to: string;
  reason: string;
  status: "Pending" | "Approved" | "Declined";
  decisionNote: string;
  decidedOn?: string;
  requesterRole?: "Teacher" | "Student" | "Parent";
  requesterId?: string;
  classId?: string;
};
export type Notice = {
  id: string;
  title: string;
  content: string;
  audience: string;
  date: string;
  status: "Draft" | "Published";
};
export type Event = {
  id: string;
  title: string;
  date: string;
  time: string;
  location: string;
  note: string;
};
export type ManagementData = {
  version: 1;
  demoEdition?: number;
  branches: Branch[];
  teachers: Teacher[];
  classes: ClassRoom[];
  students: Student[];
  subjects: Subject[];
  registers: Register[];
  fees: Fee[];
  expenses: Expense[];
  books: Book[];
  loans: Loan[];
  requests: Request[];
  notices: Notice[];
  events: Event[];
  legacySnapshot?: unknown;
  academic?: import("./academic").AcademicData;
};
export const id = () => crypto.randomUUID();
export const today = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Karachi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
export const month = () => today().slice(0, 7);
export const currency = (n: number) =>
  `PKR ${new Intl.NumberFormat("en-PK", { maximumFractionDigits: 2 }).format(n)}`;
export const round = (n: number) =>
  Math.round((n + Number.EPSILON) * 100) / 100;
export const paid = (f: Fee) =>
  round(f.payments.reduce((n, p) => n + p.amount, 0));
export const balance = (f: Fee) => round(f.amount - paid(f));
export function dateLabel(s: string) {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${s}T12:00:00Z`));
}
function need(s: string, label: string) {
  if (!s.trim()) throw Error(`Enter ${label}.`);
}
function date(s: string) {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(s) ||
    !Number.isFinite(Date.parse(s)) ||
    new Date(`${s}T12:00:00Z`).toISOString().slice(0, 10) !== s
  )
    throw Error("Choose a valid date.");
}
function amount(n: number) {
  if (
    !Number.isFinite(n) ||
    n <= 0 ||
    n > 100000000 ||
    Math.abs(round(n) - n) > 0.000001
  )
    throw Error(
      "Enter an amount above zero, with at most two decimal places (maximum PKR 100 million).",
    );
}
function campus(d: ManagementData, branchId: string) {
  if (!d.branches.some((b) => b.id === branchId && b.active))
    throw Error("Choose an active campus.");
}
function classroom(d: ManagementData, classId: string) {
  const c = d.classes.find((c) => c.id === classId);
  if (!c) throw Error("Choose a class.");
  campus(d, c.branchId);
  return c;
}
export function addTeacher(data: ManagementData, input: Omit<Teacher, "id">) {
  const d = structuredClone(data);
  need(input.name, "the teacher name");
  need(input.subject, "a subject");
  if (!["Active", "On leave", "Inactive"].includes(input.status))
    throw Error("Choose a valid teacher status.");
  campus(d, input.branchId);
  if (input.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email))
    throw Error("Enter a valid email address.");
  if (
    input.email &&
    [...d.teachers, ...d.students].some((t) => t.email?.trim().toLowerCase() === input.email.trim().toLowerCase())
  )
    throw Error("This email already belongs to a teacher.");
  d.teachers.unshift({ ...input, id: id(), name: input.name.trim() });
  return d;
}
export function addClass(data: ManagementData, input: Omit<ClassRoom, "id">) {
  const d = structuredClone(data);
  need(input.name, "a class name");
  campus(d, input.branchId);
  if (
    d.classes.some(
      (c) =>
        c.branchId === input.branchId &&
        c.name.toLowerCase() === input.name.trim().toLowerCase(),
    )
  )
    throw Error("This class already exists in that campus.");
  if (
    input.teacherId &&
    !d.teachers.some(
      (t) =>
        t.id === input.teacherId &&
        t.branchId === input.branchId &&
        t.status !== "Inactive",
    )
  )
    throw Error("Choose a teacher from the same campus.");
  d.classes.push({ ...input, id: id(), name: input.name.trim() });
  return d;
}
export function addStudent(data: ManagementData, input: Omit<Student, "id">) {
  const d = structuredClone(data);
  need(input.name, "the student name");
  need(input.roll, "a roll number");
  need(input.guardian, "the guardian name");
  need(input.phone, "a guardian phone number");
  if (input.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email))
    throw Error("Enter a valid email address.");
  if (input.email && [...d.students, ...d.teachers].some(p => p.email?.trim().toLowerCase() === input.email!.trim().toLowerCase()))
    throw Error("This email already belongs to a school record.");
  classroom(d, input.classId);
  if (
    d.students.some(
      (s) =>
        s.classId === input.classId &&
        s.roll.toLowerCase() === input.roll.trim().toLowerCase(),
    )
  )
    throw Error("That roll number already exists in this class.");
  d.students.unshift({
    ...input,
    id: id(),
    name: input.name.trim(),
    roll: input.roll.trim(),
  });
  return d;
}
export function setSchoolEmail(data: ManagementData, kind: "teachers" | "students", personId: string, email: string) {
  const d = structuredClone(data);
  const normalized = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) throw Error("Enter a valid email address.");
  const person = d[kind].find(p => p.id === personId);
  if (!person) throw Error("School record not found.");
  if ([...d.teachers, ...d.students].some(p => p !== person && p.email?.trim().toLowerCase() === normalized))
    throw Error("This email already belongs to a school record.");
  person.email = normalized;
  return d;
}
export function addBranch(data: ManagementData, input: Omit<Branch, "id">) {
  const d = structuredClone(data);
  need(input.name, "a campus name");
  need(input.address, "an address");
  if (
    input.capacity !== undefined &&
    (!Number.isInteger(input.capacity) || input.capacity < 1)
  )
    throw Error("Capacity must be a positive whole number.");
  if (
    d.branches.some(
      (b) => b.name.toLowerCase() === input.name.trim().toLowerCase(),
    )
  )
    throw Error("This campus name already exists.");
  d.branches.push({ ...input, id: id(), name: input.name.trim() });
  return d;
}
export function saveBranch(
  data: ManagementData,
  input: Omit<Branch, "id">,
  branchId?: string,
) {
  if (!branchId) return addBranch(data, input);
  const d = structuredClone(data),
    branch = d.branches.find((b) => b.id === branchId);
  if (!branch) throw Error("Branch not found.");
  need(input.name, "a branch name");
  need(input.address, "an address");
  if (
    d.branches.some(
      (b) =>
        b.id !== branchId &&
        b.name.trim().toLowerCase() === input.name.trim().toLowerCase(),
    )
  )
    throw Error("This branch name already exists.");
  if (
    input.capacity !== undefined &&
    (!Number.isInteger(input.capacity) || input.capacity < 1)
  )
    throw Error("Capacity must be a positive whole number.");
  Object.assign(branch, input, { name: input.name.trim() });
  return d;
}
export function saveSubject(
  data: ManagementData,
  input: Omit<Subject, "id">,
  subjectId?: string,
) {
  if (!subjectId) return addSubject(data, input);
  if (!data.subjects.some((s) => s.id === subjectId))
    throw Error("Subject not found.");
  const d = structuredClone(data);
  d.subjects = d.subjects.filter((s) => s.id !== subjectId);
  const next = addSubject(d, input);
  next.subjects[next.subjects.length - 1].id = subjectId;
  const previous = data.subjects.find((s) => s.id === subjectId)!;
  if (next.academic)
    for (const lesson of next.academic.lessons) {
      if (
        lesson.classId === previous.classId &&
        lesson.subject === previous.name &&
        input.classId === previous.classId
      ) {
        lesson.teacherId = input.teacherId;
        lesson.subject = input.name;
      }
    }
  return next;
}
export function addSubject(data: ManagementData, input: Omit<Subject, "id">) {
  const d = structuredClone(data);
  need(input.name, "a subject");
  const c = classroom(d, input.classId);
  if (
    !d.teachers.some(
      (t) =>
        t.id === input.teacherId &&
        t.branchId === c.branchId &&
        t.status !== "Inactive",
    )
  )
    throw Error("Choose a teacher from the class campus.");
  if (
    d.subjects.some(
      (s) =>
        s.classId === input.classId &&
        s.name.toLowerCase() === input.name.toLowerCase(),
    )
  )
    throw Error("This subject is already assigned to the class.");
  d.subjects.push({ ...input, id: id() });
  return d;
}
export function saveRegister(
  data: ManagementData,
  classId: string,
  day: string,
  marks: Record<string, Mark>,
) {
  const d = structuredClone(data);
  classroom(d, classId);
  date(day);
  if (day > today())
    throw Error("Attendance cannot be saved for a future date.");
  const students = d.students.filter(
    (s) => s.classId === classId && s.status === "Active",
  );
  if (!students.length) throw Error("This class has no active students.");
  if (Object.keys(marks).some((k) => !students.some((s) => s.id === k)))
    throw Error("The register includes a student outside this class.");
  if (
    students.some(
      (s) => !["Present", "Late", "Absent", "Excused"].includes(marks[s.id]),
    )
  )
    throw Error("Mark every student before saving the register.");
  const row = { id: id(), classId, date: day, marks: { ...marks } };
  const i = d.registers.findIndex(
    (r) => r.classId === classId && r.date === day,
  );
  if (i < 0) d.registers.push(row);
  else d.registers[i] = { ...row, id: d.registers[i].id };
  return d;
}
export function issueFees(
  data: ManagementData,
  classId: string,
  period: string,
  value: number,
) {
  const d = structuredClone(data);
  classroom(d, classId);
  amount(value);
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period))
    throw Error("Choose a valid fee month.");
  const students = d.students.filter(
    (s) => s.classId === classId && s.status === "Active",
  );
  if (!students.length) throw Error("This class has no active students.");
  const missing = students.filter(
    (s) => !d.fees.some((f) => f.studentId === s.id && f.month === period),
  );
  if (!missing.length)
    throw Error(
      "Vouchers already exist for every student in this class and month.",
    );
  missing.forEach((s) =>
    d.fees.push({
      id: id(),
      studentId: s.id,
      month: period,
      amount: value,
      payments: [],
    }),
  );
  return d;
}
export function recordFeePayment(
  data: ManagementData,
  feeId: string,
  value: number,
  day: string,
  reference: string,
) {
  const d = structuredClone(data),
    f = d.fees.find((f) => f.id === feeId);
  if (!f) throw Error("Fee voucher not found.");
  amount(value);
  need(reference, "a payment method or receipt reference");
  date(day);
  if (day > today()) throw Error("Payment date cannot be in the future.");
  if (value > balance(f))
    throw Error("Payment exceeds the outstanding balance.");
  f.payments.push({
    id: id(),
    amount: value,
    date: day,
    reference: reference.trim(),
  });
  return d;
}
export function addExpense(data: ManagementData, input: Omit<Expense, "id">) {
  const d = structuredClone(data);
  need(input.name, "an expense title");
  need(input.category, "a category");
  campus(d, input.branchId);
  amount(input.amount);
  date(input.date);
  if (input.date > today())
    throw Error("An expense cannot be recorded in the future.");
  d.expenses.unshift({ ...input, id: id() });
  return d;
}
export function addBook(data: ManagementData, input: Omit<Book, "id">) {
  const d = structuredClone(data);
  need(input.title, "a book title");
  need(input.author, "an author");
  if (
    !Number.isInteger(input.copies) ||
    input.copies < 1 ||
    input.copies > 10000
  )
    throw Error("Enter 1 to 10,000 copies.");
  if (input.isbn && d.books.some((b) => b.isbn === input.isbn))
    throw Error("This ISBN is already in the library.");
  d.books.push({ ...input, id: id() });
  return d;
}
export const availableCopies = (d: ManagementData, bookId: string) => {
  const b = d.books.find((b) => b.id === bookId);
  return b
    ? b.copies -
        d.loans.filter((l) => l.bookId === bookId && !l.returned).length
    : 0;
};
export function issueBook(
  data: ManagementData,
  bookId: string,
  studentId: string,
  due: string,
) {
  const d = structuredClone(data);
  if (!d.books.some((b) => b.id === bookId)) throw Error("Choose a book.");
  if (!d.students.some((s) => s.id === studentId && s.status === "Active"))
    throw Error("Choose an active student.");
  date(due);
  if (due < today()) throw Error("Return date must be today or later.");
  if (availableCopies(d, bookId) < 1) throw Error("No copies are available.");
  if (
    d.loans.some(
      (l) => l.bookId === bookId && l.studentId === studentId && !l.returned,
    )
  )
    throw Error("This student already has an active loan of this book.");
  d.loans.push({ id: id(), bookId, studentId, due, issued: today() });
  return d;
}
export function returnBook(data: ManagementData, loanId: string) {
  const d = structuredClone(data),
    l = d.loans.find((l) => l.id === loanId);
  if (!l || l.returned)
    throw Error("This loan is already returned or unavailable.");
  l.returned = today();
  return d;
}
export function addRequest(
  data: ManagementData,
  input: Omit<Request, "id" | "status" | "decisionNote">,
) {
  const d = structuredClone(data);
  need(input.name, "a request title");
  need(input.person, "the applicant name");
  need(input.reason, "a reason");
  campus(d, input.branchId);
  date(input.from);
  date(input.to);
  if (input.to < input.from)
    throw Error("End date must be on or after the start date.");
  d.requests.push({ ...input, id: id(), status: "Pending", decisionNote: "" });
  return d;
}
export function decideRequest(
  data: ManagementData,
  requestId: string,
  status: "Approved" | "Declined",
  note: string,
) {
  const d = structuredClone(data),
    r = d.requests.find((r) => r.id === requestId);
  if (!r || r.status !== "Pending")
    throw Error("This request has already been reviewed.");
  if (!["Approved", "Declined"].includes(status))
    throw Error("Choose a valid decision.");
  if (status === "Declined") need(note, "a reason for declining");
  r.status = status;
  r.decisionNote = note.trim();
  r.decidedOn = today();
  return d;
}
export function addNotice(data: ManagementData, input: Omit<Notice, "id">) {
  const d = structuredClone(data);
  need(input.title, "a notice title");
  need(input.content, "the notice content");
  need(input.audience, "an audience");
  date(input.date);
  if (input.status === "Published" && input.date > today())
    throw Error("A future-dated notice must be saved as a draft.");
  d.notices.unshift({ ...input, id: id() });
  return d;
}
export function setNoticeStatus(
  data: ManagementData,
  noticeId: string,
  status: "Draft" | "Published",
) {
  const d = structuredClone(data),
    n = d.notices.find((n) => n.id === noticeId);
  if (!n) throw Error("Notice not found.");
  if (n.date > today() && status === "Published")
    throw Error("This notice is dated in the future.");
  n.status = status;
  return d;
}
export function addEvent(data: ManagementData, input: Omit<Event, "id">) {
  const d = structuredClone(data);
  need(input.title, "an event title");
  need(input.location, "a location");
  date(input.date);
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(input.time))
    throw Error("Choose a valid time.");
  d.events.push({ ...input, id: id() });
  return d;
}
export function setPersonStatus(
  data: ManagementData,
  kind: "students" | "teachers",
  personId: string,
  status: string,
) {
  const d = structuredClone(data);
  if (kind === "students") {
    const s = d.students.find((s) => s.id === personId);
    if (!s || !["Active", "Inactive"].includes(status))
      throw Error("Invalid student status.");
    s.status = status as Student["status"];
  } else {
    const t = d.teachers.find((t) => t.id === personId);
    if (!t || !["Active", "On leave", "Inactive"].includes(status))
      throw Error("Invalid teacher status.");
    t.status = status as Teacher["status"];
  }
  return d;
}
export function scope(d: ManagementData, branchId: string) {
  const classes = d.classes.filter((c) => !branchId || c.branchId === branchId),
    students = d.students.filter(
      (s) =>
        classes.some((c) => c.id === s.classId) || (!branchId && !s.classId),
    );
  return {
    classes,
    students,
    teachers: d.teachers.filter((t) => !branchId || t.branchId === branchId),
    fees: d.fees.filter((f) => students.some((s) => s.id === f.studentId)),
    requests: d.requests.filter((r) => !branchId || r.branchId === branchId),
    expenses: d.expenses.filter((e) => !branchId || e.branchId === branchId),
  };
}
export function summary(d: ManagementData, branchId: string, day = today()) {
  const s = scope(d, branchId),
    active = s.students.filter((s) => s.status === "Active"),
    regs = d.registers.filter(
      (r) => r.date === day && s.classes.some((c) => c.id === r.classId),
    );
  const marks = active.flatMap((s) =>
    regs
      .filter((r) => r.classId === s.classId && r.marks[s.id])
      .map((r) => r.marks[s.id]),
  );
  const present = marks.filter((m) => m === "Present" || m === "Late").length;
  const fees = s.fees.filter((f) => f.month === day.slice(0, 7));
  return {
    students: active.length,
    teachers: s.teachers.filter((t) => t.status === "Active").length,
    classes: s.classes.length,
    marked: marks.length,
    present,
    attendance: marks.length
      ? Math.round((present / marks.length) * 100)
      : null,
    registers: regs.length,
    pending: s.requests.filter((r) => r.status === "Pending").length,
    fees: round(fees.reduce((n, f) => n + f.amount, 0)),
    collected: round(fees.reduce((n, f) => n + paid(f), 0)),
    outstanding: round(s.fees.reduce((n, f) => n + balance(f), 0)),
    expenses: round(
      s.expenses
        .filter((e) => e.date.slice(0, 7) === day.slice(0, 7))
        .reduce((n, e) => n + e.amount, 0),
    ),
  };
}
export function createManagementSeed(legacySnapshot?: unknown): ManagementData {
  const d: ManagementData = {
    version: 1,
    branches: [
      {
        id: "b1",
        name: "Main campus",
        address: "North district, Karachi",
        active: true,
      },
      {
        id: "b2",
        name: "West campus",
        address: "West district, Karachi",
        active: true,
      },
    ],
    teachers: [
      {
        id: "t1",
        name: "Ayesha Khan",
        branchId: "b1",
        subject: "Mathematics",
        phone: "0300 1234567",
        email: "ayesha@example.com",
        status: "Active",
        note: "Class teacher",
      },
      {
        id: "t2",
        name: "Omar Siddiqui",
        branchId: "b1",
        subject: "Science",
        phone: "0300 2345678",
        email: "omar@example.com",
        status: "Active",
        note: "",
      },
      {
        id: "t3",
        name: "Sara Ahmed",
        branchId: "b2",
        subject: "English",
        phone: "0300 3456789",
        email: "sara@example.com",
        status: "On leave",
        note: "",
      },
    ],
    classes: [
      { id: "c1", name: "Year 7 A", branchId: "b1", teacherId: "t1" },
      { id: "c2", name: "Year 8 B", branchId: "b1", teacherId: "t2" },
      { id: "c3", name: "Year 6 A", branchId: "b2", teacherId: "t3" },
    ],
    students: [
      {
        id: "s1",
        name: "Mariam Ali",
        classId: "c1",
        roll: "007",
        guardian: "Nadia Ali",
        phone: "0301 1234567",
        status: "Active",
        note: "",
      },
      {
        id: "s2",
        name: "Hamza Yusuf",
        classId: "c1",
        roll: "008",
        guardian: "Farah Yusuf",
        phone: "0301 2345678",
        status: "Active",
        note: "",
      },
      {
        id: "s3",
        name: "Zainab Noor",
        classId: "c2",
        roll: "003",
        guardian: "Imran Noor",
        phone: "0301 3456789",
        status: "Active",
        note: "",
      },
      {
        id: "s4",
        name: "Ali Hassan",
        classId: "c2",
        roll: "004",
        guardian: "Hassan Raza",
        phone: "0301 4567890",
        status: "Active",
        note: "",
      },
      {
        id: "s5",
        name: "Noor Fatima",
        classId: "c3",
        roll: "001",
        guardian: "Fatima Shah",
        phone: "0301 5678901",
        status: "Active",
        note: "",
      },
      {
        id: "s6",
        name: "Ahmed Raza",
        classId: "c3",
        roll: "002",
        guardian: "Raza Ahmed",
        phone: "0301 6789012",
        status: "Active",
        note: "",
      },
    ],
    subjects: [
      {
        id: "sub1",
        name: "Mathematics",
        classId: "c1",
        teacherId: "t1",
        books: "Mathematics for Year 7",
      },
      {
        id: "sub2",
        name: "Science",
        classId: "c2",
        teacherId: "t2",
        books: "General Science 7",
      },
    ],
    registers: [],
    fees: [],
    expenses: [],
    books: [
      {
        id: "bk1",
        title: "Mathematics for Year 7",
        author: "A. Rahman",
        isbn: "9781234567890",
        copies: 4,
      },
      {
        id: "bk2",
        title: "The Secret Garden",
        author: "Frances Hodgson Burnett",
        isbn: "9781234567891",
        copies: 3,
      },
      {
        id: "bk3",
        title: "General Science 7",
        author: "S. Mahmood",
        isbn: "9781234567892",
        copies: 3,
      },
    ],
    loans: [],
    requests: [],
    notices: [],
    events: [],
    ...(legacySnapshot ? { legacySnapshot } : {}),
  };
  let out = saveRegister(d, "c1", today(), { s1: "Present", s2: "Late" });
  out = saveRegister(out, "c2", today(), { s3: "Absent", s4: "Present" });
  out = issueFees(out, "c1", month(), 8000);
  out = issueFees(out, "c2", month(), 8000);
  out = issueFees(out, "c3", month(), 7000);
  out = recordFeePayment(out, out.fees[0].id, 8000, today(), "R-1001");
  out = recordFeePayment(out, out.fees[1].id, 4000, today(), "R-1002");
  out = addExpense(out, {
    branchId: "b1",
    name: "Science laboratory supplies",
    category: "Academic supplies",
    amount: 18500,
    date: today(),
    note: "Lab materials and safety supplies",
  });
  out = addExpense(out, {
    branchId: "b2",
    name: "Building maintenance",
    category: "Facilities",
    amount: 32000,
    date: today(),
    note: "Classroom repairs",
  });
  out = addRequest(out, {
    branchId: "b1",
    name: "Student leave",
    person: "Mariam Ali",
    from: today(),
    to: today(),
    reason: "Family appointment",
  });
  out = addRequest(out, {
    branchId: "b2",
    name: "Teacher leave",
    person: "Sara Ahmed",
    from: today(),
    to: today(),
    reason: "Medical appointment",
  });
  out = addNotice(out, {
    title: "Parent-teacher meetings",
    content:
      "Meet your child's class teacher in the main hall. Please bring the progress report and arrive at your allocated time.",
    audience: "All families",
    date: today(),
    status: "Published",
  });
  out = addEvent(out, {
    title: "Parent-teacher meetings",
    date: today(),
    time: "09:00",
    location: "Main hall",
    note: "Meetings finish at 13:00.",
  });
  return out;
}
