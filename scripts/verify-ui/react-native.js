// Browser-only adapter. Scale the actual screen StyleSheet typography to
// approximate enlarged text. Android's font scaling needs device validation.
import {
  StyleSheet as original,
  useWindowDimensions as useWebWindowDimensions,
} from "react-native-web";
export * from "react-native-web";

const scale = Number(new URLSearchParams(location.search).get("scale") || 1);

export function useWindowDimensions() {
  const dimensions = useWebWindowDimensions();
  return { ...dimensions, fontScale: dimensions.fontScale * scale };
}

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

// Native alerts are rendered by the browser harness for interaction checks.
export const Alert = {
  alert(title, message, buttons = []) {
    window.dispatchEvent(
      new CustomEvent("mend-alert", { detail: { title, message, buttons } }),
    );
  },
};

// The browser harness remains active throughout a simulated screen visit.
export const AppState = {
  addEventListener() {
    return { remove() {} };
  },
};
