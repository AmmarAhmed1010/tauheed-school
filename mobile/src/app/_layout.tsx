import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { SchoolProvider } from "../state/SchoolProvider";

export default function Layout() {
  return <SafeAreaProvider><SchoolProvider>
    <StatusBar style="dark" />
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: "#f4f5fb" } }} />
  </SchoolProvider></SafeAreaProvider>;
}
