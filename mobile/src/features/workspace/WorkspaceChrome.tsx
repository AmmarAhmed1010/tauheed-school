import React, { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import type { Account, Role } from "../../types/school";
import { roleName } from "../../types/school";
import { Avatar, BrandMark, Button, Icon, s } from "../../ui/kit";
import { MobileSheet } from "../../ui/MobileSheet";
import { colors as C } from "../../ui/theme";
import type { Section } from "./sections";

type Tab = { id: Section; label: string; icon: import("../../ui/theme").IconName };
const primary: Record<Role, Section[]> = {
  Management: ["fees", "attendance", "students", "classes"],
  IT: ["teachers", "students", "attendance", "approvals"],
  Teacher: ["classes", "students", "reports", "attendance"],
  Parent: ["overview", "attendance", "homework", "timetable"],
};
const shortLabels: Partial<Record<Section, string>> = {
  approvals: "Approvals", notifications: "Notices", teachers: "Teachers", students: "Students",
  overview: "Overview", timetable: "Schedule", results: "Results", profile: "Profile",
};
export const sectionLabel = (tab: Tab) => shortLabels[tab.id] || tab.label;
export const descriptions: Record<Section, string> = {
  overview: "Your linked child's school information.",
  fees: "View vouchers, payments and outstanding balances.",
  calendar: "School events and important dates.",
  teachers: "Browse and manage teacher records.",
  students: "Find student records and class assignments.",
  reports: "View student attendance and update assigned teacher remarks.",
  classes: "View classes, subjects and timetables.",
  attendance: "Review dated class attendance registers.",
  approvals: "Review requests awaiting a decision.",
  notifications: "Read school announcements and updates.",
  homework: "View assignments, due dates and feedback.",
  exams: "Manage exams and publish completed results.",
  results: "View published result cards.",
  leave: "View leave requests and their decisions.",
  timetable: "View scheduled lessons and rooms.",
  profile: "View and update your contact details.",
};
export function WorkspaceHeader({ account, onAccount }: { account: Account; onAccount: () => void }) {
  return <View style={c.header}>
    <View style={[s.brand, { flex: 1 }]}>
      <BrandMark size={40} />
      <View style={{ flex: 1 }}><Text style={c.schoolName}>Tauheed School</Text>
        <Text style={s.small} numberOfLines={1}>{account.name ? account.name + " · " : ""}{roleName(account.role)}</Text></View>
    </View>
    <Pressable accessibilityRole="button" accessibilityLabel="Account settings" onPress={onAccount}
      style={({ pressed }) => [c.accountButton, pressed && s.pressed]}>
      <Icon name="person-outline" size={22} color={C.deep} />
    </Pressable>
  </View>;
}
export function WorkspaceNav({ role, tabs, section, navigate }: {
  role: Role; tabs: Tab[]; section: Section; navigate: (section: Section) => void;
}) {
  const [more, setMore] = useState(false);
  const main = primary[role].flatMap(id => tabs.filter(t => t.id === id));
  const rest = tabs.filter(t => !primary[role].includes(t.id));
  const item = (tab: Tab) => {
    const active = tab.id === section;
    return <Pressable key={tab.id} accessibilityRole="tab" accessibilityLabel={sectionLabel(tab)}
      accessibilityState={{ selected: active }} onPress={() => navigate(tab.id)}
      style={({ pressed }) => [c.navItem, pressed && s.pressed]}>
      <View style={[c.navIcon, active && c.navIconActive]}><Icon name={tab.icon} size={21} color={active ? C.primary : C.muted} /></View>
      <Text numberOfLines={1} style={[c.navLabel, active && c.navLabelActive]}>{sectionLabel(tab)}</Text>
    </Pressable>;
  };
  return <>
    <View accessibilityRole="tablist" style={c.nav}>
      {main.map(item)}
      {!!rest.length && <Pressable accessibilityRole="tab" accessibilityLabel="More sections"
        accessibilityState={{ selected: rest.some(t => t.id === section) }} onPress={() => setMore(true)}
        style={({ pressed }) => [c.navItem, pressed && s.pressed]}>
        <View style={[c.navIcon, rest.some(t => t.id === section) && c.navIconActive]}>
          <Icon name="ellipsis-horizontal" size={23} color={rest.some(t => t.id === section) ? C.primary : C.muted} />
        </View>
        <Text style={[c.navLabel, rest.some(t => t.id === section) && c.navLabelActive]}>More</Text>
      </Pressable>}
    </View>
    {more && <MobileSheet title="More sections" subtitle={roleName(role)} onClose={() => setMore(false)}>
      <ScrollView contentContainerStyle={c.menuContent}>
        {rest.map(tab => <Pressable key={tab.id} accessibilityRole="button"
          onPress={() => { setMore(false); navigate(tab.id); }} style={({ pressed }) => [c.menuRow, pressed && s.pressed]}>
          <View style={c.menuIcon}><Icon name={tab.icon} /></View>
          <View style={{ flex: 1, gap: 3 }}><Text style={s.label}>{sectionLabel(tab)}</Text>
            <Text style={s.small}>{descriptions[tab.id]}</Text></View>
          <Icon name={tab.id === section ? "checkmark-circle" : "chevron-forward"} size={19} color={C.muted} />
        </Pressable>)}
      </ScrollView>
    </MobileSheet>}
  </>;
}
export function AccountSheet({ account, busy, onClose, onRefresh, onSignOut }: {
  account: Account; busy: boolean; onClose: () => void; onRefresh: () => void; onSignOut: () => void;
}) {
  return <MobileSheet title="Account" onClose={onClose}>
    <ScrollView contentContainerStyle={c.menuContent}>
      <View style={[s.row, { paddingVertical: 12 }]}><Avatar name={account.name || roleName(account.role)} size={52} />
        <View style={{ flex: 1 }}><Text style={s.heading}>{account.name || roleName(account.role)}</Text>
          <Text style={s.small}>{roleName(account.role)} · Tauheed School</Text></View></View>
      <Button secondary icon="refresh-outline" label="Refresh school records" busy={busy} onPress={onRefresh} />
      <Button secondary icon="log-out-outline" label="Sign out" disabled={busy} onPress={onSignOut} />
    </ScrollView>
  </MobileSheet>;
}
export function ChildPicker({ childrenList, selected, onSelect }: {
  childrenList: { id: string; name: string }[]; selected?: { id: string; name: string }; onSelect: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  return <>
    <Pressable accessibilityRole="button" accessibilityLabel={selected ? "Change child, selected " + selected.name : "Select child"}
      onPress={() => setOpen(true)} style={({ pressed }) => [c.childRow, pressed && s.pressed]}>
      <Avatar name={selected?.name || "Child"} />
      <View style={{ flex: 1, gap: 2 }}><Text style={s.small}>Viewing child</Text>
        <Text style={s.label}>{selected?.name || "No linked child"}</Text></View>
      <Icon name="chevron-down" size={20} color={C.muted} />
    </Pressable>
    {open && <MobileSheet title="Select a child" onClose={() => setOpen(false)}>
      <ScrollView contentContainerStyle={c.menuContent}>
        {childrenList.map(child => <Pressable key={child.id} accessibilityRole="button"
          accessibilityState={{ selected: child.id === selected?.id }}
          onPress={() => { onSelect(child.id); setOpen(false); }} style={({ pressed }) => [c.menuRow, pressed && s.pressed]}>
          <Avatar name={child.name} /><Text style={[s.label, { flex: 1 }]}>{child.name}</Text>
          {child.id === selected?.id && <Icon name="checkmark-circle" />}
        </Pressable>)}
        {!childrenList.length && <Text style={s.subtitle}>No active children are linked to this account.</Text>}
      </ScrollView>
    </MobileSheet>}
  </>;
}
const c = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12,
    paddingHorizontal: 20, paddingVertical: 10, backgroundColor: C.surface, borderBottomWidth: 1, borderColor: C.line },
  schoolName: { fontSize: 17, color: C.ink, fontWeight: "800", letterSpacing: -0.4 },
  accountButton: { width: 48, height: 48, borderRadius: 24, backgroundColor: C.soft, alignItems: "center", justifyContent: "center" },
  nav: { flexDirection: "row", backgroundColor: C.surface, borderTopWidth: 1, borderColor: C.line, paddingTop: 5, paddingBottom: 4, paddingHorizontal: 5 },
  navItem: { flex: 1, minHeight: 58, alignItems: "center", justifyContent: "center", gap: 2 },
  navIcon: { width: 44, height: 29, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  navIconActive: { backgroundColor: C.soft },
  navLabel: { fontSize: 11, color: C.muted, fontWeight: "600" },
  navLabelActive: { color: C.primary, fontWeight: "800" },
  menuContent: { paddingHorizontal: 20, paddingVertical: 14, gap: 10 },
  menuRow: { minHeight: 64, flexDirection: "row", alignItems: "center", gap: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: C.line, paddingVertical: 9 },
  menuIcon: { width: 42, height: 42, borderRadius: 13, backgroundColor: C.soft, alignItems: "center", justifyContent: "center" },
  childRow: { backgroundColor: C.surface, borderRadius: 16, borderWidth: 1, borderColor: C.line, padding: 12,
    flexDirection: "row", alignItems: "center", gap: 12, minHeight: 68 },
});
