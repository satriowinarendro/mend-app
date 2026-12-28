import { Platform } from "react-native";

export const colors = {
  canvas: "#FCFBF7",
  text: "#173C38",
  action: "#00695D",
  onAction: "#FFFFFF",
  mint: "#E2F2EB",
  peach: "#FAE7D7",
  clay: "#9B492C",
  surface: "#FFFFFF",
  muted: "#49635E",
  border: "#A5B7AF",
  focus: "#00695D",
  pending: "#6D521B",
  warning: "#86401F",
  destructive: "#A12F28",
  snackbar: "#163D37",
  snackbarAction: "#B0EFDA",
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  base: 16,
  lg: 24,
  xl: 32,
} as const;
export const radius = { card: 20, control: 12 } as const;

// Android embeds the file names through the Expo font config plugin.
export const fonts = {
  body: Platform.select({
    ios: "DMSans-Regular",
    default: "DMSans_400Regular",
  }),
  strong: Platform.select({
    ios: "DMSans-SemiBold",
    default: "DMSans_600SemiBold",
  }),
  heading: Platform.select({ ios: "Lora-Medium", default: "Lora_500Medium" }),
};
