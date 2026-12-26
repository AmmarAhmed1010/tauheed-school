import React, { useMemo, useState } from "react";
import { Alert, PixelRatio, Platform, StyleSheet, Text, View } from "react-native";
import { Button, Icon } from "../../ui/kit";
import { colors as C } from "../../ui/theme";
import type { SchoolData } from "../../types/school";
import { scanBarcode } from "./scan-barcode";
import { printDocument, saveDocument, studentIdDocument } from "./documents";

// The student's Code 128 barcode, the same one the website prints. Each bar
// unit is a whole number of screen pixels so the bars stay sharp.
function Barcode({ code }: { code: string }) {
  const barcode = useMemo(() => scanBarcode(code), [code]);
  const [space, setSpace] = useState(0);
  const ratio = PixelRatio.get();
  const unit = space ? Math.max(1, Math.floor(space * ratio / barcode.width)) / ratio : 0;
  return <View style={styles.barcodeBox} onLayout={event => setSpace(event.nativeEvent.layout.width)}>
    {unit > 0 && <View accessible accessibilityLabel={`Student barcode ${code}`}
      style={{ width: barcode.width * unit, height: 56, backgroundColor: "white" }}>
      {barcode.bars.map(bar => <View key={bar.x} style={{ position: "absolute", top: 0, bottom: 0, backgroundColor: "black",
        left: bar.x * unit, width: bar.width * unit }} />)}
    </View>}
    <Text style={styles.code}>{code}</Text>
  </View>;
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
      {student.scanCode ? <Barcode code={student.scanCode} />
        : <Text style={styles.label}>The barcode appears once the student is saved.</Text>}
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
  barcodeBox: { alignSelf: "stretch", alignItems: "center", gap: 4, marginTop: 8 },
  code: { fontSize: 13, letterSpacing: 1.5, color: C.ink, fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace" },
  id: { fontSize: 11, color: C.muted, borderTopWidth: 1, borderColor: "#d5d1ee", paddingTop: 8 }
});
