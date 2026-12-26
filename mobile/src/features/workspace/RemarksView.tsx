import React, { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Alert, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { useSchool } from "../../state/SchoolProvider";
import { ApiError, saveStudentReport } from "../../services/api";
import { classRatingAreas as areas, type ClassRemark, type ReportRating, type StudentReport as Report } from "../../types/student-report";
import { BackRow, Button, ChoiceTabs, Field, Icon, s } from "../../ui/kit";
import { MobileSheet } from "../../ui/MobileSheet";
import { colors as C, space } from "../../ui/theme";
import { RatingPicker, StudentReport } from "./StudentReport";

type Draft = { rating: ReportRating | ""; ratings: ClassRemark["ratings"]; comment: string };
type Mode = "checklist" | "student";

// Asks before throwing away typed remarks. Alert buttons do nothing on the web build.
export function confirmDiscard(message: string, discard: () => void) {
  if (Platform.OS === "web") { const ask = (globalThis as { confirm?: (text: string) => boolean }).confirm; if (!ask || ask(message)) discard(); return; }
  Alert.alert(message, undefined, [{ text: "Keep editing", style: "cancel" }, { text: "Discard", style: "destructive", onPress: discard }]);
}
const byRoll = (a: Report, b: Report) => a.roll.localeCompare(b.roll, undefined, { numeric: true }) || a.studentName.localeCompare(b.studentName);
async function loadReports(ids: string[], get: (id: string) => Promise<Report>) {
  const reports: Report[] = [];
  for (let i = 0; i < ids.length; i += 6) reports.push(...await Promise.all(ids.slice(i, i + 6).map(get)));
  return reports.sort(byRoll);
}
function draftOf(report: Report, section: string): Draft {
  if (section === "class") return { rating: "", ratings: { ...report.classRemark.ratings }, comment: report.classRemark.comment || "" };
  const subject = report.subjects.find(item => item.subjectId === section);
  return { rating: subject?.rating || "", ratings: {}, comment: subject?.comment || "" };
}
const sameDraft = (a: Draft, b: Draft) => a.rating === b.rating && a.comment.trim() === b.comment.trim() && JSON.stringify(a.ratings) === JSON.stringify(b.ratings);
const draftsFor = (rows: Report[], section: string) => Object.fromEntries(rows.map(row => [row.studentId, draftOf(row, section)]));

// IT collects remarks class by class on a tablet: tap the class, then work down
// its checklist asking the class teacher and each subject teacher. Remarks are
// saved under the teacher's name; IT cannot print or publish.
export function RemarksView({ onDirtyChange }: { onDirtyChange?: (dirty: boolean) => void }) {
  const { snapshot, getReport, withToken, reload } = useSchool();
  const data = snapshot?.data;
  const [classId, setClassId] = useState("");
  const [view, setView] = useState<Mode>("checklist");
  const [rows, setRows] = useState<Report[] | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [section, setSection] = useState("");
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [failures, setFailures] = useState<string[]>([]);
  const [studentId, setStudentId] = useState("");
  const classroom = data?.classes.find(item => item.id === classId);
  const teacherName = (id?: string) => data?.teachers.find(t => t.id === id)?.name || "";
  const students = useMemo(() => (data?.students || []).filter(x => x.classId === classId && x.status === "Active")
    .sort((a, b) => a.roll.localeCompare(b.roll, undefined, { numeric: true })), [data, classId]);
  // The list only reloads when the class's students change, not on every sync.
  const studentKey = students.map(x => x.id).join(",");
  useEffect(() => {
    if (!studentKey) return;
    let live = true;
    loadReports(studentKey.split(","), getReport).then(result => { if (live) { setRows(result); setError(""); } })
      .catch(e => { if (live) setError(e instanceof Error ? e.message : "Could not load the class."); });
    return () => { live = false; };
  }, [studentKey, getReport, attempt]);
  const changed = rows && section ? rows.filter(row => drafts[row.studentId] && !sameDraft(drafts[row.studentId], draftOf(row, section))) : [];
  const dirty = changed.length > 0;
  useEffect(() => { onDirtyChange?.(dirty); }, [dirty, onDirtyChange]);
  useEffect(() => () => onDirtyChange?.(false), [onDirtyChange]);
  const first = rows?.[0];
  const needed = !rows || !first ? [] : [
    { id: "class", label: "Class teacher remarks", teacher: first.classRemark.teacherName || "", canEdit: first.classRemark.canEdit },
    ...first.subjects.map(x => ({ id: x.subjectId, label: x.name, teacher: x.teacherName || "", canEdit: x.canEdit }))]
    .map(item => ({ ...item, entered: rows.filter(row => (item.id === "class" ? row.classRemark.version
      : row.subjects.find(x => x.subjectId === item.id)?.version || 0) > 0).length }));
  const current = needed.find(item => item.id === section);

  function guard(next: () => void) {
    if (!dirty) { next(); return; }
    confirmDiscard(`Discard ${changed.length} unsaved ${changed.length === 1 ? "remark" : "remarks"}?`, next);
  }
  function openClass(id: string) {
    setClassId(id); setView("checklist"); setRows(null); setError(""); setSection(""); setDrafts({}); setMessage(""); setFailures([]);
  }
  function openSection(id: string) {
    if (!rows) return;
    setSection(id); setDrafts(draftsFor(rows, id)); setMessage(""); setFailures([]);
  }
  function backToChecklist() { setSection(""); setDrafts({}); setMessage(""); setFailures([]); }
  function change(id: string, next: Partial<Draft>) { setDrafts(old => ({ ...old, [id]: { ...old[id], ...next } })); setMessage(""); }
  async function save() {
    if (!rows || saving) return;
    setSaving(true); setMessage(""); setFailures([]);
    const failed: string[] = [];
    const kept: Record<string, Draft> = {};
    let saved = 0;
    for (const row of changed) {
      const draft = drafts[row.studentId];
      const subject = row.subjects.find(x => x.subjectId === section);
      const fail = (reason: string) => { failed.push(`${row.studentName}: ${reason}`); kept[row.studentId] = draft; };
      if (section !== "class" && !draft.rating) { fail("choose a rating"); continue; }
      if (section === "class" && !Object.keys(draft.ratings).length && !draft.comment.trim()) { fail("add a rating or comment"); continue; }
      try {
        await withToken(token => saveStudentReport(token, section === "class"
          ? { revision: row.classRemark.version, action: "report.save", input: { studentId: row.studentId, section: "class", ratings: draft.ratings, comment: draft.comment.trim() } }
          : { revision: subject?.version || 0, action: "report.save", input: { studentId: row.studentId, section: "subject", subjectId: section, rating: draft.rating, comment: draft.comment.trim() } }));
        saved++;
      } catch (e) {
        fail(e instanceof ApiError && e.status === 409 ? "changed by someone else; reload to see it" : e instanceof Error ? e.message : "not saved");
      }
    }
    if (saved) {
      try {
        const fresh = await loadReports(rows.map(row => row.studentId), getReport);
        setRows(fresh); setDrafts({ ...draftsFor(fresh, section), ...kept });
      } catch { /* the saved remarks stay; the list refreshes on the next visit */ }
      void reload().catch(() => {});
    }
    setFailures(failed);
    setMessage(saved ? `${saved} ${saved === 1 ? "remark" : "remarks"} saved.` : "");
    setSaving(false);
  }

  if (!data) return null;
  if (!classroom) return <View style={r.stack}>
    {!data.classes.length && <Text style={s.subtitle}>Classes added by the School Admin appear here.</Text>}
    {[...data.classes].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })).map(item => {
      const count = data.students.filter(x => x.classId === item.id && x.status === "Active").length;
      return <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={`${item.name}, enter remarks`}
        onPress={() => openClass(item.id)} style={({ pressed }) => [s.card, r.row, pressed && s.pressed]}>
        <View style={r.icon}><Icon name="school-outline" /></View>
        <View style={r.copy}><Text style={s.label}>{item.name}</Text>
          <Text style={s.small}>{teacherName(item.teacherId) ? `Class teacher: ${teacherName(item.teacherId)}` : "No class teacher"} · {count} students</Text></View>
        <Icon name="chevron-forward" size={18} color={C.muted} />
      </Pressable>;
    })}
  </View>;
  return <View style={r.stack}>
    <BackRow label="All classes" onPress={() => guard(() => { setClassId(""); setRows(null); setSection(""); setDrafts({}); })} />
    <View><Text accessibilityRole="header" style={s.heading}>{classroom.name}</Text>
      <Text style={s.small}>{teacherName(classroom.teacherId) ? `Class teacher: ${teacherName(classroom.teacherId)}` : "No class teacher assigned"}</Text></View>
    <ChoiceTabs<Mode> options={[{ id: "checklist", name: "Remarks checklist" }, { id: "student", name: "One student" }]} value={view}
      onChange={next => { if (next !== view) guard(() => { backToChecklist(); setView(next); }); }} />
    {!students.length ? <Text style={s.subtitle}>No active students in this class.</Text>
      : error ? <><Text accessibilityRole="alert" style={s.error}>{error}</Text>
        <Button secondary label="Try again" onPress={() => { setError(""); setAttempt(n => n + 1); }} /></>
      : view === "student" ? students.map(student => <Pressable key={student.id} accessibilityRole="button"
        onPress={() => setStudentId(student.id)} style={({ pressed }) => [s.card, r.row, pressed && s.pressed]}>
        <View style={r.copy}><Text style={s.label}>{student.name}</Text><Text style={s.small}>Roll {student.roll}</Text></View>
        <Icon name="chevron-forward" size={18} color={C.muted} /></Pressable>)
      : !rows ? <ActivityIndicator color={C.primary} size="large" />
      : !section ? <>
        <Text style={s.subtitle}>Ask each teacher, then tap their row to enter remarks for the whole class.</Text>
        {!needed.some(item => item.canEdit) && <Text style={s.subtitle}>This class has no class teacher or subject teachers yet.</Text>}
        {needed.map(item => {
          const done = item.entered >= rows.length;
          return <Pressable key={item.id} accessibilityRole="button" disabled={!item.canEdit}
            accessibilityLabel={`${item.label}, ${item.entered} of ${rows.length} entered`} onPress={() => openSection(item.id)}
            style={({ pressed }) => [s.card, r.row, !item.canEdit && s.disabled, pressed && s.pressed]}>
            <View style={[r.icon, done && r.iconDone]}><Icon name={done ? "checkmark" : "create-outline"} color={done ? C.onPrimary : C.primary} /></View>
            <View style={r.copy}><Text style={s.label}>{item.label}</Text>
              <Text style={s.small}>{item.canEdit ? `Ask ${item.teacher}` : item.id === "class" ? "No class teacher assigned" : "No teacher assigned"}</Text>
              <Text style={[s.small, r.count, done && { color: C.primary }]}>{item.entered} of {rows.length} entered</Text></View>
            {item.canEdit && <Icon name="chevron-forward" size={18} color={C.muted} />}
          </Pressable>;
        })}
      </> : <>
        <BackRow label="Back to checklist" onPress={() => guard(backToChecklist)} />
        <View><Text accessibilityRole="header" style={s.heading}>{current?.label}</Text>
          {!!current?.teacher && <Text style={s.small}>Ask {current.teacher}</Text>}</View>
        {rows.map(row => {
          const draft = drafts[row.studentId];
          if (!draft) return null;
          const unsaved = !sameDraft(draft, draftOf(row, section));
          return <View key={row.studentId} style={[s.card, unsaved && r.unsaved]}>
            <Text style={s.label}>{row.studentName}</Text><Text style={s.small}>Roll {row.roll}{unsaved ? " · unsaved" : ""}</Text>
            {section === "class" ? areas.map(([key, label]) => <RatingPicker key={key} label={label} value={draft.ratings[key] || ""}
              onChange={value => { const ratings = { ...draft.ratings }; if (value) ratings[key] = value; else delete ratings[key]; change(row.studentId, { ratings }); }} />)
              : <RatingPicker label="Rating" value={draft.rating} onChange={value => change(row.studentId, { rating: value })} />}
            <Field label="Comment (optional)" value={draft.comment} maxLength={2000} onChangeText={comment => change(row.studentId, { comment })} />
          </View>;
        })}
        <View style={[s.card, r.saveBar]}>
          <Text accessibilityLiveRegion="polite" style={s.label}>{changed.length ? `${changed.length} unsaved ${changed.length === 1 ? "change" : "changes"}` : message || "No changes"}</Text>
          {!!failures.length && <Text accessibilityRole="alert" style={s.error}>{"Some remarks were not saved:\n" + failures.join("\n")}</Text>}
          <Button label="Save remarks" busy={saving} disabled={!changed.length} onPress={() => { void save(); }} />
          <Button secondary label="Undo changes" disabled={saving || !changed.length} onPress={() => setDrafts(draftsFor(rows, section))} />
        </View>
      </>}
    {!!studentId && <MobileSheet title={`${students.find(x => x.id === studentId)?.name || "Student"}’s report`} onClose={() => {
      setStudentId(""); setRows(null); setAttempt(n => n + 1);
    }}>
      <StudentReport key={studentId} id={studentId} editable canPrint={false} />
    </MobileSheet>}
  </View>;
}
const r = StyleSheet.create({
  stack: { gap: space.md },
  row: { flexDirection: "row", alignItems: "center", gap: space.md },
  copy: { flex: 1, gap: 2 },
  icon: { width: 44, height: 44, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: C.soft },
  iconDone: { backgroundColor: C.primary },
  count: { fontWeight: "700" },
  unsaved: { borderColor: C.primary, borderLeftWidth: 4 },
  saveBar: { gap: space.md },
});
