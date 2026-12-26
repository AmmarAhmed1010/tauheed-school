import React, { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { attendanceRate, classRatingAreas as areas, reportRatings as ratings, type ClassRemark, type ReportRating, type StudentReport as Report, type SubjectRemark } from "../../types/student-report";
import { useSchool } from "../../state/SchoolProvider";
import { ApiError } from "../../services/api";
import { Button, Field, s } from "../../ui/kit";
import { colors as C } from "../../ui/theme";
import { printDocument, saveDocument } from "./documents";

function rate(a: Report["attendance"]) {
  const value = attendanceRate(a);
  return value === null ? "—" : value + "%";
}

export function StudentReport({ id, onBack, editable = true, canPrint = true, onEdit }: {
  id: string; onBack?: () => void; editable?: boolean; canPrint?: boolean; onEdit?: () => void;
}) {
  const { getReport, saveReport } = useSchool();
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);
  const [editing, setEditing] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  useEffect(() => {
    let active = true;
    void getReport(id).then(data => { if (active) setReport(data); })
      .catch(e => { if (active) setError(e instanceof Error ? e.message : "Could not load report."); });
    return () => { active = false; };
  }, [getReport, id, version]);
  function refresh() { setEditing(null); setReport(null); setError(""); setVersion(n => n + 1); }
  async function documentAction(save: boolean) {
    if (!report) return;
    try {
      const html = reportHtml(report);
      if (save) await saveDocument(html, "student-report-" + report.studentId);
      else await printDocument(html);
    } catch (e) { setMessage(e instanceof Error ? e.message : "Document unavailable."); }
  }
  return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={v.content}>
    {onBack && <Button secondary label="Back to student" onPress={onBack} />}
    {error ? <><Text accessibilityRole="alert" style={s.error}>{error}</Text><Button secondary label="Try again" onPress={refresh} /></>
      : !report ? <ActivityIndicator color={C.primary} size="large" /> : <>
        <View style={s.card}><Text style={s.eyebrow}>Student report</Text><Text style={s.heading}>{report.studentName}</Text>
          <Text style={s.subtitle}>{report.className} · Roll {report.roll}</Text></View>
        {!!message && <Text accessibilityLiveRegion="polite" style={s.subtitle}>{message}</Text>}
        <View style={s.card}><Text accessibilityRole="header" style={s.heading}>Attendance</Text>
          <Text style={s.small}>All recorded days in {report.className}</Text>
          <Text style={s.label}>Attendance rate · {rate(report.attendance)}</Text>
          {([ ["Present", report.attendance.present], ["Late", report.attendance.late], ["Absent", report.attendance.absent], ["Excused", report.attendance.excused] ] as const)
            .map(([label, count]) => <View key={label} style={v.line}><Text style={s.subtitle}>{label}</Text><Text style={s.label}>{count}</Text></View>)}
          <Text style={s.small}>Late days count as attended. Excused days are excluded from the rate.</Text></View>
        <Text accessibilityRole="header" style={s.heading}>Subject teacher remarks</Text>
        {!report.subjects.length && <Text style={s.subtitle}>No subjects assigned.</Text>}
        {report.subjects.map(subject => <View style={s.card} key={subject.subjectId}>
          <Text style={s.label}>{subject.name}</Text><Text style={s.small}>{subject.teacherName || "Unassigned teacher"}</Text>
          {editing === `subject:${subject.subjectId}` ? <Editor key={subject.subjectId + subject.version} section="subject" item={subject} studentId={id}
            onCancel={() => setEditing(null)} onReload={refresh} onSaved={() => { setMessage("Subject remark saved."); refresh(); }} save={saveReport} /> : <>
            <Text style={s.subtitle}>{subject.rating || "No rating yet"}</Text>{!!subject.comment && <Text selectable style={s.subtitle}>{subject.comment}</Text>}
            {editable && subject.canEdit && <Button secondary label="Update remark" disabled={editing !== null} onPress={() => { setEditing(`subject:${subject.subjectId}`); setMessage(""); }} />}</>}
        </View>)}
        <View style={s.card}><Text accessibilityRole="header" style={s.heading}>Class teacher remarks</Text>
          <Text style={s.small}>{report.classRemark.teacherName || "No class teacher assigned"}</Text>
          {editing === "class" ? <Editor key={report.classRemark.version} section="class" item={report.classRemark} studentId={id}
            onCancel={() => setEditing(null)} onReload={refresh} onSaved={() => { setMessage("Class remarks saved."); refresh(); }} save={saveReport} /> : <>
            {areas.map(([key, label]) => <View key={key} style={v.line}><Text style={s.subtitle}>{label}</Text>
              <Text style={s.label}>{report.classRemark.ratings[key] || "No rating yet"}</Text></View>)}
            {!!report.classRemark.comment && <Text selectable style={s.subtitle}>{report.classRemark.comment}</Text>}
            {editable && report.classRemark.canEdit && <Button secondary label="Update class remarks" disabled={editing !== null}
              onPress={() => { setEditing("class"); setMessage(""); }} />}</>}
        </View>
        {!editable && onEdit && (report.classRemark.canEdit || report.subjects.some(x => x.canEdit)) &&
          <Button icon="create-outline" label="Edit in Student reports" onPress={onEdit} />}
        <Button secondary icon="refresh-outline" label="Refresh report" disabled={editing !== null} onPress={refresh} />
        {canPrint && <>
          <Button secondary icon="print-outline" label="Print report" disabled={editing !== null} onPress={() => { void documentAction(false); }} />
          <Button secondary icon="download-outline" label="Save report PDF" disabled={editing !== null} onPress={() => { void documentAction(true); }} /></>}
      </>}
  </ScrollView>;
}

