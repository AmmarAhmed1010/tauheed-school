import React from "react";
import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import type { TextInputProps } from "react-native";
import { colors as C, IconName } from "./theme";

export function Icon({ name, size = 22, color = C.primary }: { name: IconName; size?: number; color?: string }) {
  return <Ionicons name={name} size={size} color={color} />;
}
export function Brand() {
  return <View style={s.brand}><View style={s.logo}><Icon name="school" size={26} color="white" /></View>
    <View><Text style={s.brandName}>Tauheed School</Text><Text style={s.small}>School workspace</Text></View>
  </View>;
}
export function Button({ label, onPress, secondary = false, disabled = false }: {
  label: string; onPress: () => void; secondary?: boolean; disabled?: boolean;
}) {
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress}
    style={({ pressed }) => [s.button, secondary && s.secondary, (pressed || disabled) && { opacity: 0.65 }]}>
    <Text style={[s.buttonText, secondary && { color: C.primary }]}>{label}</Text>
  </Pressable>;
}
export function Field(props: TextInputProps & { label: string }) {
  const { label, ...input } = props;
  return <View style={{ gap: 6 }}><Text style={s.label}>{label}</Text>
    <TextInput placeholderTextColor={C.muted} {...input} style={[s.input, input.multiline && { minHeight: 85, textAlignVertical: "top" }]} />
  </View>;
}
export function Pill({ text }: { text: string }) {
  const good = /present|active|paid|approved|published/i.test(text) && !/inactive|unpaid|part/i.test(text);
  const bad = /absent|declined|inactive|overdue/i.test(text);
  return <View style={[s.pill, { backgroundColor: bad ? "#FCE5E9" : good ? C.greenSoft : C.amberSoft }]}>
    <Text style={{ color: bad ? C.red : good ? C.green : C.amber, fontSize: 12, fontWeight: "700" }}>{text}</Text>
  </View>;
}
export const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: C.background },
  content: { padding: 20, gap: 16, paddingBottom: 30 },
  brand: { flexDirection: "row", alignItems: "center", gap: 12 },
  logo: { width: 48, height: 48, borderRadius: 15, backgroundColor: C.primary, alignItems: "center", justifyContent: "center" },
  brandName: { color: C.ink, fontWeight: "800", fontSize: 19 },
  small: { color: C.muted, fontSize: 13 },
  eyebrow: { color: C.primary, fontWeight: "800", fontSize: 11, letterSpacing: 1.5 },
  title: { color: C.ink, fontSize: 30, fontWeight: "800", letterSpacing: -0.8 },
  subtitle: { color: C.muted, fontSize: 15, lineHeight: 22 },
  heading: { color: C.ink, fontWeight: "800", fontSize: 20 },
  card: { backgroundColor: C.surface, borderColor: C.line, borderWidth: 1, borderRadius: 18, padding: 16, gap: 8 },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  button: { backgroundColor: C.primary, borderRadius: 13, minHeight: 48, alignItems: "center", justifyContent: "center", paddingHorizontal: 16 },
  secondary: { backgroundColor: C.soft },
  buttonText: { color: "white", fontSize: 15, fontWeight: "700" },
  label: { color: C.ink, fontSize: 14, fontWeight: "700" },
  input: { minHeight: 48, borderWidth: 1, borderColor: C.line, backgroundColor: "white", borderRadius: 12, paddingHorizontal: 13, paddingVertical: 10, color: C.ink, fontSize: 16 },
  pill: { alignSelf: "flex-start", borderRadius: 20, paddingHorizontal: 10, paddingVertical: 5 },
  error: { color: C.red, backgroundColor: "#FCE5E9", padding: 12, borderRadius: 12, lineHeight: 20 }
});
