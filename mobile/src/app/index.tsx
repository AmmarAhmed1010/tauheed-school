import React, { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Redirect, router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { BrandMark, Button, Field, Icon, s } from "../ui/kit";
import { colors as C } from "../ui/theme";
import { useSchool } from "../state/SchoolProvider";
import { firstSection } from "../features/workspace/sections";

export default function SignIn() {
  const school = useSchool();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  if (school.ready && school.account) return <Redirect href={{ pathname: "/workspace/[section]", params: { section: firstSection(school.account.role) } }} />;
  function submit() { if (school.ready && !school.busy && email.trim() && password) void school.signIn(email, password); }
  return <SafeAreaView style={a.page}><KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={a.scroll}>
      <View style={a.banner}>
        <View accessible={false} style={a.bannerArt}><Icon name="school-outline" size={112} color="#347568" /></View>
        <BrandMark size={48} />
        <Text style={a.bannerTitle}>Tauheed School</Text>
        <Text style={a.bannerCaption}>School workspace</Text>
      </View>
      <View style={a.form}>
        <View style={{ gap: 5 }}><Text accessibilityRole="header" style={s.title}>Sign in</Text>
          <Text style={s.subtitle}>Access your school account.</Text></View>
        <Field label="Email address" placeholder="you@school.edu" value={email} onChangeText={setEmail}
          autoCapitalize="none" autoCorrect={false} keyboardType="email-address" textContentType="emailAddress" />
        <View style={s.field}><Text style={s.label}>Password</Text>
          <View style={a.passwordBox}>
            <TextInput accessibilityLabel="Password" placeholder="Enter your password" placeholderTextColor={C.muted}
              value={password} onChangeText={setPassword} secureTextEntry={!showPassword}
              autoCapitalize="none" autoCorrect={false} textContentType="password" onSubmitEditing={submit}
              style={a.passwordInput} />
            <Pressable accessibilityRole="button" accessibilityLabel={showPassword ? "Hide password" : "Show password"}
              onPress={() => setShowPassword(!showPassword)} style={a.eye}>
              <Icon name={showPassword ? "eye-off-outline" : "eye-outline"} color={C.muted} />
            </Pressable>
          </View>
        </View>
        {!!school.error && <Text accessibilityRole="alert" style={s.error}>{school.error}</Text>}
        <Button label="Sign in" icon="log-in-outline" busy={school.busy}
          disabled={!school.ready || !email.trim() || !password} onPress={submit} />
        <View style={a.separator}><View style={a.rule} /><Text style={s.small}>or</Text><View style={a.rule} /></View>
        <Button secondary icon="phone-portrait-outline" label="Explore offline demo" disabled={!school.ready || school.busy}
          onPress={() => router.push("/demo")} />
      </View>
    </ScrollView>
  </KeyboardAvoidingView></SafeAreaView>;
}
const a = StyleSheet.create({
  page: { flex: 1, backgroundColor: C.surface },
  scroll: { flexGrow: 1 },
  banner: { backgroundColor: C.deep, overflow: "hidden", paddingHorizontal: 24, paddingVertical: 24, gap: 5 },
  bannerArt: { position: "absolute", right: 16, bottom: -12, transform: [{ rotate: "-12deg" }] },
  bannerTitle: { marginTop: 8, fontSize: 27, fontWeight: "800", letterSpacing: -0.8, color: "white" },
  bannerCaption: { fontSize: 15, color: "#D2EEE4" },
  form: { padding: 24, gap: 18 },
  passwordBox: { minHeight: 50, flexDirection: "row", alignItems: "center", borderWidth: 1, borderColor: C.line,
    borderRadius: 12, backgroundColor: C.surface, paddingLeft: 14 },
  passwordInput: { flex: 1, fontSize: 16, color: C.ink, paddingVertical: 11 },
  eye: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
  separator: { flexDirection: "row", alignItems: "center", gap: 12 },
  rule: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: C.line },
});
