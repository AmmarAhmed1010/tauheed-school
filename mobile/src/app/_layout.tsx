import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { SchoolProvider } from "../state/SchoolProvider";
import { colors as C } from "../ui/theme";

export default function Layout() {
  return <SafeAreaProvider><SchoolProvider>
    <StatusBar style="dark" />
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.background } }}>
      <Stack.Screen name="workspace/[section]" options={{ animation: "none" }} />
    </Stack>
  </SchoolProvider></SafeAreaProvider>;
}
