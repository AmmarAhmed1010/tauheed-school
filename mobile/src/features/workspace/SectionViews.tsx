import React, { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { Avatar, Icon, Pill, s, StatTiles } from "../../ui/kit";
import { colors as C, IconName, sectionTints, space } from "../../ui/theme";
import { useSchool } from "../../state/SchoolProvider";
import { familyFeed, type FamilyFeedItem } from "../../services/api";
import { balance, localDay, SchoolData } from "../../types/school";
import { Row } from "./records";
import { Section } from "./sections";
import { descriptions } from "./WorkspaceChrome";

export const sectionTitles: Record<Section, string> = {
  overview: "Overview", fees: "School fees", calendar: "Calendar", teachers: "Teachers",
  students: "Students", classes: "Classes", attendance: "Attendance", approvals: "Approvals",
  notifications: "Notices", homework: "Homework", exams: "Exams", results: "Results",
  reports: "Student reports",
  leave: "Leave requests", timetable: "Timetable", profile: "My profile", accounts: "Accounts",
  remarks: "Student remarks",
};
export const sectionIcons: Record<Section, IconName> = {
  overview: "person-outline", fees: "wallet-outline", calendar: "calendar-outline",
  teachers: "school-outline", students: "people-outline", classes: "grid-outline",
  attendance: "checkmark-done-outline", approvals: "shield-checkmark-outline",
  notifications: "megaphone-outline", homework: "book-outline", exams: "document-text-outline",
  results: "ribbon-outline", leave: "calendar-outline", timetable: "time-outline", profile: "person-circle-outline",
  reports: "document-text-outline", accounts: "key-outline", remarks: "create-outline",
};
const tintIndex: Record<Section, number> = {
  overview: 0, fees: 0, calendar: 2, teachers: 1, students: 1, classes: 1, attendance: 0,
  approvals: 2, notifications: 2, homework: 1, exams: 3, results: 0, leave: 3, timetable: 2, profile: 0,
  reports: 0, accounts: 2, remarks: 1,
};
export function SectionIntro({ section, title }: { section: Section; title?: string }) {
  return <View style={v.intro}>
    <Text accessibilityRole="header" style={s.title}>{title || sectionTitles[section]}</Text>
    <Text style={s.subtitle}>{descriptions[section]}</Text>
  </View>;
}
export function FeeSummary({ data }: { data: SchoolData }) {
  const outstanding = data.fees.reduce((total, fee) => total + balance(fee), 0);
  const unpaid = data.fees.filter(fee => balance(fee) > 0).length;
  return <View style={v.summary}>
    <View style={v.summaryTop}><Text style={v.summaryLabel}>Outstanding balance</Text>
      <Icon name="wallet-outline" size={24} color="#BCE9D9" /></View>
    <Text style={v.summaryAmount}>PKR {outstanding.toLocaleString("en-PK")}</Text>
    <Text style={v.summaryNote}>{unpaid} {unpaid === 1 ? "voucher" : "vouchers"} with a balance</Text>
  </View>;
}
const weekdays = ["", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const listTitles: Record<Section, string> = {
  overview: "School information", fees: "Fee vouchers", calendar: "School events",
  teachers: "Teacher directory", students: "Student directory", classes: "Class list",
  attendance: "Attendance registers", approvals: "Requests", notifications: "School notices",
  homework: "Assignments", exams: "Exam schedule", results: "Published results",
  reports: "Student reports",
  leave: "Leave requests", timetable: "Scheduled lessons", profile: "Contact details", accounts: "School logins",
  remarks: "Classes",
};
function DateTile({ date }: { date: string }) {
  const [, month, day] = date.split("-").map(Number);
  return <View accessible={false} style={v.dateTile}>
    <Text style={v.dateMonth}>{months[month - 1] || "Date"}</Text>
    <Text style={v.dateDay}>{day || "–"}</Text>
  </View>;
}
export function RecordRow({ row, section, data, last, onPress }: {
  row: Row; section: Section; data: SchoolData; last: boolean; onPress: () => void;
}) {
  const person = section === "students" || section === "teachers" || section === "profile" || section === "reports";
  const date = (section === "calendar" || section === "attendance") ? row.subtitle.match(/\d{4}-\d{2}-\d{2}/)?.[0] : undefined;
  const lesson = section === "timetable" ? data.academic.lessons.find(l => l.id === row.id) : undefined;
  const lessonClass = lesson && data.classes.find(c => c.id === lesson.classId)?.name;
  return <Pressable accessibilityRole="button" accessibilityLabel={[row.title, row.subtitle, row.status].filter(Boolean).join(", ")}
    onPress={onPress} style={({ pressed }) => [v.record, !last && v.divider, pressed && v.recordPressed]}>
    {date ? <DateTile date={date} /> : lesson ? <View accessible={false} style={v.timeTile}>
      <Text style={v.timeText}>{lesson.start}</Text><Text style={v.dateMonth}>{lesson.end}</Text>
    </View> : person ? <Avatar name={row.title} size={46} /> :
      <View style={[v.recordIcon, { backgroundColor: sectionTints[tintIndex[section]] }]}>
        <Icon name={sectionIcons[section]} size={22} color={C.deep} />
      </View>}
    <View style={v.recordText}><Text style={v.recordTitle}>{row.title}</Text>
      <Text style={s.small}>{lesson ? [weekdays[lesson.weekday], lessonClass, lesson.room].filter(Boolean).join(" · ") : row.subtitle}</Text>
      {row.status ? <Pill text={row.status} /> : null}
    </View>
    <Icon name="chevron-forward" size={18} color={C.muted} />
  </Pressable>;
}
export function TodayLessons({ data, teacherId, onOpenClass }: {
  data: SchoolData; teacherId: string; onOpenClass: (id: string) => void;
}) {
  const weekday = new Date(localDay() + "T12:00:00Z").getUTCDay() || 7;
  const lessons = data.academic.lessons.filter(l => l.teacherId === teacherId && l.weekday === weekday)
    .sort((a, b) => a.start.localeCompare(b.start));
  return <View style={{ gap: 10 }}>
    <View style={v.summaryTop}><Text accessibilityRole="header" style={s.heading}>Today’s classes</Text>
      <Text style={s.small}>{weekdays[weekday]}</Text></View>
    <View style={viewStyles.recordGroup}>
      {lessons.map((lesson, index) => <Pressable key={lesson.id} accessibilityRole="button"
        onPress={() => onOpenClass(lesson.classId)} style={({ pressed }) => [
          v.record, index < lessons.length - 1 && v.divider, pressed && v.recordPressed]}>
        <View style={v.timeTile}><Text style={v.timeText}>{lesson.start}</Text><Text style={v.dateMonth}>{lesson.end}</Text></View>
        <View style={v.recordText}><Text style={v.recordTitle}>{lesson.subject}</Text>
          <Text style={s.small}>{[data.classes.find(c => c.id === lesson.classId)?.name, lesson.room].filter(Boolean).join(" · ")}</Text></View>
        <Icon name="chevron-forward" size={18} color={C.muted} />
      </Pressable>)}
      {!lessons.length && <Text style={[s.subtitle, { padding: 16 }]}>No lessons scheduled for today.</Text>}
    </View>
  </View>;
}
export function EmptyRecords({ section, search, onClear }: { section: Section; search: string; onClear: () => void }) {
  return <View style={v.empty}>
    <View style={v.emptyIcon}><Icon name={search ? "search-outline" : sectionIcons[section]} size={27} /></View>
    <Text style={s.heading}>{search ? "No matching records" : "Nothing here yet"}</Text>
    <Text style={[s.subtitle, { textAlign: "center" }]}>{search
      ? "Try a different search or clear the search field."
      : "Records will appear here when they are available."}</Text>
    {!!search && <Pressable accessibilityRole="button" onPress={onClear} style={v.clearLink}>
      <Text style={s.label}>Clear search</Text></Pressable>}
  </View>;
}
export function RecordDetails({ detail }: { detail: string }) {
  const lines = detail.split("\n").filter(line => line.trim());
  if (!lines.length) return null;
  return <View style={{ gap: 10 }}>
    <Text accessibilityRole="header" style={s.heading}>Details</Text>
    <View style={viewStyles.recordGroup}>{lines.map((line, index) => {
      const separator = line.indexOf(": ");
      const label = separator > 0 && separator < 24 ? line.slice(0, separator) : undefined;
      const value = label ? line.slice(separator + 2) : line;
      return <View key={index} style={[v.detailLine, index < lines.length - 1 && v.divider]}>
        {label && <Text style={s.label}>{label}</Text>}
        <Text selectable style={s.subtitle}>{value}</Text>
      </View>;
    })}</View>
  </View>;
}
export function ParentOverview({ child, data, navigate }: {
  child?: SchoolData["students"][number]; data: SchoolData; navigate: (section: Section) => void;
}) {
  const classroom = data.classes.find(c => c.id === child?.classId)?.name;
  const shortcuts: { section: Section; label: string; subtitle: string }[] = [
    { section: "attendance", label: "Attendance", subtitle: "View attendance records" },
    { section: "homework", label: "Homework", subtitle: "See assignments and feedback" },
    { section: "timetable", label: "Timetable", subtitle: "Check class schedules" },
    { section: "fees", label: "Fees", subtitle: "View vouchers and payments" },
  ];
  return <>
    {child ? <View style={v.profileHero}>
      <View style={v.heroDecor} accessible={false}><Icon name="school-outline" size={86} color="#28685B" /></View>
      <Text style={v.summaryLabel}>Student profile</Text>
      <Text style={v.profileName}>{child.name}</Text>
      <Text style={v.summaryNote}>{classroom || "Class unassigned"} · Roll {child.roll}</Text>
    </View> : <EmptyRecords section="overview" search="" onClear={() => {}} />}
    {child && <View style={{ gap: 10 }}>
      <Text accessibilityRole="header" style={s.heading}>School information</Text>
      <View style={viewStyles.recordGroup}>{shortcuts.map((item, i) => <Pressable key={item.section}
        accessibilityRole="button" onPress={() => navigate(item.section)}
        style={({ pressed }) => [v.record, i < shortcuts.length - 1 && v.divider, pressed && v.recordPressed]}>
        <View style={[v.recordIcon, { backgroundColor: sectionTints[tintIndex[item.section]] }]}>
          <Icon name={sectionIcons[item.section]} color={C.deep} />
        </View>
        <View style={v.recordText}><Text style={v.recordTitle}>{item.label}</Text><Text style={s.small}>{item.subtitle}</Text></View>
        <Icon name="chevron-forward" size={18} color={C.muted} />
      </Pressable>)}</View>
      <Pressable accessibilityRole="button" onPress={() => navigate("notifications")} style={v.noticeLink}>
        <Icon name="megaphone-outline" size={21} /><Text style={[s.label, { flex: 1 }]}>School notices</Text>
        <Icon name="chevron-forward" size={18} color={C.muted} />
      </Pressable>
    </View>}
  </>;
}
// Headline numbers at the top of the busier sections.
export function SectionStats({ section, data, teacherId }: { section: Section; data: SchoolData; teacherId?: string }) {
  const active = data.students.filter(x => x.status === "Active");
  if (section === "students") return <StatTiles items={[
    { label: "Active students", value: active.length, icon: "people-outline" },
    { label: "Classes", value: data.classes.length, icon: "grid-outline" },
    { label: "Inactive", value: data.students.length - active.length, icon: "pause-circle-outline" }]} />;
  if (section === "classes") {
    const mine = teacherId ? data.classes.filter(c => c.teacherId === teacherId || data.subjects.some(x => x.classId === c.id && x.teacherId === teacherId)) : data.classes;
    const pupils = active.filter(x => mine.some(c => c.id === x.classId)).length;
    return <StatTiles items={[{ label: "Classes", value: mine.length, icon: "grid-outline" },
      { label: "Active students", value: pupils, icon: "people-outline" },
      { label: "Average class size", value: mine.length ? Math.round(pupils / mine.length) : 0, icon: "stats-chart-outline" }]} />;
  }
  if (section === "attendance") {
    const today = localDay();
    const taken = data.registers.filter(r => r.date === today);
    const marks = taken.flatMap(r => Object.values(r.marks));
    const present = marks.filter(m => m === "Present" || m === "Late").length;
    return <StatTiles items={[{ label: "Registers today", value: taken.length + " / " + data.classes.length, icon: "checkmark-done-outline" },
      { label: "Present today", value: marks.length ? Math.round(present / marks.length * 100) + "%" : "—", icon: "happy-outline", tone: "good" },
      { label: "Absent today", value: marks.filter(m => m === "Absent").length, icon: "alert-circle-outline", tone: marks.some(m => m === "Absent") ? "alert" : undefined }]} />;
  }
  if (section === "approvals") {
    const pending = data.requests.filter(r => r.status === "Pending").length;
    return <StatTiles items={[{ label: "Waiting for a decision", value: pending, icon: "hourglass-outline", tone: pending ? "warn" : undefined },
      { label: "Approved", value: data.requests.filter(r => r.status === "Approved").length, icon: "checkmark-circle-outline", tone: "good" },
      { label: "Declined", value: data.requests.filter(r => r.status === "Declined").length, icon: "close-circle-outline" }]} />;
  }
  return null;
}
// The week one day at a time, which reads better on a phone than a grid.
export function DayTimetable({ rows, data, onPress }: { rows: Row[]; data: SchoolData; onPress: (row: Row) => void }) {
  const today = new Date(localDay() + "T12:00:00Z").getUTCDay() || 7;
  const lessons = rows.flatMap(row => { const lesson = data.academic.lessons.find(l => l.id === row.id); return lesson ? [{ row, lesson }] : []; });
  const days = [...new Set(lessons.map(x => x.lesson.weekday))].sort((a, b) => a - b);
  if (!lessons.length) return null;
  return <View style={{ gap: space.lg }}>{days.map(day => {
    const items = lessons.filter(x => x.lesson.weekday === day).sort((a, b) => a.lesson.start.localeCompare(b.lesson.start));
    return <View key={day} style={{ gap: space.sm }}>
      <View style={v.summaryTop}><Text accessibilityRole="header" style={s.heading}>{weekdays[day] || "Day"}</Text>
        {day === today && <Pill text="Today" />}</View>
      <View style={viewStyles.recordGroup}>{items.map(({ row, lesson }, index) => <Pressable key={row.id} accessibilityRole="button"
        accessibilityLabel={[weekdays[day], lesson.start, lesson.subject, lesson.room].join(", ")} onPress={() => onPress(row)}
        style={({ pressed }) => [v.record, index < items.length - 1 && v.divider, pressed && v.recordPressed]}>
        <View style={v.timeTile}><Text style={v.timeText}>{lesson.start}</Text><Text style={v.dateMonth}>{lesson.end}</Text></View>
        <View style={v.recordText}><Text style={v.recordTitle}>{lesson.subject}</Text>
          <Text style={s.small}>{[data.classes.find(c => c.id === lesson.classId)?.name, data.teachers.find(t => t.id === lesson.teacherId)?.name, lesson.room].filter(Boolean).join(" · ")}</Text></View>
      </Pressable>)}</View>
    </View>;
  })}</View>;
}
// A parent's own updates: attendance marks, leave decisions, fees and notices.
export function FamilyFeed() {
  const { withToken } = useSchool();
  const [items, setItems] = useState<FamilyFeedItem[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    withToken(familyFeed).then(result => { if (live) setItems(result.items || []); })
      .catch(e => { if (live) setError(e instanceof Error ? e.message : "Could not load updates."); });
    return () => { live = false; };
  }, [withToken]);
  const icon = (item: FamilyFeedItem): IconName => /attend/i.test(item.tab || item.kind || item.title) ? "checkmark-done-outline"
    : /fee|voucher|payment/i.test(item.tab || item.kind || item.title) ? "wallet-outline"
    : /leave/i.test(item.tab || item.kind || item.title) ? "calendar-outline" : "megaphone-outline";
  return <View style={{ gap: space.sm }}>
    <Text accessibilityRole="header" style={s.heading}>Latest updates</Text>
    {error ? <Text style={s.error}>{error}</Text> : !items ? <ActivityIndicator color={C.primary} /> :
      !items.length ? <Text style={s.subtitle}>No updates yet.</Text> :
      <View style={viewStyles.recordGroup}>{items.map((item, index) => <View key={item.id}
        style={[v.record, index < items.length - 1 && v.divider]}>
        <View style={[v.recordIcon, { backgroundColor: C.soft }]}><Icon name={icon(item)} size={21} color={C.deep} /></View>
        <View style={v.recordText}><Text style={v.recordTitle}>{item.title}</Text>
          {!!item.content && <Text style={s.subtitle}>{item.content}</Text>}
          <Text style={s.small}>{item.date}</Text></View>
      </View>)}</View>}
  </View>;
}
export const viewStyles = StyleSheet.create({
  recordGroup: { backgroundColor: C.surface, borderWidth: 1, borderColor: C.line, borderRadius: 18, overflow: "hidden" },
  detailContent: { paddingHorizontal: space.page, paddingVertical: space.lg, gap: space.md + 2 },
});
const v = StyleSheet.create({
  intro: { gap: 4 },
  summary: { backgroundColor: C.deep, borderRadius: 20, padding: 18, gap: 5 },
  summaryTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  summaryLabel: { color: "#D2EEE4", fontSize: 14, fontWeight: "700" },
  summaryAmount: { color: "white", fontSize: 29, fontWeight: "800", letterSpacing: -0.8 },
  summaryNote: { color: "#D2EEE4", fontSize: 14, lineHeight: 20 },
  profileHero: { backgroundColor: C.deep, borderRadius: 20, padding: 20, gap: 5, overflow: "hidden" },
  heroDecor: { position: "absolute", right: 12, bottom: -12, opacity: 0.65, transform: [{ rotate: "-12deg" }] },
  profileName: { color: "white", fontSize: 26, fontWeight: "800", letterSpacing: -0.6, paddingRight: 34 },
  record: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 76, paddingHorizontal: 14, paddingVertical: 12 },
  divider: { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  recordPressed: { backgroundColor: C.soft },
  recordIcon: { width: 46, height: 46, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  dateTile: { width: 48, minHeight: 52, borderRadius: 12, backgroundColor: C.soft, alignItems: "center", justifyContent: "center" },
  dateMonth: { color: C.deep, fontSize: 11, fontWeight: "700" },
  dateDay: { color: C.deep, fontSize: 21, fontWeight: "800" },
  timeTile: { minWidth: 58, minHeight: 50, borderRadius: 12, backgroundColor: C.soft, alignItems: "center", justifyContent: "center", paddingHorizontal: 5 },
  timeText: { color: C.deep, fontSize: 15, fontWeight: "800", fontVariant: ["tabular-nums"] },
  detailLine: { paddingHorizontal: 14, paddingVertical: 12, gap: 4 },
  recordText: { flex: 1, gap: 3 },
  recordTitle: { color: C.ink, fontSize: 16, fontWeight: "700", lineHeight: 22 },
  empty: { alignItems: "center", paddingHorizontal: 18, paddingVertical: 32, gap: 9 },
  emptyIcon: { width: 54, height: 54, borderRadius: 18, backgroundColor: C.soft, alignItems: "center", justifyContent: "center" },
  clearLink: { minHeight: 48, justifyContent: "center", paddingHorizontal: 12 },
  noticeLink: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 52, paddingHorizontal: 12 },
});
