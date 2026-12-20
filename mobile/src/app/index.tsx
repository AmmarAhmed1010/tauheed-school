import React, { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from "react-native";
import { Redirect, router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Brand, Button, Field, s } from "../ui/kit";
import { useSchool } from "../state/SchoolProvider";

export default function SignIn() {
  const school = useSchool();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  if (school.ready && school.account) return <Redirect href="/workspace/home" />;
  return <SafeAreaView style={s.page}><KeyboardAvoidingView style={s.page} behavior={Platform.OS === "ios" ? "padding" : undefined}>
    <ScrollView contentContainerStyle={[s.content, { flexGrow: 1, justifyContent: "center" }]} keyboardShouldPersistTaps="handled">
      <Brand />
      <View style={[s.card, { padding: 22, gap: 16 }]}>
        <Text style={s.eyebrow}>YOUR SCHOOL WORKSPACE</Text>
        <Text style={s.title}>Welcome back.</Text>
        <Text style={s.subtitle}>Sign in with your school account to access your workspace.</Text>
        <Field label="Email" placeholder="School email" value={email} onChangeText={setEmail}
          autoCapitalize="none" autoCorrect={false} keyboardType="email-address" />
        <Field label="Password" placeholder="Password" value={password} onChangeText={setPassword} secureTextEntry />
        {!!school.error && <Text style={s.error}>{school.error}</Text>}
        <Button label={school.busy ? "Signing in…" : "Sign in"} disabled={!school.ready || school.busy || !email || !password}
          onPress={() => { void school.signIn(email, password).then(ok => { if (ok) router.replace("/workspace/home"); }); }} />
        <Button secondary label="Explore offline demo" disabled={school.busy || !school.ready}
          onPress={() => router.push("/demo")} />
      </View>
      <Text style={s.small}>Tauheed School · Mobile workspace</Text>
    </ScrollView>
  </KeyboardAvoidingView></SafeAreaView>;
}
