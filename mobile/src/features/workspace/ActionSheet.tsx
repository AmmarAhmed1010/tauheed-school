import React, { useState } from "react";
import { Modal, Pressable, ScrollView, Text, View } from "react-native";
import { Account, balance, localDay, SchoolData } from "../../types/school";
import { Button, Field, s } from "../../ui/kit";
import { colors as C } from "../../ui/theme";
import { Action, mutate, Values } from "./mutations";

type Option = { id: string; name: string };
type Input = { key: string; label: string; options?: Option[]; optional?: boolean; multiline?: boolean; numeric?: boolean };
const titles: Record<Action, string> = {
  attendance: "Mark attendance", approve: "Approve request", decline: "Decline request", payment: "Record payment",
  notice: "Publish notice", event: "Add calendar event", leave: "Request student leave",
  teacher: "Add teacher", student: "Add student", class: "Add class", campus: "Add campus",
  fees: "Issue fee vouchers", teacherLeave: "Request leave"
};
const options = (names: string[]) => names.map(name => ({ id: name, name }));
function fields(action: Action, d: SchoolData): Input[] {
  const campuses = d.branches.filter(b => b.active);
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
    case "leave": return [{ key: "studentId", label: "Child", options: d.students },
      { key: "from", label: "From date" }, { key: "to", label: "To date" }, { key: "reason", label: "Reason", multiline: true }];
    case "teacherLeave": return [{ key: "from", label: "From date" }, { key: "to", label: "To date" },
      { key: "reason", label: "Reason", multiline: true }];
    case "campus": return [{ key: "name", label: "Campus name" }, { key: "address", label: "Address" }];
    case "fees": return [{ key: "classId", label: "Class", options: classes }, { key: "month", label: "Month (YYYY-MM)" },
      { key: "amount", label: "Fee per student (PKR)", numeric: true }];
    case "teacher": return [{ key: "name", label: "Name" }, { key: "subject", label: "Subject" },
      { key: "branchId", label: "Campus", options: campuses }, { key: "email", label: "Email", optional: true },
      { key: "phone", label: "Phone", optional: true }];
    case "student": return [{ key: "name", label: "Name" }, { key: "classId", label: "Class", options: classes },
      { key: "roll", label: "Roll number" }, { key: "guardian", label: "Guardian name" }, { key: "phone", label: "Guardian phone" }];
    case "class": return [{ key: "name", label: "Class name" }, { key: "branchId", label: "Campus", options: campuses },
      { key: "teacherId", label: "Teacher", options: d.teachers, optional: true }];
  }
}
export function ActionSheet({ action, target, data, account, busy, error, onClose, onSave }: {
  action: Action; target?: string; data: SchoolData; account: Account; busy: boolean; error: string;
  onClose: () => void; onSave: (data: SchoolData) => Promise<boolean>;
}) {
  const [values, setValues] = useState<Values>(() => {
    const day = localDay();
    const defaults: Values = { id: target || "", date: day, month: day.slice(0, 7), from: day, to: day, time: "09:00", audience: "Whole school" };
    if (action === "payment") defaults.amount = String(balance(data.fees.find(f => f.id === target) || { id: "", studentId: "", month: "", amount: 0, payments: [] }));
    if (action === "attendance") {
      defaults.classId = data.classes[0]?.id || "";
      const reg = data.registers.find(r => r.classId === defaults.classId && r.date === day);
      data.students.filter(s => s.classId === defaults.classId && s.status === "Active")
        .forEach(s => { defaults[s.id] = reg?.marks[s.id] || "Present"; });
    }
    return defaults;
  });
  const [localError, setLocalError] = useState("");
  function change(key: string, value: string) {
    setValues(old => {
      const next = { ...old, [key]: value };
      if (action === "attendance" && (key === "classId" || key === "date")) {
        const reg = data.registers.find(r => r.classId === next.classId && r.date === next.date);
        data.students.filter(s => s.classId === next.classId && s.status === "Active")
          .forEach(s => { next[s.id] = reg?.marks[s.id] || "Present"; });
      }
      return next;
    });
  }
  async function submit() {
    try {
      const next = mutate(data, account, action, values);
      setLocalError("");
      if (await onSave(next)) onClose();
    } catch (e) { setLocalError(e instanceof Error ? e.message : "Check the form."); }
  }
  function choices(key: string, list: Option[]) {
    return <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 7 }}>
      {list.map(o => <Pressable key={o.id} accessibilityRole="button" onPress={() => change(key, o.id)}
        style={{ padding: 10, borderRadius: 10, backgroundColor: values[key] === o.id ? C.primary : C.soft }}>
        <Text style={{ color: values[key] === o.id ? "white" : C.primary, fontWeight: "600" }}>{o.name}</Text>
      </Pressable>)}
    </View>;
  }
  return <Modal visible animationType="slide" onRequestClose={onClose} transparent>
    <View style={{ flex: 1, backgroundColor: "#22243A66", justifyContent: "flex-end" }}>
      <View style={{ maxHeight: "92%", backgroundColor: C.background, borderTopLeftRadius: 24, borderTopRightRadius: 24 }}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.content}>
          <Text style={s.heading}>{titles[action]}</Text>
          {fields(action, data).map(f => <View key={f.key} style={{ gap: 6 }}>
            {f.options ? <><Text style={s.label}>{f.label}</Text>
              {f.options.length ? choices(f.key, f.options) : <Text style={s.small}>No options available.</Text>}</>
              : <Field label={f.label + (f.optional ? " (optional)" : "")} value={values[f.key] || ""}
                  onChangeText={text => change(f.key, text)} multiline={f.multiline} keyboardType={f.numeric ? "decimal-pad" : "default"} />}
          </View>)}
          {action === "attendance" && data.students.filter(s => s.classId === values.classId && s.status === "Active").map(student =>
            <View key={student.id} style={s.card}><Text style={s.label}>{student.name}</Text>
              {choices(student.id, options(["Present", "Late", "Absent", "Excused"]))}</View>)}
          {!!(localError || error) && <Text style={s.error}>{localError || error}</Text>}
          <Button label={busy ? "Saving…" : "Save"} disabled={busy} onPress={() => { void submit(); }} />
          <Button secondary label="Cancel" disabled={busy} onPress={onClose} />
        </ScrollView>
      </View>
    </View>
  </Modal>;
}
