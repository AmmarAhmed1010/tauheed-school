import React, { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { File } from "expo-file-system";
import { Account, balance, localDay, SchoolData } from "../../types/school";
import { Button, ChoiceTabs, Field, Icon, SearchField, s } from "../../ui/kit";
import { colors as C } from "../../ui/theme";
import { useSchool } from "../../state/SchoolProvider";
import { defaultPassword, formatPhone, phoneHint, typePhone } from "../../services/phone";
import type { LoginNotice } from "../../services/api";
import { Action, mutate, Values } from "./mutations";
import { StudentIdCard } from "./StudentIdCard";
import * as api from "../../services/api";

type Option = { id: string; name: string };
type Input = { key: string; label: string; options?: Option[]; optional?: boolean; multiline?: boolean; numeric?: boolean; phone?: boolean;
  password?: string; note?: string };
export const actionTitles: Record<Action, string> = {
  attendance: "Mark attendance", approve: "Approve request", decline: "Decline request", payment: "Record payment",
  notice: "Publish notice", event: "Add calendar event", leave: "Request student leave",
  teacher: "Add teacher", student: "Add student", class: "Add class",
  fees: "Issue fee vouchers", teacherLeave: "Request leave", editTeacher: "Edit teacher",
  editStudent: "Edit student", editClass: "Edit class", subject: "Add subject", lesson: "Add timetable lesson",
  homework: "Set homework", grade: "Review response", exam: "Schedule exam",
  examMarks: "Enter or import marks", publishExam: "Publish results", profile: "Update contact details",
  editSubject: "Edit subject", editLesson: "Edit timetable lesson"
};
const options = (names: string[]) => names.map(name => ({ id: name, name }));
function fields(action: Action, d: SchoolData, values: Values): Input[] {
  const classes = d.classes;
  switch (action) {
    case "attendance": return [{ key: "classId", label: "Class", options: classes }, { key: "date", label: "Date" }];
    case "approve": case "decline": return [{ key: "note", label: "Decision note", optional: action === "approve", multiline: true }];
    case "payment": return [{ key: "amount", label: "Amount (PKR)", numeric: true }, { key: "date", label: "Payment date" },
      { key: "reference", label: "Receipt or payment method" }];
    case "notice": return [{ key: "title", label: "Title" }, { key: "content", label: "Notice", multiline: true },
      { key: "audience", label: "Audience", options: options(["All families", "All students", "All staff", "Whole school"]) }];
    case "event": return [{ key: "title", label: "Event title" }, { key: "date", label: "Date" },
      { key: "time", label: "Time (HH:MM)" }, { key: "location", label: "Location" }, { key: "note", label: "Notes", optional: true }];
    case "leave": return [{ key: "from", label: "From date" }, { key: "to", label: "To date" }, { key: "reason", label: "Reason", multiline: true }];
    case "teacherLeave": return [{ key: "from", label: "From date" }, { key: "to", label: "To date" },
      { key: "reason", label: "Reason", multiline: true }];
    // Each student's own monthly fee is used, so there is no amount to type.
    case "fees": return [{ key: "classId", label: "Class", options: classes }, { key: "month", label: "Month (YYYY-MM)" }];
    case "teacher": return [{ key: "name", label: "Name" }, { key: "subject", label: "Subject" },
      { key: "phone", label: "Mobile number (login)", phone: true, note: "The teacher signs in with this number." },
      { key: "loginPassword", label: "Login password", optional: true, password: defaultPassword(values.name || ""),
        note: "Leave empty to use the name followed by 1234." },
      { key: "email", label: "Email", optional: true }];
    case "student": return [{ key: "name", label: "Name" }, { key: "classId", label: "Class", options: classes },
      { key: "roll", label: "Roll number" }, { key: "guardian", label: "Parent/Guardian name" },
      { key: "phone", label: "Parent/Guardian number", phone: true, note: "The parent signs in with this number. Brothers and sisters share one login." },
      { key: "parentPassword", label: "Parent login password", optional: true, password: defaultPassword(values.guardian || ""),
        note: "Leave empty to use the parent's name followed by 1234." }];
    case "class": return [{ key: "name", label: "Class name" },
      { key: "teacherId", label: "Teacher", options: d.teachers, optional: true }];
    case "editTeacher": return [{ key: "name", label: "Name" }, { key: "subject", label: "Subject" },
      { key: "phone", label: "Mobile number (login)", phone: true }, { key: "email", label: "Email", optional: true },
      { key: "status", label: "Status", options: options(["Active", "On leave", "Inactive"]) }];
    case "editStudent": return [{ key: "name", label: "Name" }, { key: "classId", label: "Class", options: classes },
      { key: "roll", label: "Roll number" }, { key: "guardian", label: "Parent/Guardian name" },
      { key: "phone", label: "Parent/Guardian number", phone: true },
      { key: "status", label: "Status", options: options(["Active", "Inactive"]) }];
    case "editClass": return [{ key: "name", label: "Class name" }, { key: "teacherId", label: "Assigned teacher", options: d.teachers, optional: true }];
    case "subject": case "editSubject": return [...(action === "subject" ? [{ key: "classId", label: "Class", options: classes }] : []), { key: "name", label: "Subject name" },
      { key: "teacherId", label: "Teacher", options: d.teachers }, { key: "books", label: "Books", optional: true }];
    case "lesson": case "editLesson": return [{ key: "classId", label: "Class", options: classes }, { key: "teacherId", label: "Teacher", options: d.teachers },
      { key: "subject", label: "Subject" }, { key: "weekday", label: "Weekday (1–7)", numeric: true },
      { key: "start", label: "Start (HH:MM)" }, { key: "end", label: "End (HH:MM)" }, { key: "room", label: "Room" }];
    case "homework": return [{ key: "classId", label: "Class", options: classes }, { key: "title", label: "Title" },
      { key: "subject", label: "Subject" }, { key: "date", label: "Due date" }, { key: "maxMarks", label: "Maximum marks", numeric: true },
      { key: "instructions", label: "Instructions", multiline: true }];
    case "exam": return [{ key: "classId", label: "Class", options: classes }, { key: "subjectId", label: "Subject",
      options: d.subjects.filter(s => s.classId === values.classId) },
      { key: "title", label: "Exam title" }, { key: "date", label: "Exam date" }, { key: "location", label: "Location" },
      { key: "maxMarks", label: "Maximum marks", numeric: true }];
    case "grade": return [{ key: "score", label: "Marks", numeric: true }, { key: "feedback", label: "Feedback", multiline: true }];
    case "examMarks": return [{ key: "marks", label: "One row per student: roll or ID, score, feedback", multiline: true }];
    case "publishExam": return [];
    case "profile": return [{ key: "email", label: "Email", optional: true }, { key: "phone", label: "Mobile number", phone: true }];
  }
}
export function ActionSheet({ action, target, data, account, busy, error, onClose, onSave }: {
  action: Action; target?: string; data: SchoolData; account: Account; busy: boolean; error: string;
  onClose: () => void; onSave: (data: SchoolData, loginPasswords?: Record<string, string>) => Promise<boolean>;
}) {
  const school = useSchool();
  const [made, setMade] = useState<LoginNotice[] | null>(null);
  const [feesBusy, setFeesBusy] = useState(false);
  // A teacher or a changed number may come back with a login to pass on.
  const [saved, setSaved] = useState(false);
  const loginsAfterSave = saved ? school.logins.length : -1;
  useEffect(() => { if (loginsAfterSave === 0) onClose(); }, [loginsAfterSave, onClose]);
  const [values, setValues] = useState<Values>(() => {
    const day = localDay();
    const defaults: Values = { id: target || "", date: day, month: day.slice(0, 7), from: day, to: day, time: "09:00", audience: "Whole school" };
    if (action === "teacher" || action === "class") defaults.branchId = data.branches.find(b => b.active)?.id || "";
    if (action === "payment") defaults.amount = String(balance(data.fees.find(f => f.id === target) || { id: "", studentId: "", month: "", amount: 0, payments: [] }));
    if (action === "editTeacher") {
      const item = data.teachers.find(t => t.id === target);
      if (item) Object.assign(defaults, item, { phone: formatPhone(item.phone) });
    }
    if (action === "editStudent") {
      const item = data.students.find(s => s.id === target);
      if (item) Object.assign(defaults, item, { phone: formatPhone(item.phone) });
    }
    if (action === "editClass") {
      const item = data.classes.find(c => c.id === target);
      if (item) Object.assign(defaults, item);
    }
    if (action === "editSubject") {
      const item = data.subjects.find(s => s.id === target);
      if (item) Object.assign(defaults, item);
    }
    if (action === "editLesson") {
      const item = data.academic.lessons.find(l => l.id === target);
      if (item) Object.assign(defaults, item, { weekday: String(item.weekday) });
    }
    if (action === "profile") {
      const item = data.teachers.find(t => t.id === account.person_id);
      if (item) { defaults.email = item.email; defaults.phone = formatPhone(item.phone); }
    }
    if (action === "subject" || action === "lesson") defaults.classId = target || data.classes[0]?.id || "";
    if (action === "leave") defaults.studentId = target || data.students[0]?.id || "";
    if (action === "attendance") {
      defaults.classId = data.classes[0]?.id || "";
      const reg = data.registers.find(r => r.classId === defaults.classId && r.date === day);
      data.students.filter(s => s.classId === defaults.classId && s.status === "Active")
        .forEach(s => { defaults[s.id] = reg?.marks[s.id] || "Present"; });
    }
    return defaults;
  });
  const [localError, setLocalError] = useState("");
  const [createdStudent, setCreatedStudent] = useState<SchoolData["students"][number] | null>(null);
  function change(key: string, value: string) {
    setValues(old => {
      const next = { ...old, [key]: value };
      if (action === "exam" && key === "classId") next.subjectId = "";
      if (action === "attendance" && (key === "classId" || key === "date")) {
        const reg = data.registers.find(r => r.classId === next.classId && r.date === next.date);
        data.students.filter(s => s.classId === next.classId && s.status === "Active")
          .forEach(s => { next[s.id] = reg?.marks[s.id] || "Present"; });
      }
      return next;
    });
  }
  // Vouchers come from the records service, which knows each student's monthly fee.
  async function generateFees() {
    const classId = values.classId || "", month = (values.month || "").trim();
    if (!classId || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) { setLocalError("Choose a class and a month (YYYY-MM)."); return; }
    setFeesBusy(true); setLocalError("");
    try {
      const result = await school.withToken(token => api.command<{ created?: number; missingFee?: number }>(token,
        { revision: school.snapshot?.revision || 0, action: "fees.generate", input: { classId, month } }));
      await school.reload();
      const created = result.created || 0, missing = result.missingFee || 0;
      setMade([{ message: (created ? `${created} voucher${created === 1 ? "" : "s"} issued for ${month}.` : "Every student in this class already has a voucher for this month.") +
        (missing ? ` ${missing} student${missing === 1 ? " has" : "s have"} no monthly fee set, so no voucher was made for them.` : "") }]);
    } catch (e) { setLocalError(e instanceof Error ? e.message : "Could not issue vouchers."); }
    finally { setFeesBusy(false); }
  }
  async function submit() {
    if (action === "fees") { await generateFees(); return; }
    try {
      const next = mutate(data, account, action, values);
      setLocalError("");
      const added = action === "student" ? next.students.find(s => !data.students.some(old => old.id === s.id))
        : action === "teacher" ? next.teachers.find(t => !data.teachers.some(old => old.id === t.id)) : undefined;
      const password = (action === "student" ? values.parentPassword : values.loginPassword || "")?.trim() || "";
      if (password && password.length < 6) { setLocalError("Passwords need at least 6 characters."); return; }
      if (await onSave(next, added && password ? { [added.id]: password } : undefined)) {
        if (action === "student") setCreatedStudent(next.students.find(s => !data.students.some(old => old.id === s.id)) || null);
        else if (["teacher", "editTeacher", "editStudent"].includes(action)) setSaved(true);
        else onClose();
      }
    } catch (e) { setLocalError(e instanceof Error ? e.message : "Check the form."); }
  }
  async function importMarks() {
    try {
      const picked = await File.pickFileAsync({ mimeTypes: ["text/csv", "text/plain", "application/vnd.ms-excel"] });
      if (picked.canceled) return;
      if (picked.result.size > 262144) throw new Error("Choose a CSV smaller than 256 KB.");
      const lines = (await picked.result.text()).replace(/^\uFEFF/, "").split(/\r?\n/).filter(line => line.trim());
      if (/^(roll|studentId|student_id),\s*score/i.test(lines[0] || "")) lines.shift();
      const marks = lines.join("\n");
      mutate(data, account, "examMarks", { ...values, marks });
      change("marks", marks);
      setLocalError("");
    } catch (e) { setLocalError(e instanceof Error ? e.message : "Could not import marks."); }
  }
  const saveLabel = action === "attendance" ? "Save attendance" :
    action === "publishExam" ? "Publish results" :
    action === "approve" ? "Approve request" : action === "decline" ? "Decline request" :
    action.startsWith("edit") || action === "profile" ? "Save changes" : actionTitles[action];
  const done = () => { school.clearLogins(); onClose(); };
  if (createdStudent) return <ScrollView contentContainerStyle={form.content}>
    <Text style={s.subtitle}>Student admitted. The ID card is ready.</Text>
    <LoginCards items={school.logins} />
    <StudentIdCard student={createdStudent} className={data.classes.find(c => c.id === createdStudent.classId)?.name || "Class"} />
    <Button label="Done" onPress={done} />
  </ScrollView>;
  const results = made || (saved ? school.logins : []);
  if (results.length) return <ScrollView contentContainerStyle={form.content}>
    <LoginCards items={results} /><Button label="Done" onPress={done} />
  </ScrollView>;
  return <>
    <ScrollView keyboardShouldPersistTaps="handled" nestedScrollEnabled contentContainerStyle={form.content}>
      {action === "leave" && <View style={form.context}>
        <Icon name="person-outline" size={20} /><Text style={s.label}>{data.students.find(s => s.id === values.studentId)?.name || "No child linked"}</Text>
      </View>}
      {action === "examMarks" && <>
        <Text style={s.subtitle}>Import a CSV with roll or student ID, score, and optional feedback. Review the rows before saving.</Text>
        <Button secondary icon="document-attach-outline" label="Choose CSV file" onPress={() => { void importMarks(); }} />
      </>}
      {fields(action, data, values).map(f => f.options ?
        <OptionPicker key={f.key} label={f.label} options={f.options} value={values[f.key] || ""}
          optional={f.optional} onChange={value => change(f.key, value)} /> :
        <View key={f.key} style={{ gap: 6 }}>
          <Field label={f.label + (f.optional ? " (optional)" : "")} value={values[f.key] || ""}
            onChangeText={text => change(f.key, f.phone ? typePhone(text) : text)} multiline={f.multiline}
            autoCapitalize={f.key === "email" || f.password !== undefined ? "none" : "sentences"} autoCorrect={f.password === undefined}
            keyboardType={f.phone ? "phone-pad" : f.numeric ? "decimal-pad" : f.key === "email" ? "email-address" : "default"}
            placeholder={f.phone ? phoneHint : f.password !== undefined ? f.password : f.label.toLowerCase().includes("date") ? "YYYY-MM-DD" : undefined} />
          {!!f.note && <Text style={s.small}>{f.note}</Text>}
        </View>)}
      {action === "attendance" && data.students.filter(s => s.classId === values.classId && s.status === "Active").map(student =>
        <View key={student.id} style={form.markRow}>
          <Text style={s.label}>{student.name}</Text>
          <View style={form.marks}>{options(["Present", "Late", "Absent", "Excused"]).map(mark =>
            <Pressable key={mark.id} accessibilityRole="button" accessibilityState={{ selected: values[student.id] === mark.id }}
              onPress={() => change(student.id, mark.id)} style={({ pressed }) => [
                form.mark, values[student.id] === mark.id && form.markSelected, pressed && s.pressed]}>
              <Text style={[form.markText, values[student.id] === mark.id && { color: "white" }]}>{mark.name}</Text>
            </Pressable>)}</View>
        </View>)}
      {!!(localError || error) && <Text accessibilityRole="alert" style={s.error}>{localError || error}</Text>}
      {action === "publishExam" && <Text style={s.subtitle}>Publish this result card after all active students have marks. Published results are visible to parents.</Text>}
    </ScrollView>
    <View style={form.footer}>
      <Button label={saveLabel} busy={busy || feesBusy} onPress={() => { void submit(); }} />
    </View>
  </>;
}

function OptionPicker({ label, options, value, optional, onChange }: {
  label: string; options: Option[]; value: string; optional?: boolean; onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const selected = options.find(o => o.id === value);
  // A few choices (most schools' classes) are quicker as tabs than a dropdown.
  if (options.length && options.length <= 8 && options.every(o => o.name.length <= 28))
    return <ChoiceTabs label={label + (optional ? " (optional)" : "")} value={value}
      options={optional ? [{ id: "", name: "None" }, ...options] : options} onChange={onChange} />;
  const matches = options.filter(o => o.name.toLowerCase().includes(query.trim().toLowerCase()));
  function choose(id: string) { onChange(id); setOpen(false); setQuery(""); }
  return <View style={s.field}>
    <Text style={s.label}>{label}{optional ? " (optional)" : ""}</Text>
    <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)}
      style={({ pressed }) => [form.select, pressed && s.pressed]}>
      <Text style={[s.subtitle, { flex: 1, color: selected ? C.ink : C.muted }]}>{selected?.name || "Select " + label.toLowerCase()}</Text>
      <Icon name={open ? "chevron-up" : "chevron-down"} size={20} color={C.muted} />
    </Pressable>
    {open && <View style={form.options}>
      {options.length > 6 && <SearchField value={query} onChangeText={setQuery} placeholder={"Search " + label.toLowerCase()} />}
      <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled" style={{ maxHeight: 220 }}>
        {optional && !!value && <Pressable accessibilityRole="button" onPress={() => choose("")} style={form.option}>
          <Text style={s.subtitle}>Clear selection</Text></Pressable>}
        {matches.map(option => <Pressable key={option.id} accessibilityRole="button"
          accessibilityState={{ selected: value === option.id }} onPress={() => choose(option.id)} style={form.option}>
          <Text style={[s.subtitle, { flex: 1, color: C.ink }]}>{option.name}</Text>
          {value === option.id && <Icon name="checkmark-circle" size={20} />}
        </Pressable>)}
        {!matches.length && <Text style={[s.small, { padding: 12 }]}>No matching options.</Text>}
      </ScrollView>
    </View>}
  </View>;
}
function LoginCards({ items }: { items: LoginNotice[] }) {
  return <>{items.map((item, index) => <View key={index} style={form.login} accessibilityLiveRegion="polite">
    <View style={s.row}><Icon name="key-outline" size={20} /><Text style={[s.label, { flex: 1 }]}>
      {item.created ? "Login created" : item.linked ? "Linked to an existing login" : "Login"}</Text></View>
    {item.display ? <>
      <Text selectable style={s.subtitle}>Mobile number: <Text style={s.label}>{item.display}</Text></Text>
      {!!item.password && <Text selectable style={s.subtitle}>Password: <Text style={s.label}>{item.password}</Text></Text>}
      <Text style={s.small}>Share these with the account holder. They can be seen again under Accounts.</Text>
    </> : <Text style={s.subtitle}>{item.message}</Text>}
  </View>)}</>;
}
const form = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingVertical: 18, gap: 16 },
  footer: { paddingHorizontal: 20, paddingTop: 12, borderTopWidth: 1, borderColor: C.line },
  context: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: C.soft, padding: 12, borderRadius: 12 },
  select: { minHeight: 50, flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: C.surface,
    borderWidth: 1, borderColor: C.line, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10 },
  options: { gap: 8, backgroundColor: C.background, borderRadius: 12, padding: 8 },
  option: { minHeight: 48, paddingHorizontal: 10, paddingVertical: 8, flexDirection: "row", alignItems: "center",
    borderBottomWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  markRow: { gap: 8, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  marks: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  mark: { minHeight: 48, paddingHorizontal: 10, justifyContent: "center", borderRadius: 12, backgroundColor: C.soft },
  markSelected: { backgroundColor: C.primary },
  markText: { fontSize: 13, fontWeight: "700", color: C.deep },
  login: { gap: 6, backgroundColor: C.soft, borderRadius: 14, padding: 14 },
});
