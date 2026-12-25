import React, { useState } from "react";
import { Ionicons } from "@expo/vector-icons";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import type { TextInputProps } from "react-native";
import { colors as C, IconName, space } from "./theme";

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
export function StatTiles({ items }: { items: { label: string; value: string | number; icon?: IconName; tone?: "good" | "warn" | "alert" }[] }) {
  return <View accessibilityRole="summary" style={s.tiles}>{items.map(item => {
    const tone = item.tone === "good" ? C.green : item.tone === "warn" ? C.amber : item.tone === "alert" ? C.red : C.deep;
    return <View key={item.label} style={s.tile} accessible accessibilityLabel={item.label + ": " + item.value}>
      {item.icon && <Icon name={item.icon} size={20} color={tone} />}
      <Text style={[s.tileValue, { color: tone }]}>{item.value}</Text>
      <Text style={s.small} numberOfLines={2}>{item.label}</Text>
    </View>;
  })}</View>;
}
// A handful of choices reads better as tabs than as a search box.
export function ChoiceTabs<T extends string>({ label, options, value, onChange }: {
  label?: string; options: { id: T; name: string }[]; value: T; onChange: (value: T) => void;
}) {
  return <View style={s.field}>
    {!!label && <Text style={s.label}>{label}</Text>}
    <View accessibilityRole="tablist" style={s.choices}>{options.map(option => {
      const active = option.id === value;
      return <Pressable key={option.id || "all"} accessibilityRole="tab" accessibilityState={{ selected: active }}
        onPress={() => onChange(option.id)} style={({ pressed }) => [s.choice, active && s.choiceActive, pressed && s.pressed]}>
        <Text style={[s.choiceText, active && { color: C.onPrimary }]}>{option.name}</Text>
      </Pressable>;
    })}</View>
  </View>;
}
export function BackRow({ label = "Back to home", onPress }: { label?: string; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
    style={({ pressed }) => [s.back, pressed && s.pressed]}>
    <Icon name="arrow-back" size={18} color={C.deep} /><Text style={s.backText}>{label}</Text>
  </Pressable>;
}
export const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: C.background },
  content: { paddingHorizontal: space.page, paddingTop: space.page, paddingBottom: space.xxl + 4, gap: space.lg },
  brand: { flexDirection: "row", alignItems: "center", gap: 12 },
  logo: { backgroundColor: C.deep, alignItems: "center", justifyContent: "center" },
  brandName: { color: C.ink, fontWeight: "800", fontSize: 18, letterSpacing: -0.5 },
  small: { color: C.muted, fontSize: 13, lineHeight: 19 },
  eyebrow: { color: C.primary, fontWeight: "700", fontSize: 13 },
  title: { color: C.ink, fontSize: 32, fontWeight: "800", letterSpacing: -1.1 },
  subtitle: { color: C.muted, fontSize: 15, lineHeight: 22 },
  heading: { color: C.ink, fontWeight: "700", fontSize: 20, letterSpacing: -0.4 },
  card: { backgroundColor: C.surface, borderColor: C.line, borderWidth: 1, borderRadius: space.radius, padding: space.card, gap: space.sm },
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
  tiles: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  tile: { flexGrow: 1, flexBasis: "30%", minWidth: 96, backgroundColor: C.surface, borderColor: C.line, borderWidth: 1,
    borderRadius: space.radius - 4, padding: space.md, gap: 2 },
  tileValue: { fontSize: 22, fontWeight: "800", letterSpacing: -0.5 },
  choices: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  choice: { minHeight: 44, paddingHorizontal: space.lg, justifyContent: "center", borderRadius: 22, backgroundColor: C.soft },
  choiceActive: { backgroundColor: C.primary },
  choiceText: { color: C.deep, fontWeight: "700", fontSize: 14 },
  back: { alignSelf: "flex-start", minHeight: 44, flexDirection: "row", alignItems: "center", gap: space.sm,
    paddingHorizontal: space.md, borderRadius: 22, borderWidth: 1, borderColor: C.line, backgroundColor: C.surface },
  backText: { color: C.deep, fontWeight: "700", fontSize: 14 },
  sheetTitle: { fontSize: 22, color: C.ink, fontWeight: "800", letterSpacing: -0.5 },
});
