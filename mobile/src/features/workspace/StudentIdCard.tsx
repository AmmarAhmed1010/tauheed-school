import React, { useMemo } from "react";
import { Alert, Platform, StyleSheet, Text, View } from "react-native";
import { Button, Icon } from "../../ui/kit";
import { colors as C } from "../../ui/theme";
import type { SchoolData } from "../../types/school";
import { studentQr } from "./student-qr";
import { printDocument, saveDocument, studentIdDocument } from "./documents";

function QrCode({ id }: { id: string }) {
  const qr = useMemo(() => studentQr(id), [id]);
  const unit = 4;
  const runs: React.ReactNode[] = [];
  for (let y = 0; y < qr.size; y++) {
    for (let x = 0; x < qr.size;) {
      if (!qr.modules[y * qr.size + x]) { x++; continue; }
      const start = x;
      while (x < qr.size && qr.modules[y * qr.size + x]) x++;
      runs.push(<View key={y + ":" + start} style={{ position: "absolute", backgroundColor: "black",
        left: (start + qr.quiet) * unit, top: (y + qr.quiet) * unit, width: (x - start) * unit, height: unit }} />);
    }
  }
  return <View accessible accessibilityLabel="Student ID QR code" style={{
    width: qr.dimension * unit, height: qr.dimension * unit, backgroundColor: "white", alignSelf: "center"
  }}>{runs}</View>;
}

export function StudentIdCard({ student, className }: { student: SchoolData["students"][number]; className: string }) {
  async function output(mode: "print" | "save") {
    try {
      const html = studentIdDocument(student, className);
      if (mode === "print") await printDocument(html);
      else if (await saveDocument(html, "student-id-" + student.id) === "downloaded")
        Alert.alert("ID card saved", "The PDF was saved to your selected folder.");
    } catch (error) {
      Alert.alert("ID card unavailable", error instanceof Error ? error.message : "Please try again.");
    }
  }
  return <View style={styles.section}>
    <Text accessibilityRole="header" style={styles.heading}>Student ID card</Text>
    <View style={styles.card}>
      <View style={styles.header}><Icon name="school-outline" size={25} /><Text style={styles.school}>Tauheed School</Text></View>
      <Text style={styles.name}>{student.name}</Text>
      <Text style={styles.label}>Class · {className}</Text>
      <Text style={styles.label}>Roll · {student.roll}</Text>
      <QrCode id={student.id} />
      <Text style={styles.id}>Student ID · {student.id}</Text>
    </View>
    <Button secondary icon="print-outline" label="Print ID card" onPress={() => { void output("print"); }} />
    <Button secondary icon="download-outline" label={Platform.OS === "android" ? "Save ID card PDF" : "Save or share ID card PDF"}
      onPress={() => { void output("save"); }} />
  </View>;
}
const styles = StyleSheet.create({
  section: { gap: 12 },
  heading: { fontSize: 18, fontWeight: "800", color: C.ink },
  card: { backgroundColor: "white", borderWidth: 1, borderColor: "#d5d1ee", borderRadius: 16, padding: 16, gap: 5 },
  header: { flexDirection: "row", alignItems: "center", gap: 8, borderBottomWidth: 2, borderColor: "#6051cf", paddingBottom: 10 },
  school: { fontSize: 18, fontWeight: "800", color: C.ink },
  name: { fontSize: 21, fontWeight: "800", color: C.ink, marginTop: 8 },
  label: { fontSize: 14, color: C.ink },
  id: { fontSize: 11, color: C.muted, borderTopWidth: 1, borderColor: "#d5d1ee", paddingTop: 8 }
});
