import React, { useState } from "react";
import { ActivityIndicator, Alert, Modal, Pressable, ScrollView, Text, View, useWindowDimensions } from "react-native";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNetInfo } from "@react-native-community/netinfo";
import { useSchool } from "../../state/SchoolProvider";
import { roleName, balance } from "../../types/school";
import { Brand, Button, Field, Icon, Pill, s } from "../../ui/kit";
import { colors as C, IconName } from "../../ui/theme";
import { available, Section } from "../../features/workspace/sections";
import { Row, rowsFor } from "../../features/workspace/records";
import { Action } from "../../features/workspace/mutations";
import { ActionSheet } from "../../features/workspace/ActionSheet";

const go = (section: Section) => router.replace({ pathname: "/workspace/[section]", params: { section } });
const nav: { id: Section; label: string; icon: IconName }[] = [
  { id: "home", label: "Home", icon: "home-outline" },
  { id: "attendance", label: "Attendance", icon: "checkmark-done-outline" },
  { id: "notices", label: "Notices", icon: "megaphone-outline" },
  { id: "more", label: "More", icon: "grid-outline" }
];
export default function Workspace() {
  const school = useSchool();
  const params = useLocalSearchParams<{ section: string }>();
  const net = useNetInfo();
  const { width } = useWindowDimensions();
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Row | null>(null);
  const [action, setAction] = useState<Action | null>(null);
  const [target, setTarget] = useState<string | undefined>();
  if (!school.ready) return <View style={[s.page, { justifyContent: "center" }]}><ActivityIndicator color={C.primary} /></View>;
  if (!school.account || !school.snapshot) return <Redirect href="/" />;
  const { account, snapshot: { data } } = school;
  const modules = available(account.role);
  const section = params.section as Section;
  const current = modules.find(m => m.id === section);
  if (!current && section !== "home" && section !== "more") return <Redirect href="/workspace/home" />;
  const rows = current ? rowsFor(section, data).filter(r =>
    `${r.title} ${r.subtitle} ${r.status || ""}`.toLowerCase().includes(search.toLowerCase())) : [];
  const visibleNav = nav.filter(n => n.id === "home" || n.id === "more" || modules.some(m => m.id === n.id));
  const activeNav = visibleNav.some(n => n.id === section) ? section : "more";
  function navigate(next: Section) { setSearch(""); setSelected(null); setAction(null); go(next); }
  function openAction(next: Action, id?: string) { setSelected(null); setTarget(id); setAction(next); }
  function signOut() {
    Alert.alert("Sign out?", school.demo ? "Your offline demo changes stay on this device." : "Your session will be removed from this device.",
      [{ text: "Cancel", style: "cancel" }, { text: "Sign out", onPress: () => { void school.signOut().then(() => router.replace("/")); } }]);
  }
  const create: Partial<Record<Section, Action>> = account.role === "Management"
    ? { campuses: "campus", calendar: "event", teachers: "teacher", students: "student", classes: "class", attendance: "attendance", notices: "notice", fees: "fees" }
    : account.role === "Teacher" ? { attendance: "attendance", approvals: "teacherLeave" }
    : account.role === "IT" ? { attendance: "attendance" }
    : account.role === "Parent" ? { approvals: "leave" } : {};
  const createAction = create[section];
  const tiles = <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
    {modules.map(m => <Pressable key={m.id} accessibilityRole="button" onPress={() => navigate(m.id)}
      style={[s.card, { width: width > 600 ? "31%" : "47.8%", minHeight: 112, justifyContent: "space-between" }]}>
      <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: C.soft, alignItems: "center", justifyContent: "center" }}>
        <Icon name={m.icon} /></View>
      <View style={[s.row, { justifyContent: "space-between", gap: 2 }]}>
        <Text style={[s.label, { flex: 1 }]}>{m.id === "approvals" && account.role === "Parent" ? "My requests" : m.label}</Text>
        <Icon name="chevron-forward" size={16} color={C.muted} />
      </View>
    </Pressable>)}
  </View>;
  return <SafeAreaView style={s.page} edges={["top", "bottom"]}>
    <View style={[s.row, { paddingHorizontal: 18, paddingVertical: 12, justifyContent: "space-between", backgroundColor: C.surface }]}>
      <Brand />
      <View style={s.row}>
        {!school.demo && <Pressable accessibilityLabel="Refresh records" onPress={() => { void school.reload(); }} disabled={school.busy}>
          <Icon name="refresh-outline" /></Pressable>}
        <Pressable accessibilityLabel="Sign out" onPress={signOut}><Icon name="log-out-outline" color={C.muted} /></Pressable>
      </View>
    </View>
    <ScrollView key={section} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      {(school.demo || net.isConnected === false) && <View style={[s.pill, { backgroundColor: C.amberSoft }]}>
        <Text style={{ color: C.amber, fontWeight: "700", fontSize: 12 }}>
          {school.demo ? "OFFLINE DEMO · Fictional data" : "OFFLINE · Live changes unavailable"}</Text></View>}
      {!!school.error && !action && <Text style={s.error}>{school.error}</Text>}
      {section === "home" ? <>
        <View style={{ backgroundColor: C.primary, borderRadius: 22, padding: 22, gap: 8 }}>
          <Text style={{ color: "#DDD9FF", fontSize: 11, fontWeight: "800", letterSpacing: 1.4 }}>SCHOOL WORKSPACE</Text>
          <Text style={{ color: "white", fontSize: 27, fontWeight: "800" }}>Welcome back</Text>
          <Text style={{ color: "#E5E2FF", fontSize: 15 }}>{roleName(account.role)} workspace</Text>
        </View>
        <View style={{ flexDirection: "row", gap: 9 }}>
          {[["Students", data.students.length], ["Classes", data.classes.length],
            ["Pending", data.requests.filter(r => r.status === "Pending").length]].map(([label, count]) =>
            <View key={label} style={[s.card, { flex: 1, padding: 12 }]}>
              <Text style={{ color: C.primary, fontWeight: "800", fontSize: 23 }}>{count}</Text><Text style={s.small}>{label}</Text>
            </View>)}
        </View>
        <Text style={s.heading}>Workspace tools</Text>{tiles}
      </> : section === "more" ? <><Text style={s.title}>Workspace tools</Text>{tiles}</> : <>
        <Text style={s.title}>{section === "approvals" && account.role === "Parent" ? "My requests" : current?.label}</Text>
        {createAction && <Button label={{
          event: "Add event", teacher: "Add teacher", student: "Add student", class: "Add class",
          attendance: "Mark attendance", notice: "Publish notice", leave: "Request leave",
          approve: "Approve", decline: "Decline", payment: "Record payment", campus: "Add campus",
          fees: "Issue fee vouchers", teacherLeave: "Request leave"
        }[createAction]} onPress={() => openAction(createAction)} />}
        <Field label="Search" placeholder="Search records" value={search} onChangeText={setSearch} />
        <Text style={s.small}>{rows.length} {rows.length === 1 ? "record" : "records"}</Text>
        {!rows.length && <View style={s.card}><Text style={s.subtitle}>No records to show yet.</Text></View>}
        {rows.map(row => <Pressable key={row.id} style={s.card} accessibilityRole="button" onPress={() => setSelected(row)}>
          <View style={[s.row, { justifyContent: "space-between" }]}><Text style={[s.label, { flex: 1, fontSize: 16 }]}>{row.title}</Text>
            <Icon name="chevron-forward" size={17} color={C.muted} /></View>
          <Text style={s.small}>{row.subtitle}</Text>{row.status && <Pill text={row.status} />}
        </Pressable>)}
      </>}
    </ScrollView>
    <View style={{ flexDirection: "row", backgroundColor: C.surface, borderTopWidth: 1, borderColor: C.line, paddingVertical: 8 }}>
      {visibleNav.map(n => <Pressable key={n.id} accessibilityRole="button" accessibilityState={{ selected: n.id === activeNav }}
        onPress={() => navigate(n.id)} style={{ flex: 1, alignItems: "center", gap: 3 }}>
        <Icon name={n.icon} color={n.id === activeNav ? C.primary : C.muted} />
        <Text style={{ fontSize: 11, fontWeight: n.id === activeNav ? "800" : "500", color: n.id === activeNav ? C.primary : C.muted }}>{n.label}</Text>
      </Pressable>)}
    </View>
    <Modal visible={!!selected} transparent animationType="slide" onRequestClose={() => setSelected(null)}>
      <View style={{ flex: 1, backgroundColor: "#22243A66", justifyContent: "flex-end" }}>
        <View style={{ backgroundColor: C.background, borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: "85%" }}>
          <ScrollView contentContainerStyle={s.content}>
            {selected && <>
              <Text style={s.heading}>{selected.title}</Text><Text style={s.subtitle}>{selected.subtitle}</Text>
              {selected.status && <Pill text={selected.status} />}
              {!!selected.detail && <Text style={s.subtitle}>{selected.detail}</Text>}
              {section === "approvals" && selected.status === "Pending" && ["Management", "IT"].includes(account.role) &&
                <><Button label="Approve" onPress={() => openAction("approve", selected.id)} />
                  <Button secondary label="Decline" onPress={() => openAction("decline", selected.id)} /></>}
              {section === "fees" && account.role === "Management" && data.fees.some(f => f.id === selected.id && balance(f) > 0) &&
                <Button label="Record payment" onPress={() => openAction("payment", selected.id)} />}
            </>}
            <Button secondary label="Close" onPress={() => setSelected(null)} />
          </ScrollView>
        </View>
      </View>
    </Modal>
    {action && <ActionSheet key={action + (target || "")} action={action} target={target} data={data} account={account} busy={school.busy} error={school.error}
      onClose={() => setAction(null)} onSave={school.save} />}
  </SafeAreaView>;
}
