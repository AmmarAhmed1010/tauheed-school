"use client";

import { Bell, CalendarDays, ChevronRight, ClipboardCheck, ClipboardList, Wallet } from "lucide-react";
import { useRecordQuery } from "@/lib/records-client";
import { dateLabel } from "@/lib/management";
import type { DashboardNotice, DashboardNotifications as NotificationData, FamilyFeed, RecordRole } from "@/lib/school-records-types";

// The parent tabs each message opens. Leave decisions were queued for the
// teacher portal's tab name.
const parentTabs: Record<string, string> = { Attendance: "Attendance", Fees: "Fees", Leave: "Leave", "Leave requests": "Leave", Notices: "Notices" };
const icons = { Attendance: ClipboardCheck, Fees: Wallet, Leave: CalendarDays };

export function DashboardNotifications({ role, pending, providedItems, onNavigate }: {
  role: RecordRole | "Parent"; pending: number; providedItems?: DashboardNotice[]; onNavigate: (name: string) => void;
}) {
  const parent = role === "Parent";
  const notices = useRecordQuery<NotificationData>("notifications", {}, role !== "IT" && !parent);
  // Parents read the same messages a phone would receive: attendance for every
  // mark, leave decisions, vouchers, payments and notices addressed to them.
  const feed = useRecordQuery<FamilyFeed>("family-feed", { limit: 8 }, parent);
  const source = parent ? feed : notices;
  const items = providedItems || (parent ? feed.data?.items : notices.data?.items) || [];
  return <section className="dashboard-notifications" aria-labelledby="dashboard-notifications-title">
    <div className="dashboard-notifications-head">
      <span className="dashboard-notifications-icon"><Bell size={22} aria-hidden="true" /></span>
      <div><h2 id="dashboard-notifications-title">Notifications</h2><p>{parent ? "Attendance, fees, leave and school notices" : "School updates and requests"}</p></div>
      {pending > 0 && <span className="dashboard-notifications-count">{pending} pending</span>}
    </div>
    {pending > 0 && (role === "Teacher" ? <div className="dashboard-notification-requests">
      <strong>{pending} pending {pending === 1 ? "request" : "requests"}</strong>
      <div><button type="button" onClick={() => onNavigate("Leave requests")}>Leave requests</button>
        <button type="button" onClick={() => onNavigate("Request management")}>Book requests</button></div>
    </div> : <button type="button" className="dashboard-notification-row" onClick={() => onNavigate(parent ? "Leave" : "Approval center")}>
      <ClipboardList size={20} aria-hidden="true" /><span><strong>{parent ? "Leave requests awaiting review" : "Requests awaiting review"}</strong>
        <small>{pending} {pending === 1 ? "request" : "requests"}</small></span><ChevronRight size={18} aria-hidden="true" />
    </button>)}
    {role !== "IT" && <>
      {source.loading && <p className="dashboard-notifications-note" role="status">Loading notifications…</p>}
      {source.error && <p className="dashboard-notifications-note" role="status">Could not load notifications. <button type="button" onClick={source.refresh}>Try again</button></p>}
      {items.map(item => {
        const tab = parent ? parentTabs[(item as { tab?: string }).tab || ""] || "Notices" : "Notice board";
        const Icon = icons[tab as keyof typeof icons] || Bell;
        return <button type="button" key={item.id} className="dashboard-notification-row" onClick={() => onNavigate(tab)}>
          <Icon size={20} aria-hidden="true" /><span><strong>{item.title}</strong>
            <small>{dateLabel(item.date)}{item.content ? ` · ${item.content}` : ""}</small></span><ChevronRight size={18} aria-hidden="true" />
        </button>;
      })}
      {!source.loading && !source.error && !items.length && !pending && <p className="dashboard-notifications-note">No notifications to show.</p>}
    </>}
    {role === "IT" && !pending && <p className="dashboard-notifications-note">No pending requests.</p>}
  </section>;
}
