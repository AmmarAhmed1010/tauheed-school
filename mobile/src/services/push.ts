import { Platform } from "react-native";
import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
// AndroidImportance reaches the package index through an `export *`, which the
// lint resolver cannot follow as a namespace member.
import { AndroidImportance } from "expo-notifications";

// Attendance, notices and leave decisions arrive as push notifications. The app
// asks for permission once, after sign-in, and gives the token up on sign-out so
// a shared device stops notifying whoever used it last.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

const platform = () => (Platform.OS === "ios" ? "ios" : Platform.OS === "android" ? "android" : "web");

// Returns the device's Expo token, or null when notifications are unavailable:
// a simulator, a declined prompt, or a build without a project id. Every caller
// treats null as "carry on without notifications".
export async function devicePushToken(): Promise<{ token: string; platform: string } | null> {
  try {
    if (Platform.OS === "android")
      await Notifications.setNotificationChannelAsync("default", {
        name: "School notices",
        importance: AndroidImportance.DEFAULT,
      });
    const existing = await Notifications.getPermissionsAsync();
    const granted = existing.granted
      || (existing.canAskAgain && (await Notifications.requestPermissionsAsync()).granted);
    if (!granted) return null;
    // Expo needs the EAS project id to mint a token for a standalone build.
    const projectId = Constants.expoConfig?.extra?.eas?.projectId
      || Constants.easConfig?.projectId;
    if (!projectId) return null;
    const result = await Notifications.getExpoPushTokenAsync({ projectId });
    return result.data ? { token: result.data, platform: platform() } : null;
  } catch {
    return null;
  }
}
