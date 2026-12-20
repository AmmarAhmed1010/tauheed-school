import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Redirect, router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { useSchool } from "../state/SchoolProvider";
import { roles, roleName, Role } from "../types/school";
import { BrandMark, Icon, IconButton, s } from "../ui/kit";
import { colors as C, IconName } from "../ui/theme";
import { firstSection } from "../features/workspace/sections";

const roleDetails: Record<Role, { icon: IconName; description: string }> = {
  Management: { icon: "shield-checkmark-outline", description: "Manage school records and fees" },
  IT: { icon: "construct-outline", description: "Review records and approvals" },
  Teacher: { icon: "school-outline", description: "Manage classes and assignments" },
  Parent: { icon: "people-outline", description: "View linked children's school information" },
};
export default function Demo() {
  const school = useSchool();
  if (school.account) return <Redirect href={{ pathname: "/workspace/[section]", params: { section: firstSection(school.account.role) } }} />;
  return <SafeAreaView style={s.page}>
    <View style={d.header}><IconButton name="arrow-back" label="Back to sign in" onPress={() => router.replace("/")} />
      <Text style={s.label}>Offline demo</Text><BrandMark size={38} /></View>
    <ScrollView contentContainerStyle={s.content}>
      <View style={{ gap: 5 }}><Text accessibilityRole="header" style={s.title}>Choose a role</Text>
        <Text style={s.subtitle}>Explore with fictional records saved on this device.</Text></View>
      <View style={d.group}>{roles.map((role, i) => <Pressable key={role} accessibilityRole="button" disabled={school.busy}
        onPress={() => { void school.enterDemo(role); }} style={({ pressed }) => [d.row, i < roles.length - 1 && d.divider, pressed && s.pressed]}>
        <View style={d.icon}><Icon name={roleDetails[role].icon} /></View>
        <View style={{ flex: 1, gap: 3 }}><Text style={s.label}>{roleName(role)}</Text>
          <Text style={s.small}>{roleDetails[role].description}</Text></View>
        <Icon name="chevron-forward" size={19} color={C.muted} />
      </Pressable>)}</View>
      {!!school.error && <Text accessibilityRole="alert" style={s.error}>{school.error}</Text>}
    </ScrollView>
  </SafeAreaView>;
}
const d = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16,
    paddingVertical: 8, backgroundColor: C.surface, borderBottomWidth: 1, borderColor: C.line },
  group: { backgroundColor: C.surface, borderWidth: 1, borderColor: C.line, borderRadius: 18, overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 76, paddingHorizontal: 14, paddingVertical: 12 },
  divider: { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  icon: { width: 46, height: 46, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: C.soft },
});