function Editor({ section, item, studentId, onCancel, onReload, onSaved, save }: {
  section: "subject" | "class"; item: SubjectRemark | ClassRemark; studentId: string; onCancel: () => void;
  onReload: () => void; onSaved: () => void; save: ReturnType<typeof useSchool>["saveReport"];
}) {
  const [rating, setRating] = useState<ReportRating | "">("rating" in item ? item.rating || "" : "");
  const [values, setValues] = useState<ClassRemark["ratings"]>("ratings" in item ? item.ratings : {});
  const [comment, setComment] = useState(item.comment);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [conflict, setConflict] = useState(false);
  async function submit() {
    if (busy) return;
    setError(""); setConflict(false); setBusy(true);
    try {
      const input = section === "subject" && "subjectId" in item ? { studentId, section, subjectId: item.subjectId, rating, comment }
        : { studentId, section, ratings: values, comment };
      await save({ action: "report.save", revision: item.version, input });
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save remark.");
      setConflict(e instanceof ApiError && e.status === 409);
    } finally { setBusy(false); }
  }
  return <View style={{ gap: 12 }}>
    {section === "subject" ? <RatingPicker label="Subject rating" value={rating} onChange={setRating} /> : areas.map(([key, label]) =>
      <RatingPicker key={key} label={label} value={values[key] || ""} onChange={value => setValues(old => {
        const next = { ...old }; if (value) next[key] = value; else delete next[key]; return next;
      })} />)}
    <Field label="Comment (optional)" value={comment} onChangeText={setComment} multiline maxLength={2000} />
    {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
    {conflict && <Button secondary label="Reload latest remark" onPress={onReload} />}
    <Button label="Save remark" busy={busy} disabled={section === "subject" ? !rating : !Object.keys(values).length && !comment.trim()}
      onPress={() => { void submit(); }} />
    <Button secondary label="Cancel" disabled={busy} onPress={onCancel} />
  </View>;
}

export function RatingPicker({ label, value, onChange }: { label: string; value: ReportRating | ""; onChange: (value: ReportRating | "") => void }) {
  return <View style={{ gap: 7 }}><Text style={s.label}>{label}</Text><View style={v.choices}>
    {["", ...ratings].map(option => <Pressable key={option || "none"} accessibilityRole="button"
      accessibilityState={{ selected: value === option }} onPress={() => onChange(option as ReportRating | "")}
      style={[v.choice, value === option && v.choiceActive]}><Text style={[s.small, value === option && { color: "white" }]}>{option || "Unrated"}</Text></Pressable>)}
  </View></View>;
}

function reportHtml(report: Report) {
  const escape = (value: unknown) => String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  const line = (label: string, value: unknown) => `<p><b>${escape(label)}</b> · ${escape(value)}</p>`;
  return `<!doctype html><html><head><style>body{font:15px Arial;color:#22243a;padding:24px}h1,h2{color:#5143bb}section{border-top:1px solid #ddd;padding:10px 0}p{white-space:pre-wrap}</style></head><body>
    <h1>Tauheed School</h1><h2>Student report</h2>${line("Student", report.studentName)}${line("Class", report.className)}${line("Roll", report.roll)}
    <section><h2>Attendance</h2>${line("Rate", rate(report.attendance))}${Object.entries(report.attendance).map(([k, n]) => line(k, n)).join("")}
    <p>All recorded days in this class. Late days count as attended; excused days are excluded from the rate.</p></section>
    <section><h2>Subject teacher remarks</h2>${report.subjects.map(x => line(x.name, [x.teacherName, x.rating || "No rating yet", x.comment].filter(Boolean).join(" · "))).join("")}</section>
    <section><h2>Class teacher remarks</h2>${line("Teacher", report.classRemark.teacherName || "Unassigned")}
    ${areas.map(([key, label]) => line(label, report.classRemark.ratings[key] || "No rating yet")).join("")}${line("Comment", report.classRemark.comment)}</section></body></html>`;
}

const v = StyleSheet.create({
  content: { padding: 20, gap: 14 }, line: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  choices: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  choice: { borderWidth: 1, borderColor: C.line, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 8, minHeight: 40, justifyContent: "center" },
  choiceActive: { backgroundColor: C.primary, borderColor: C.primary },
});
