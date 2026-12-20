import { type ManagementData, saveRegister, today, month, issueFees, recordFeePayment, addExpense, addRequest, addNotice, addEvent } from "../../lib/management.ts";
export * from "../../lib/management.ts";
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
