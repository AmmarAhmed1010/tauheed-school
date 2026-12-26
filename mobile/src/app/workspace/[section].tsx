import React, { useCallback, useRef, useState } from "react";
import { ActivityIndicator, Alert, FlatList, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNetInfo } from "@react-native-community/netinfo";
import { useSchool } from "../../state/SchoolProvider";
import { balance } from "../../types/school";
import { BackRow, Button, Pill, SearchField, s } from "../../ui/kit";
import { MobileSheet } from "../../ui/MobileSheet";
import { colors as C, space } from "../../ui/theme";
import { available, firstSection, Section } from "../../features/workspace/sections";
import { forChild, Row, rowsFor } from "../../features/workspace/records";
import { Action } from "../../features/workspace/mutations";
import { actionTitles, ActionSheet } from "../../features/workspace/ActionSheet";
import { documentHtml, printDocument, saveDocument } from "../../features/workspace/documents";
import { StudentIdCard } from "../../features/workspace/StudentIdCard";
import { ChildPicker, WorkspaceHeader, WorkspaceNav } from "../../features/workspace/WorkspaceChrome";
import { DayTimetable, EmptyRecords, FamilyFeed, FeeSummary, listTitles, ParentOverview, RecordDetails, RecordRow, SectionIntro, SectionStats, TodayLessons, viewStyles } from "../../features/workspace/SectionViews";
import { AccountsView } from "../../features/workspace/AccountsView";
import { StudentReport } from "../../features/workspace/StudentReport";
import { confirmDiscard, RemarksView } from "../../features/workspace/RemarksView";

