"use client";
import { useEffect, useState, type FormEvent } from "react";
import { GraduationCap, LogOut, Settings } from "lucide-react";
import { hostedSnapshot, saveHosted } from "@/lib/hosted-client";
import * as M from "@/lib/management";
import { ensureAcademic, type SchoolData } from "@/lib/academic";
import { ResultCardsWorkspace } from "./ResultCards";

const tabs = ["Overview", "Attendance", "Homework", "Timetable", "Results", "Fees", "Leave", "Books", "Notices"] as const;
type Tab = typeof tabs[number];

export function ParentWorkspace({ onSettings, onLogout }: {
  onSettings?: () => void; onLogout: () => void;
}) {
  const [data, setData] = useState<SchoolData | null>(() => hostedSnapshot());
  const [selected, setSelected] = useState("");
  const [tab, setTab] = useState<Tab>("Overview");
  const [error, setError] = useState("");
  useEffect(() => {
    const update = (e: Event) => setData((e as CustomEvent<SchoolData>).detail);
    window.addEventListener("school-snapshot", update);
    return () => window.removeEventListener("school-snapshot", update);
  }, []);
  const children = data?.students || [];
  const child = children.find(s => s.id === selected) || children[0];
  const classroom = data?.classes.find(c => c.id === child?.classId);
  function leave(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!data || !child || !classroom) return;
    const form = e.currentTarget;
    const fields = new FormData(form);
    try {
      const next = M.addRequest(data, { name: "Student leave", person: child.name,
        branchId: classroom.branchId, requesterRole: "Parent", requesterId: child.id,
        from: String(fields.get("from") || ""), to: String(fields.get("to") || ""),
        reason: String(fields.get("reason") || "") });
      saveHosted(ensureAcademic(next), "Leave request submitted.");
      form.reset(); setError("");
    } catch (e) { setError(e instanceof Error ? e.message : "Could not submit request."); }
  }
  const lessons = data?.academic.lessons.filter(l => l.classId === child?.classId)
    .sort((a, b) => a.weekday - b.weekday || a.start.localeCompare(b.start)) || [];
  const fees = data?.fees.filter(f => f.studentId === child?.id) || [];
  const registers = data?.registers.filter(r => r.classId === child?.classId && child && r.marks[child.id])
    .sort((a, b) => b.date.localeCompare(a.date)) || [];
  const homework = data?.academic.homework.filter(h => h.classId === child?.classId) || [];
  const requests = data?.requests.filter(r => (r.requesterRole === "Parent" || r.requesterRole === "Student") && r.requesterId === child?.id) || [];
  const loans = data?.loans.filter(l => l.studentId === child?.id) || [];
  const dayNames = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  function rows(items: { key: string; title: string; detail: string }[]) {
    return items.length ? <div className="parent-records">{items.map(r => <article key={r.key}>
      <strong>{r.title}</strong><p>{r.detail}</p>
    </article>)}</div> : <p className="scope-note">No records available.</p>;
  }
  async function voucher(fee: M.Fee) {
    if (!child) return;
    try {
      const { createFeeVoucher } = await import("@/lib/fee-voucher-pdf");
      const bytes = await createFeeVoucher(fee, child, classroom?.name || "");
      const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: "application/pdf" }));
      const link = document.createElement("a");
      link.href = url; link.download = "fee-voucher-" + fee.month + ".pdf"; link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch { setError("Could not create the voucher PDF."); }
  }
  return <main className="parent-workspace">
    <header className="parent-header"><div><GraduationCap size={26} /><strong>Tauheed School</strong><span>Parent portal</span></div>
      <div>{onSettings && <button className="secondary" onClick={onSettings}><Settings size={16} /> Settings</button>}
      <button className="secondary" onClick={onLogout}><LogOut size={16} /> Sign out</button></div></header>
    <div className="parent-body">
      <h1>My children</h1>
      {!child ? <p className="scope-note">No active children are linked to this account. Contact the school administrator.</p> : <>
        <div className="parent-children" aria-label="Select child">{children.map(s =>
          <button key={s.id} className={s.id === child.id ? "primary" : "secondary"}
            aria-pressed={s.id === child.id} onClick={() => { setSelected(s.id); setError(""); }}>
            {s.name} · {data?.classes.find(c => c.id === s.classId)?.name || "Unassigned"}
          </button>)}</div>
        <nav className="parent-tabs" aria-label="Child information">{tabs.map(t =>
          <button key={t} aria-current={tab === t ? "page" : undefined} onClick={() => { setTab(t); setError(""); }}>{t}</button>)}</nav>
        <section><h2>{tab}</h2>
          {tab === "Overview" && <div className="parent-records">
            <article><strong>{child.name}</strong><p>{classroom?.name} · Roll {child.roll}</p></article>
            <article><strong>Attendance records</strong><p>{registers.length} recorded days</p></article>
            <article><strong>Homework</strong><p>{homework.length} assignments</p></article>
            <article><strong>Outstanding fees</strong><p>PKR {M.round(fees.reduce((n, f) => n + f.amount - f.payments.reduce((p, x) => p + x.amount, 0), 0))}</p></article>
          </div>}
          {tab === "Attendance" && rows(registers.map(r => ({ key: r.id, title: M.dateLabel(r.date), detail: r.marks[child.id] })))}
          {tab === "Homework" && rows(homework.map(h => {
            const sub = data?.academic.submissions.find(s => s.homeworkId === h.id && s.studentId === child.id);
            return { key: h.id, title: h.title, detail: h.subject + " · Due " + M.dateLabel(h.due) + " · " +
              h.instructions + (sub?.score !== undefined ? " · Marks " + sub.score + "/" + h.maxMarks + " " + sub.feedback : "") };
          }))}
          {tab === "Timetable" && rows(lessons.map(l => ({ key: l.id, title: l.subject,
            detail: (dayNames[l.weekday - 1] || "Day " + l.weekday) + " · " + l.start + "–" + l.end + " · " + l.room })))}
          {tab === "Results" && data && <ResultCardsWorkspace key={child.id} data={data}
            actor={{ role: "Student", id: child.id }} initialStudentId={child.id} />}
          {tab === "Fees" && (fees.length ? <div className="parent-records">{fees.map(f => <article key={f.id}>
            <strong>{f.month}</strong>
            <p>Fee PKR {f.amount} · Paid PKR {f.payments.reduce((n, p) => n + p.amount, 0)} · Balance PKR {M.balance(f)}</p>
            <button className="secondary" onClick={() => void voucher(f)}>Download voucher</button>
          </article>)}</div> : <p className="scope-note">No fee vouchers available.</p>)}
          {tab === "Fees" && error && <p role="alert">{error}</p>}
          {tab === "Books" && rows(loans.map(l => ({ key: l.id,
            title: data?.books.find(b => b.id === l.bookId)?.title || "Book",
            detail: "Issued " + M.dateLabel(l.issued) + " · Due " + M.dateLabel(l.due) + (l.returned ? " · Returned" : "") })))}
          {tab === "Notices" && rows((data?.notices || []).map(n => ({ key: n.id, title: n.title, detail: n.content })))}
          {tab === "Leave" && <>
            <form className="management-form" onSubmit={leave}>
              <label className="field">From<input name="from" type="date" required /></label>
              <label className="field">To<input name="to" type="date" required /></label>
              <label className="field">Reason<textarea name="reason" required /></label>
              <button className="primary">Submit leave request</button>
              {error && <p role="alert">{error}</p>}
            </form>
            {rows(requests.map(r => ({ key: r.id, title: r.status,
              detail: M.dateLabel(r.from) + " – " + M.dateLabel(r.to) + " · " + r.reason + " · " + r.decisionNote })))}
          </>}
        </section>
      </>}
    </div>
  </main>;
}
