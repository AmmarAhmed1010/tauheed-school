import React, { useState } from "react";
import { Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { Redirect, router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { useSchool } from "../state/SchoolProvider";
import { changeName, changePassword } from "../services/api";
import { roleName } from "../types/school";
import { Avatar, BackRow, Button, Field, s } from "../ui/kit";
import { colors as C, space } from "../ui/theme";

// Account settings as a screen of its own: name, password, refresh and sign out.
export default function AccountSettings() {
  const school = useSchool();
  const [name, setName] = useState(school.account?.name || "");
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState<"" | "name" | "password">("");
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  if (!school.ready) return null;
  if (!school.account) return <Redirect href="/" />;
  const account = school.account;
  function back() { if (router.canGoBack()) router.back(); else router.replace("/"); }
  async function saveName() {
    if (!name.trim()) { setMessage({ text: "Enter your name.", error: true }); return; }
    setBusy("name"); setMessage(null);
    try {
      const result = await school.withToken(token => changeName(token, name.trim()));
      school.renamed(result.name); setMessage({ text: "Name updated." });
    } catch (e) { setMessage({ text: e instanceof Error ? e.message : "Could not update your name.", error: true }); }
    finally { setBusy(""); }
  }
  async function savePassword() {
    if (next.length < 6) { setMessage({ text: "Use a new password of at least 6 characters.", error: true }); return; }
    setBusy("password"); setMessage(null);
    try {
      await school.withToken(token => changePassword(token, current, next));
      setCurrent(""); setNext(""); setMessage({ text: "Password changed. Use it the next time you sign in." });
    } catch (e) { setMessage({ text: e instanceof Error ? e.message : "Could not change the password.", error: true }); }
    finally { setBusy(""); }
  }
  function signOut() {
    Alert.alert("Sign out?", "Your session will be removed from this device.",
      [{ text: "Cancel", style: "cancel" }, { text: "Sign out", style: "destructive", onPress: () => {
        void school.signOut().then(() => router.replace("/"));
      } }]);
  }
  return <SafeAreaView style={s.page} edges={["top", "bottom"]}>
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.content}>
        <BackRow label="Back" onPress={back} />
        <Text accessibilityRole="header" style={s.title}>Account settings</Text>
        <View style={[s.card, s.row]}><Avatar name={account.name || roleName(account.role)} size={52} />
          <View style={{ flex: 1 }}><Text style={s.heading}>{account.name || roleName(account.role)}</Text>
            <Text style={s.small}>{roleName(account.role)} · Tauheed School</Text></View></View>
        {!!message && <Text accessibilityLiveRegion="polite" style={message.error ? s.error : a.done}>{message.text}</Text>}
        <View style={s.card}>
          <Text accessibilityRole="header" style={s.label}>Your name</Text>
          <Field label="Name" value={name} onChangeText={setName} autoCapitalize="words" />
          <Button secondary label="Save name" busy={busy === "name"} disabled={!!busy} onPress={() => { void saveName(); }} />
        </View>
        <View style={s.card}>
          <Text accessibilityRole="header" style={s.label}>Change password</Text>
          <Field label="Current password" value={current} onChangeText={setCurrent} secureTextEntry autoCapitalize="none" autoCorrect={false} />
          <Field label="New password" value={next} onChangeText={setNext} secureTextEntry autoCapitalize="none" autoCorrect={false} />
          <Text style={s.small}>At least 6 characters. After a change the school can no longer read your password to you.</Text>
          <Button secondary label="Change password" busy={busy === "password"} disabled={!!busy || !current || !next}
            onPress={() => { void savePassword(); }} />
        </View>
        {account.role === "Management" && <Button secondary icon="key-outline" label="Open Accounts"
          onPress={() => router.replace({ pathname: "/workspace/[section]", params: { section: "accounts" } })} />}
        <Button secondary icon="refresh-outline" label="Refresh school records" busy={school.busy} onPress={() => { void school.reload(); }} />
        <Button secondary icon="log-out-outline" label="Sign out" disabled={school.busy} onPress={signOut} />
      </ScrollView>
    </KeyboardAvoidingView>
  </SafeAreaView>;
}
const a = StyleSheet.create({
  done: { color: C.green, backgroundColor: C.greenSoft, padding: space.md, borderRadius: 12, lineHeight: 20 },
});
