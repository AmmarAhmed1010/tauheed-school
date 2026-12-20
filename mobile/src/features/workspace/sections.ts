import { Role } from "../../types/school";
import { IconName } from "../../ui/theme";
export type Section = "home" | "campuses" | "calendar" | "teachers" | "students" | "classes" | "attendance" |
  "approvals" | "notices" | "fees" | "homework" | "exams" | "timetable" | "more";
export const sections: { id: Exclude<Section, "home" | "more">; label: string; icon: IconName; roles: Role[] }[] = [
  { id: "campuses", label: "Campuses", icon: "business-outline", roles: ["Management"] },
  { id: "calendar", label: "Calendar", icon: "calendar-outline", roles: ["Management", "Teacher", "Parent"] },
  { id: "teachers", label: "Teachers", icon: "school-outline", roles: ["Management", "IT"] },
  { id: "students", label: "Students", icon: "people-outline", roles: ["Management", "IT", "Teacher", "Parent"] },
  { id: "classes", label: "Classes", icon: "grid-outline", roles: ["Management", "IT", "Teacher", "Parent"] },
  { id: "attendance", label: "Attendance", icon: "checkmark-done-outline", roles: ["Management", "IT", "Teacher", "Parent"] },
  { id: "approvals", label: "Approval center", icon: "shield-checkmark-outline", roles: ["Management", "IT", "Teacher", "Parent"] },
  { id: "notices", label: "Notices", icon: "megaphone-outline", roles: ["Management", "Teacher", "Parent"] },
  { id: "fees", label: "Fees collection", icon: "wallet-outline", roles: ["Management", "Parent"] },
  { id: "homework", label: "Homework", icon: "book-outline", roles: ["Teacher", "Parent"] },
  { id: "exams", label: "Exams", icon: "document-text-outline", roles: ["Teacher", "Parent"] },
  { id: "timetable", label: "Timetable", icon: "time-outline", roles: ["Teacher", "Parent"] }
];
export function available(role: Role) { return sections.filter(s => s.roles.includes(role)); }
