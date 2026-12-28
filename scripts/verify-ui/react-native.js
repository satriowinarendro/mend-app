// Browser-only adapter. Scale the actual screen StyleSheet typography to
// approximate enlarged text. Android's font scaling needs device validation.
import { StyleSheet as original } from "react-native-web";
export * from "react-native-web";

const scale = Number(new URLSearchParams(location.search).get("scale") || 1);

export const StyleSheet = {
  ...original,
  create(styles) {
    return original.create(
      Object.fromEntries(
        Object.entries(styles).map(([key, value]) => [
          key,
          {
            ...value,
            ...(value.fontSize ? { fontSize: value.fontSize * scale } : {}),
            ...(value.lineHeight
              ? { lineHeight: value.lineHeight * scale }
              : {}),
          },
        ]),
      ),
    );
  },
};
