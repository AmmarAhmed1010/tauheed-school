import React from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors as C } from "./theme";
import { SheetHeader } from "./kit";

export function MobileSheet({ title, subtitle, onClose, children }: {
  title: string; subtitle?: string; onClose: () => void; children: React.ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return <Modal visible transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
    <KeyboardAvoidingView style={sheet.overlay} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Pressable accessibilityRole="button" accessibilityLabel="Dismiss sheet" onPress={onClose} style={StyleSheet.absoluteFill} />
      <View style={[sheet.panel, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <View accessible={false} style={sheet.handle} />
        <SheetHeader title={title} subtitle={subtitle} onClose={onClose} />
        {children}
      </View>
    </KeyboardAvoidingView>
  </Modal>;
}
const sheet = StyleSheet.create({
  overlay: { flex: 1, justifyContent: "flex-end", backgroundColor: C.overlay },
  panel: { maxHeight: "90%", backgroundColor: C.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, overflow: "hidden" },
  handle: { alignSelf: "center", marginTop: 9, width: 36, height: 4, borderRadius: 4, backgroundColor: C.line },
});
