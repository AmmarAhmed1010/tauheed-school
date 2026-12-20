import type { Notice } from "./management";
import type { DashboardNotifications, RecordRole } from "./school-records-types";

export function dashboardNotices(notices: Notice[], role: RecordRole | undefined, day: string): DashboardNotifications {
  const audiences = role === "Teacher" ? ["All staff", "Whole school"] : [];
  const items = (Array.isArray(notices) ? notices : []).filter(n =>
    n && typeof n.id === "string" && typeof n.title === "string" && typeof n.date === "string" &&
    n.status === "Published" && n.date <= day &&
    (role === undefined || role === "Management" || audiences.includes(n.audience)))
    .sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3)
    .map(n => ({ id: n.id, title: n.title.slice(0, 160), content: typeof n.content === "string" ? n.content.slice(0, 180) : "", date: n.date }));
  return { items };
}
