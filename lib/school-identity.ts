import type { SchoolData } from "./academic";

// Only verified Auth emails may claim an unambiguous existing school record.
export function findSchoolIdentity(data: SchoolData, email: string) {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return null;
  const matches = [
    ...data.teachers.filter(t => t.status !== "Inactive" && t.email?.trim().toLowerCase() === normalized)
      .map(t => ({ role: "Teacher" as const, person_id: t.id })),
    ...data.students.filter(s => s.status === "Active" && s.email?.trim().toLowerCase() === normalized)
      .map(s => ({ role: "Student" as const, person_id: s.id })),
  ];
  return matches.length === 1 ? matches[0] : null;
}
