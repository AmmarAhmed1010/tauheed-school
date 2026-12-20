// Identities for the isolated, shared role-demo workspace.
export const namedDemo = {
  teacherId: "named-demo-teacher",
  classId: "named-demo-class",
  subjectId: "named-demo-mathematics",
  children: [
    { id: "named-demo-ibrahim", name: "Ibrahim Ahmed", roll: "1" },
    { id: "named-demo-yusuf", name: "Yusuf Ahmed", roll: "2" },
    { id: "named-demo-zain", name: "Zain Ahmed", roll: "3" },
  ],
  accounts: [
    { role: "Management", name: "Ayesha Siddiqui", email: "ayesha.siddiqui@tauheed-school.example", personId: null },
    { role: "Teacher", name: "Hamza Qureshi", email: "hamza.qureshi@tauheed-school.example", personId: "named-demo-teacher" },
    { role: "Parent", name: "Faisal Ahmed", email: "faisal.ahmed@tauheed-school.example", personId: null },
  ],
} as const;
