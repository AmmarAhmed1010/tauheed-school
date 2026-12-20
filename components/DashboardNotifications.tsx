"use client";

import { Bell, ChevronRight, ClipboardList } from "lucide-react";
import { useRecordQuery } from "@/lib/records-client";
import { dateLabel } from "@/lib/management";
import type { DashboardNotice, DashboardNotifications as NotificationData, RecordRole } from "@/lib/school-records-types";

export function DashboardNotifications({ role, pending, providedItems, onNavigate }: {
  role: RecordRole | "Parent"; pending: number; providedItems?: DashboardNotice[]; onNavigate: (name: string) => void;
}) {
  const notices = useRecordQuery<NotificationData>("notifications", {}, role !== "IT" && role !== "Parent");
  const items = providedItems || notices.data?.items || [];
  return <section className="dashboard-notifications" aria-labelledby="dashboard-notifications-title">
    <div className="dashboard-notifications-head">
      <span className="dashboard-notifications-icon"><Bell size={22} aria-hidden="true" /></span>
      <div><h2 id="dashboard-notifications-title">Notifications</h2><p>School updates and requests</p></div>
      {pending > 0 && <span className="dashboard-notifications-count">{pending} pending</span>}
    </div>
    {pending > 0 && (role === "Teacher" ? <div className="dashboard-notification-requests">
      <strong>{pending} pending {pending === 1 ? "request" : "requests"}</strong>
      <div><button type="button" onClick={() => onNavigate("Leave requests")}>Leave requests</button>
        <button type="button" onClick={() => onNavigate("Request management")}>Book requests</button></div>
    </div> : <button type="button" className="dashboard-notification-row" onClick={() => onNavigate(role === "Parent" ? "Leave" : "Approval center")}>
      <ClipboardList size={20} aria-hidden="true" /><span><strong>{role === "Parent" ? "Leave requests awaiting review" : "Requests awaiting review"}</strong>
        <small>{pending} {pending === 1 ? "request" : "requests"}</small></span><ChevronRight size={18} aria-hidden="true" />
    </button>)}
    {role !== "IT" && <>
      {notices.loading && <p className="dashboard-notifications-note" role="status">Loading school notices…</p>}
      {notices.error && <p className="dashboard-notifications-note" role="status">Could not load school notices. <button type="button" onClick={notices.refresh}>Try again</button></p>}
      {items.map(item => <button type="button" key={item.id} className="dashboard-notification-row" onClick={() => onNavigate(role === "Parent" ? "Notices" : "Notice board")}>
        <Bell size={20} aria-hidden="true" /><span><strong>{item.title}</strong>
          <small>{dateLabel(item.date)}{item.content ? ` · ${item.content}` : ""}</small></span><ChevronRight size={18} aria-hidden="true" />
      </button>)}
      {!notices.loading && !notices.error && !items.length && !pending && <p className="dashboard-notifications-note">No notifications to show.</p>}
    </>}
    {role === "IT" && !pending && <p className="dashboard-notifications-note">No pending requests.</p>}
  </section>;
}
