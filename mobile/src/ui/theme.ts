import { Ionicons } from "@expo/vector-icons";
import type { ComponentProps } from "react";

export type IconName = ComponentProps<typeof Ionicons>["name"];
export const colors = {
  background: "#F3F6F4",
  surface: "#FFFFFF",
  ink: "#183532",
  muted: "#526964",
  primary: "#08645C",
  deep: "#10483F",
  onPrimary: "#FFFFFF",
  soft: "#DDEFE8",
  line: "#D7E2DD",
  green: "#176044",
  greenSoft: "#DFF2E7",
  amber: "#765014",
  amberSoft: "#FFF0D5",
  red: "#A32D3D",
  redSoft: "#FBE5E7",
  overlay: "#10292388",
};
// One spacing scale for every screen and role, so margins and padding line up.
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, page: 20, card: 16, radius: 18 } as const;
export const sectionTints = ["#DDEFE8", "#E5EBFA", "#FAEED9", "#F4E4E8"] as const;
