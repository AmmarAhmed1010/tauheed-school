import React from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { Redirect, router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { useSchool } from "../state/SchoolProvider";
import { roles, roleName } from "../types/school";
import { Brand, Button, Icon, s } from "../ui/kit";
import type { IconName } from "../ui/theme";

const icons: IconName[] = ["shield-checkmark-outline", "construct-outline", "school-outline", "people-outline"];
export default function Demo() {
  const school = useSchool();
  if (school.account) return <Redirect href="/workspace/home" />;
  return <SafeAreaView style={s.page}><ScrollView contentContainerStyle={s.content}>
    <Brand /><Text style={s.eyebrow}>OFFLINE DEMO</Text><Text style={s.title}>Choose a workspace</Text>
    <Text style={s.subtitle}>Explore with fictional school records stored on this device. Demo changes stay on this device.</Text>
    {roles.map((role, i) => <Pressable key={role} disabled={school.busy} style={[s.card, s.row]}
      onPress={() => { void school.enterDemo(role).then(ok => { if (ok) router.replace("/workspace/home"); }); }}>
      <Icon name={icons[i]} size={26} /><View style={{ flex: 1 }}><Text style={s.label}>{roleName(role)}</Text>
      <Text style={s.small}>Open demo workspace</Text></View><Icon name="chevron-forward" />
    </Pressable>)}
    {!!school.error && <Text style={s.error}>{school.error}</Text>}
    <Button secondary label="Back to sign in" onPress={() => router.replace("/")} />
  </ScrollView></SafeAreaView>;
}
