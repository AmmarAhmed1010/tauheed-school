import type { Role } from "../../types/school";
import type { IconName } from "../../ui/theme";

export type Section = "overview" | "fees" | "calendar" | "teachers" | "students" |
  "classes" | "attendance" | "approvals" | "notifications" | "homework" |
  "exams" | "results" | "leave" | "timetable" | "profile" | "reports" | "remarks" | "accounts";
type Tab = { id: Section; label: string; icon: IconName };
const tabs: Record<Section, Tab> = {
  overview: { id: "overview", label: "Overview", icon: "person-outline" },
  fees: { id: "fees", label: "Fees", icon: "wallet-outline" },
  calendar: { id: "calendar", label: "Calendar", icon: "calendar-outline" },
  teachers: { id: "teachers", label: "Teacher", icon: "school-outline" },
  students: { id: "students", label: "Student", icon: "people-outline" },
  classes: { id: "classes", label: "Classes", icon: "grid-outline" },
  attendance: { id: "attendance", label: "Attendance", icon: "checkmark-done-outline" },
  approvals: { id: "approvals", label: "Approval Center", icon: "shield-checkmark-outline" },
  notifications: { id: "notifications", label: "Notification", icon: "megaphone-outline" },
  homework: { id: "homework", label: "Homework", icon: "book-outline" },
  exams: { id: "exams", label: "Exams", icon: "document-text-outline" },
  results: { id: "results", label: "Result Cards", icon: "ribbon-outline" },
  reports: { id: "reports", label: "Student reports", icon: "document-text-outline" },
  leave: { id: "leave", label: "Leave", icon: "calendar-outline" },
  timetable: { id: "timetable", label: "Timetable", icon: "time-outline" },
  profile: { id: "profile", label: "My Profile", icon: "person-circle-outline" },
  remarks: { id: "remarks", label: "Student remarks", icon: "create-outline" },
  accounts: { id: "accounts", label: "Accounts", icon: "key-outline" }
};
const byRole: Record<Role, Section[]> = {
  Management: ["fees", "calendar", "teachers", "students", "classes", "attendance", "reports", "approvals", "notifications", "accounts"],
  // IT also enters teachers' remarks, class by class on a tablet.
  IT: ["teachers", "students", "attendance", "remarks", "approvals"],
  Teacher: ["classes", "students", "reports", "attendance", "homework", "exams", "results", "leave", "calendar", "notifications", "profile"],
  Parent: ["overview", "attendance", "homework", "timetable", "results", "fees", "leave", "notifications"]
};
export function available(role: Role): Tab[] {
  return byRole[role].map(id => {
    const tab = tabs[id];
    if (role === "Teacher" && id === "classes") return { ...tab, label: "My Classes" };
    if (role === "Teacher" && id === "students") return { ...tab, label: "My Students" };
    if (role === "Teacher" && id === "leave") return { ...tab, label: "Leave Requests" };
    if (role === "Teacher" || role === "Parent") {
      if (id === "notifications") return { ...tab, label: "Notifications" };
    }
    return tab;
  });
}
export const firstSection = (role: Role) => byRole[role][0];
