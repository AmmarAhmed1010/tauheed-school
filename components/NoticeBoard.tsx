"use client";
import { useState } from "react";
import { Bell } from "lucide-react";
import { useRecordQuery } from "@/lib/records-client";
import { noticeAudiences, type DashboardNotifications, type NoticeAudience, type NoticeTarget,
  type NoticeTargetKind, type RecordRole, type SearchRecord } from "@/lib/school-records-types";
import { dateLabel } from "@/lib/management";
import { RecordFeedback, RecordPicker } from "./RecordControls";
import { RecordModal } from "./RecordModal";
import { useRecordCommand } from "./RecordForms";

const audienceLabels: Record<NoticeTargetKind, string> = {
  whole_school: "Whole school", all_families: "All families", all_students: "All students",
  all_staff: "All teachers", class: "Class", student: "Student", teacher: "Teacher",
};
const describe = (target: NoticeTarget) => ["class", "student", "teacher"].includes(target.kind)
  ? `${audienceLabels[target.kind]}: ${target.name || target.refId}`
  : audienceLabels[target.kind];

// The notice list every role sees, resolved against each notice's audience in the
// database. Composing a notice is still the admin notice board's job; this page
// shows what reached whom and lets School Admin set the audience.
export function NoticeBoardWorkspace({ role }: { role: RecordRole }) {
  const query = useRecordQuery<DashboardNotifications>("notices", {});
  const [editing, setEditing] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  return <><div className="pagehead"><div><h1>Notice board</h1>
    <p>{role === "Management"
      ? "Published notices and who each one reaches. Write a notice in the school workspace, then set its audience here."
      : "Published announcements for your audience."}</p></div></div>
    {message && <p className="records-notice" role="status">{message}</p>}
    <RecordFeedback {...query} onRetry={query.refresh}>
      {query.data && (!query.data.items.length
        ? <div className="records-start"><span><Bell size={30} /></span><h2>No published notices</h2>
          <p>Published notices addressed to you appear here.</p></div>
        : <div className="parent-records">{query.data.items.map(item => <article key={item.id}>
          <strong>{item.title}</strong>
          <p>{item.content}</p>
          <p className="scope-note">{dateLabel(item.date)}{item.audience ? ` · ${item.audience}` : ""}</p>
          {role === "Management" && <button type="button" className="secondary"
            onClick={() => { setEditing(item.id); setMessage(""); }}>Set audience</button>}
        </article>)}</div>)}
    </RecordFeedback>
    {editing && <RecordModal compact title="Notice audience" onClose={() => setEditing(null)}>
      <AudienceBuilder key={editing} noticeId={editing}
        onSaved={said => { setEditing(null); setMessage(said); query.refresh(); }} />
    </RecordModal>}
  </>;
}

function AudienceBuilder({ noticeId, onSaved }: { noticeId: string; onSaved: (message: string) => void }) {
  const query = useRecordQuery<NoticeAudience>("notice-audience", { id: noticeId });
  const [targets, setTargets] = useState<NoticeTarget[] | null>(null);
  const [picking, setPicking] = useState<"class" | "student" | "teacher">("class");
  const [chosen, setChosen] = useState<SearchRecord | null>(null);
  const action = useRecordCommand();
  const current = targets ?? query.data?.targets ?? [];
  const has = (kind: NoticeTargetKind, refId = "") => current.some(t => t.kind === kind && t.refId === refId);
  function toggle(kind: NoticeTargetKind, refId = "", name?: string) {
    setTargets(has(kind, refId)
      ? current.filter(t => !(t.kind === kind && t.refId === refId))
      : [...current, { kind, refId, name }]);
  }
  async function save() {
    const saved = await action.send({ revision: 0, action: "notice.audience",
      input: { noticeId, targets: current.map(t => ({ kind: t.kind, refId: t.refId })) } });
    if (saved) onSaved(`Audience saved. This notice now reaches ${saved.created} selected ${saved.created === 1 ? "group" : "groups"}.`);
  }
  return <RecordFeedback {...query} onRetry={query.refresh}>
    {query.data && <div className="management-detail">
      <p className="scope-note">{query.data.title} · {query.data.status}</p>
      <fieldset disabled={action.busy}>
        <h3>Everyone in a group</h3>
        <div className="records-filters">{noticeAudiences.map(kind =>
          <label className="field" key={kind}><input type="checkbox" checked={has(kind)}
            onChange={() => toggle(kind)} /> {audienceLabels[kind]}</label>)}</div>

        <h3>A selected relevant group</h3>
        <label className="field">Add by<select value={picking}
          onChange={event => { setPicking(event.target.value as typeof picking); setChosen(null); }}>
          <option value="class">Class</option><option value="student">Student</option><option value="teacher">Teacher</option>
        </select></label>
        <RecordPicker key={picking} label={`Find a ${picking}`}
          kind={picking === "class" ? "classes" : picking === "student" ? "students" : "teachers"}
          value={chosen} onChange={record => {
            setChosen(null);
            if (record && !has(picking, record.id)) toggle(picking, record.id, record.name);
          }} />

        <h3>This notice reaches</h3>
        {!current.length && <p className="records-error" role="alert">Choose at least one audience.</p>}
        <ul className="records-selected-list">{current.map(target =>
          <li key={target.kind + ":" + target.refId}>{describe(target)}
            <button type="button" className="secondary"
              onClick={() => toggle(target.kind, target.refId)}>Remove</button></li>)}</ul>

        {action.error && <p className="records-error" role="alert">{action.error}</p>}
        <div className="records-actions">
          <button type="button" className="primary" disabled={!current.length || action.busy}
            onClick={() => void save()}>{action.busy ? "Saving…" : "Save audience"}</button>
          <button type="button" className="secondary" disabled={action.busy}
            onClick={() => { setTargets(null); query.refresh(); }}>Reset</button>
        </div>
      </fieldset>
    </div>}
  </RecordFeedback>;
}
