import React, { useState } from "react";
import { Ionicons } from "@expo/vector-icons";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import type { TextInputProps } from "react-native";
import { colors as C, IconName } from "./theme";

export function Icon({ name, size = 22, color = C.primary }: { name: IconName; size?: number; color?: string }) {
  return <Ionicons accessible={false} name={name} size={size} color={color} />;
}
export function BrandMark({ size = 42 }: { size?: number }) {
  return <View accessible={false} style={[s.logo, { width: size, height: size, borderRadius: size * 0.29 }]}>
    <Icon name="school-outline" size={size * 0.57} color="white" />
  </View>;
}
export function Brand() {
  return <View style={s.brand}><BrandMark /><View>
    <Text style={s.brandName}>Tauheed School</Text><Text style={s.small}>School access</Text>
  </View></View>;
}
export function IconButton({ name, label, onPress, disabled = false }: {
  name: IconName; label: string; onPress: () => void; disabled?: boolean;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [s.iconButton, pressed && s.pressed, disabled && s.disabled]}>
    <Icon name={name} color={C.ink} />
  </Pressable>;
}
export function Button({ label, onPress, secondary = false, disabled = false, icon, busy = false }: {
  label: string; onPress: () => void; secondary?: boolean; disabled?: boolean; icon?: IconName; busy?: boolean;
}) {
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled: disabled || busy, busy }}
    disabled={disabled || busy} onPress={onPress}
    style={({ pressed }) => [s.button, secondary && s.secondary, pressed && s.pressed, disabled && s.disabled]}>
    {busy ? <ActivityIndicator color={secondary ? C.primary : C.onPrimary} /> :
      icon ? <Icon name={icon} size={20} color={secondary ? C.primary : C.onPrimary} /> : null}
    <Text style={[s.buttonText, secondary && { color: C.primary }]}>{label}</Text>
  </Pressable>;
}
export function Field(props: TextInputProps & { label: string }) {
  const { label, style, ...input } = props;
  const [focused, setFocused] = useState(false);
  return <View style={s.field}>
    <Text style={s.label}>{label}</Text>
    <TextInput accessibilityLabel={label} placeholderTextColor={C.muted} {...input}
      onFocus={e => { setFocused(true); input.onFocus?.(e); }}
      onBlur={e => { setFocused(false); input.onBlur?.(e); }}
      style={[s.input, focused && s.inputFocused, input.multiline && s.multiline, style]} />
  </View>;
}
export function SearchField({ value, onChangeText, placeholder = "Search records" }: {
  value: string; onChangeText: (text: string) => void; placeholder?: string;
}) {
  return <View style={s.search}>
    <Icon name="search-outline" size={21} color={C.muted} />
    <TextInput accessibilityLabel={placeholder} value={value} onChangeText={onChangeText}
      placeholder={placeholder} placeholderTextColor={C.muted} autoCorrect={false}
      style={s.searchInput} returnKeyType="search" />
    {!!value && <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => onChangeText("")} style={s.clear}>
      <Icon name="close-circle" size={20} color={C.muted} />
    </Pressable>}
  </View>;
}
export function Pill({ text }: { text: string }) {
  const good = /present|active|paid|approved|published/i.test(text) && !/inactive|unpaid|part/i.test(text);
  const bad = /absent|declined|inactive|overdue/i.test(text);
  return <View style={[s.pill, { backgroundColor: bad ? C.redSoft : good ? C.greenSoft : C.amberSoft }]}>
    <Text style={[s.pillText, { color: bad ? C.red : good ? C.green : C.amber }]}>{text}</Text>
  </View>;
}
export function Avatar({ name, size = 44 }: { name: string; size?: number }) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map(part => part[0] || "").join("").toUpperCase();
  return <View accessible={false} style={[s.avatar, { width: size, height: size, borderRadius: size / 2 }]}>
    <Text style={[s.avatarText, { fontSize: size * 0.34 }]}>{initials || "T"}</Text>
  </View>;
}
export function SheetHeader({ title, onClose, subtitle }: { title: string; onClose: () => void; subtitle?: string }) {
  return <View style={s.sheetHeader}>
    <View style={{ flex: 1, gap: 3 }}><Text accessibilityRole="header" style={s.sheetTitle}>{title}</Text>
      {!!subtitle && <Text style={s.small}>{subtitle}</Text>}</View>
    <IconButton name="close" label="Close" onPress={onClose} />
  </View>;
}
export const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: C.background },
  content: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 28, gap: 16 },
  brand: { flexDirection: "row", alignItems: "center", gap: 12 },
  logo: { backgroundColor: C.deep, alignItems: "center", justifyContent: "center" },
  brandName: { color: C.ink, fontWeight: "800", fontSize: 18, letterSpacing: -0.5 },
  small: { color: C.muted, fontSize: 13, lineHeight: 19 },
  eyebrow: { color: C.primary, fontWeight: "700", fontSize: 13 },
  title: { color: C.ink, fontSize: 32, fontWeight: "800", letterSpacing: -1.1 },
  subtitle: { color: C.muted, fontSize: 15, lineHeight: 22 },
  heading: { color: C.ink, fontWeight: "700", fontSize: 20, letterSpacing: -0.4 },
  card: { backgroundColor: C.surface, borderColor: C.line, borderWidth: 1, borderRadius: 18, padding: 16, gap: 8 },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  button: { backgroundColor: C.primary, borderRadius: 14, minHeight: 50, alignItems: "center",
    justifyContent: "center", paddingHorizontal: 16, paddingVertical: 10, flexDirection: "row", gap: 8 },
  secondary: { backgroundColor: C.soft },
  buttonText: { color: C.onPrimary, fontSize: 16, fontWeight: "700", flexShrink: 1, textAlign: "center" },
  pressed: { opacity: 0.72 },
  disabled: { opacity: 0.52 },
  iconButton: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center",
    backgroundColor: C.surface },
  label: { color: C.ink, fontSize: 14, fontWeight: "700" },
  field: { gap: 7 },
  input: { minHeight: 50, borderWidth: 1, borderColor: C.line, backgroundColor: C.surface, borderRadius: 12,
    paddingHorizontal: 14, paddingVertical: 11, color: C.ink, fontSize: 16 },
  inputFocused: { borderColor: C.primary, borderWidth: 2, paddingHorizontal: 13 },
  multiline: { minHeight: 96, textAlignVertical: "top" },
  search: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 14, backgroundColor: C.surface,
    borderWidth: 1, borderColor: C.line, paddingLeft: 14, minHeight: 50 },
  searchInput: { flex: 1, color: C.ink, fontSize: 16, paddingVertical: 10, paddingRight: 10 },
  clear: { width: 44, height: 48, alignItems: "center", justifyContent: "center" },
  pill: { alignSelf: "flex-start", borderRadius: 20, paddingHorizontal: 10, paddingVertical: 5 },
  pillText: { fontSize: 12, fontWeight: "700" },
  error: { color: C.red, backgroundColor: C.redSoft, padding: 12, borderRadius: 12, lineHeight: 20 },
  avatar: { backgroundColor: C.soft, alignItems: "center", justifyContent: "center" },
  avatarText: { color: C.deep, fontWeight: "800" },
  sheetHeader: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 20, paddingVertical: 12,
    backgroundColor: C.surface, borderBottomWidth: 1, borderColor: C.line },
  sheetTitle: { fontSize: 22, color: C.ink, fontWeight: "800", letterSpacing: -0.5 },
});