export default function Workspace() {
  const school = useSchool();
  const params = useLocalSearchParams<{ section: string; child?: string }>();
  const net = useNetInfo();
  const list = useRef<FlatList<Row>>(null);
  const [search, setSearch] = useState("");
  const [selectedRow, setSelected] = useState<Row | null>(null);
  const [reportId, setReportId] = useState("");
  const [action, setAction] = useState<Action | null>(null);
  const [target, setTarget] = useState<string | undefined>();
  const [refreshing, setRefreshing] = useState(false);
  // Student remarks reports unsaved entries so switching section asks first.
  const remarksDirty = useRef(false);
  const setRemarksDirty = useCallback((dirty: boolean) => { remarksDirty.current = dirty; }, []);
  if (!school.ready) return <View style={[s.page, { justifyContent: "center", alignItems: "center" }]}>
    <ActivityIndicator color={C.primary} size="large" /></View>;
  if (!school.account || !school.snapshot) return <Redirect href="/" />;
  const { account, snapshot: { data } } = school;
  const tabs = available(account.role);
  const section = params.section as Section;
  const tab = tabs.find(t => t.id === section);
  if (!tab) return <Redirect href={{ pathname: "/workspace/[section]", params: { section: firstSection(account.role) } }} />;
  const children = account.role === "Parent" ? data.students.filter(x => account.student_ids?.includes(x.id) && x.status === "Active") : [];
  const activeChild = children.find(c => c.id === params.child) || children[0];
  const visible = account.role === "Parent" ? forChild(data, activeChild?.id || "") : data;
  const allRows = rowsFor(section, visible, account.person_id || undefined);
  const selected = selectedRow ? allRows.find(row => row.id === selectedRow.id) || null : null;
  if (section === "timetable") {
    const lessons = new Map(visible.academic.lessons.map(l => [l.id, l]));
    allRows.sort((a, b) => {
      const first = lessons.get(a.id), second = lessons.get(b.id);
      return first && second ? first.weekday - second.weekday || first.start.localeCompare(second.start) : 0;
    });
  }
  const rows = allRows.filter(r => (r.title + " " + r.subtitle + " " + (r.status || "")).toLowerCase().includes(search.trim().toLowerCase()));
  function navigate(next: Section) {
    if (next === section) { list.current?.scrollToOffset({ offset: 0, animated: true }); return; }
    if (remarksDirty.current) {
      confirmDiscard("Discard unsaved remarks and leave this page?", () => { remarksDirty.current = false; navigate(next); });
      return;
    }
    setSearch(""); setSelected(null); setAction(null); setReportId("");
    router.replace({ pathname: "/workspace/[section]", params: { section: next, ...(activeChild ? { child: activeChild.id } : {}) } });
  }
  function openAction(next: Action, id?: string) { setSelected(null); setTarget(id); setAction(next); }
  async function refresh() {
    setRefreshing(true);
    try { await school.reload(); } finally { setRefreshing(false); }
  }
  async function document(mode: "print" | "save", row: Row) {
    try {
      const html = documentHtml(section, row.id, visible);
      if (mode === "print") await printDocument(html);
      else {
        const result = await saveDocument(html, section + "-" + Date.now());
        if (result === "downloaded") Alert.alert("PDF downloaded", "The file was saved to your selected folder.");
      }
    } catch (e) { Alert.alert("Document unavailable", e instanceof Error ? e.message : "Please try again."); }
  }
  const create: Partial<Record<Section, Action>> = account.role === "Management"
    ? { fees: "fees", calendar: "event", teachers: "teacher", students: "student", classes: "class",
      attendance: "attendance", notifications: "notice" }
    : account.role === "Teacher" ? { attendance: "attendance", homework: "homework", exams: "exam", leave: "teacherLeave", profile: "profile" }
    : account.role === "IT" ? { attendance: "attendance" } : { leave: "leave" };
  const createAction = create[section];
  const labels: Partial<Record<Action, string>> = { fees: "Issue fee vouchers", event: "Add event", teacher: "Add teacher",
    student: "Admit student", class: "Add class", attendance: "Mark attendance", notice: "Publish notice",
    homework: "Set homework", exam: "Schedule exam", teacherLeave: "Request leave", leave: "Request leave",
    profile: "Update contact details" };
  const home = firstSection(account.role);
  // Sections without a list of their own draw everything in the header.
  const custom = section === "overview" || section === "accounts" || section === "remarks" || section === "timetable";
  const listHeader = <View style={w.headerContent}>
    {section !== home && <BackRow label={account.role === "Parent" ? "Back to overview" : "Back to home"} onPress={() => navigate(home)} />}
    <SectionIntro section={section} title={account.role === "Teacher" && section === "classes" ? "My classes" :
      account.role === "Teacher" && section === "students" ? "My students" : undefined} />
    {account.role === "Parent" && <ChildPicker childrenList={children} selected={activeChild}
      onSelect={id => { setSelected(null); router.setParams({ child: id }); }} />}
    {net.isConnected === false && <View style={w.notice}>
      <Text style={w.noticeText}>Offline · Live changes unavailable</Text>
    </View>}
    {!!school.error && !action && <Text accessibilityRole="alert" style={s.error}>{school.error}</Text>}
    {section === "overview" ? <ParentOverview child={activeChild} data={visible} navigate={navigate} /> :
      section === "accounts" ? <AccountsView /> : section === "remarks" ? <RemarksView onDirtyChange={setRemarksDirty} /> : <>
      {section === "fees" && <FeeSummary data={visible} />}
      {account.role !== "Parent" && <SectionStats section={section} data={visible}
        teacherId={account.role === "Teacher" ? account.person_id || undefined : undefined} />}
      {account.role === "Parent" && section === "notifications" && <FamilyFeed />}
      {account.role === "Teacher" && section === "classes" && account.person_id &&
        <TodayLessons data={visible} teacherId={account.person_id} onOpenClass={id => {
          const row = allRows.find(item => item.id === id);
          if (row) setSelected(row);
        }} />}
      {createAction && (account.role !== "Parent" || activeChild) &&
        <Button icon={createAction === "profile" ? "create-outline" : "add-circle-outline"}
          label={labels[createAction] || "Add"} onPress={() => openAction(createAction)} />}
      {section !== "profile" && <SearchField value={search} onChangeText={setSearch} placeholder="Search this section" />}
      <View style={w.listHeading}><Text accessibilityRole="header" style={s.heading}>{listTitles[section]}</Text>
        <Text style={s.small}>{rows.length} {rows.length === 1 ? "record" : "records"}</Text></View>
      {section === "timetable" && <DayTimetable rows={rows} data={visible} onPress={setSelected} />}
      {section === "timetable" && !rows.length && <EmptyRecords section={section} search={search} onClear={() => setSearch("")} />}
    </>}
  </View>;
  return <SafeAreaView style={s.page} edges={["top", "bottom"]}>
    <WorkspaceHeader account={account} onAccount={() => router.push("/account")} />
    <FlatList ref={list} key={section} data={custom ? [] : rows} keyExtractor={r => r.id}
      contentContainerStyle={w.listContent} keyboardShouldPersistTaps="handled" initialNumToRender={15}
      maxToRenderPerBatch={15} windowSize={7} refreshing={refreshing} onRefresh={() => { void refresh(); }}
      ListHeaderComponent={listHeader}
      ListEmptyComponent={custom ? undefined : <EmptyRecords section={section} search={search} onClear={() => setSearch("")} />}
      renderItem={({ item, index }) => <View style={[w.listItem, index === 0 && w.firstItem, index === rows.length - 1 && w.lastItem]}>
        <RecordRow row={item} section={section} data={visible} last={index === rows.length - 1} onPress={() => setSelected(item)} />
      </View>} />
    <WorkspaceNav role={account.role} tabs={tabs} section={section} navigate={navigate} />
    {(selected || action) && <MobileSheet title={reportId || section === "reports" ? `${selected?.title || "Student"}’s report` : action ? actionTitles[action] : selected?.title || "Details"}
      subtitle={action ? undefined : selected?.subtitle} onClose={() => {
        if (!school.busy) { setAction(null); setSelected(null); setReportId(""); }
      }}>
      {reportId || (section === "reports" && selected) ? <StudentReport key={reportId || selected!.id} id={reportId || selected!.id}
        onBack={reportId ? () => setReportId("") : undefined}
        // Remarks are written in Student reports only; only the School Admin prints.
        editable={section === "reports"} canPrint={account.role === "Management"}
        onEdit={account.role === "Teacher" && section !== "reports" ? () => navigate("reports") : undefined} /> : action ? <ActionSheet key={action + (target || "")} action={action}
        target={target || (action === "leave" ? activeChild?.id : undefined)}
        data={data} account={account} busy={school.busy} error={school.error} onClose={() => setAction(null)} onSave={school.save} /> :
      selected && <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={viewStyles.detailContent}>
        {selected.status && <Pill text={selected.status} />}
        {!!selected.detail && <RecordDetails detail={selected.detail} />}
        {section === "students" && (() => {
          const student = visible.students.find(s => s.id === selected.id);
          return student ? <StudentIdCard student={student} className={visible.classes.find(c => c.id === student.classId)?.name || "Class"} /> : null;
        })()}
        {section === "approvals" && selected.status === "Pending" && ["Management", "IT"].includes(account.role) &&
          <><Button label="Approve" icon="checkmark-outline" onPress={() => openAction("approve", selected.id)} />
            <Button secondary label="Decline" onPress={() => openAction("decline", selected.id)} /></>}
        {section === "fees" && account.role === "Management" && data.fees.some(f => f.id === selected.id && balance(f) > 0) &&
          <Button label="Record payment" onPress={() => openAction("payment", selected.id)} />}
        {(section === "fees" || section === "results") && <>
          <Button secondary icon="print-outline" label="Print" onPress={() => { void document("print", selected); }} />
          <Button secondary icon="download-outline" label={Platform.OS === "android" ? "Download PDF" : "Save or share PDF"}
            onPress={() => { void document("save", selected); }} /></>}
        {["Management", "IT"].includes(account.role) && section === "teachers" &&
          <Button label="Edit teacher" onPress={() => openAction("editTeacher", selected.id)} />}
        {["Management", "IT"].includes(account.role) && section === "students" &&
          <Button label="Edit student" onPress={() => openAction("editStudent", selected.id)} />}
        {["Management", "Teacher"].includes(account.role) && section === "students" &&
          <Button secondary icon="document-text-outline" label={`View ${selected.title}’s report`} onPress={() => setReportId(selected.id)} />}
        {account.role === "Management" && section === "classes" && <>
          <Button label="Edit class" onPress={() => openAction("editClass", selected.id)} />
          <Button secondary label="Add subject" onPress={() => openAction("subject", selected.id)} />
          {data.subjects.filter(x => x.classId === selected.id).map(x =>
            <Button key={x.id} secondary label={"Edit subject · " + x.name} onPress={() => openAction("editSubject", x.id)} />)}
          <Button secondary label="Add timetable lesson" onPress={() => openAction("lesson", selected.id)} />
          {data.academic.lessons.filter(x => x.classId === selected.id).map(x =>
            <Button key={x.id} secondary label={"Edit lesson · " + x.subject + " · " + x.start}
              onPress={() => openAction("editLesson", x.id)} />)}</>}
        {account.role === "Teacher" && section === "profile" &&
          <Button label="Update contact details" onPress={() => openAction("profile")} />}
        {account.role === "Teacher" && section === "homework" && data.academic.submissions
          .filter(x => x.homeworkId === selected.id && data.academic.homework.some(h => h.id === x.homeworkId && h.teacherId === account.person_id))
          .map(x => <Button key={x.id} secondary label={"Review " + (data.students.find(st => st.id === x.studentId)?.name || "response")}
            onPress={() => openAction("grade", x.id)} />)}
        {account.role === "Teacher" && section === "exams" && selected.status === "Draft" &&
          data.academic.exams.some(e => e.id === selected.id && (e.teacherId === account.person_id || e.createdBy === account.person_id)) && <>
            <Button label="Enter or import marks" onPress={() => openAction("examMarks", selected.id)} />
            <Button secondary label="Publish results" onPress={() => openAction("publishExam", selected.id)} /></>}
      </ScrollView>}
    </MobileSheet>}
  </SafeAreaView>;
}
const w = StyleSheet.create({
  listContent: { paddingHorizontal: space.page, paddingBottom: space.xxl },
  headerContent: { paddingTop: space.page, gap: space.lg, marginBottom: space.md },
  listHeading: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 8 },
  listItem: { backgroundColor: C.surface, borderLeftWidth: 1, borderRightWidth: 1, borderColor: C.line },
  firstItem: { borderTopWidth: 1, borderTopLeftRadius: 18, borderTopRightRadius: 18 },
  lastItem: { borderBottomWidth: 1, borderBottomLeftRadius: 18, borderBottomRightRadius: 18 },
  notice: { backgroundColor: C.amberSoft, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 9 },
  noticeText: { color: C.amber, fontSize: 13, fontWeight: "700" },
});
