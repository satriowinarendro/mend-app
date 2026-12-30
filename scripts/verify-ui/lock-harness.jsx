// Render the real lock gate against synthetic device authentication and storage.
import React, { useLayoutEffect } from "react";
import { Text } from "react-native";
import { AppLockGate } from "../../src/runtime/AppLock.tsx";
import { setForeground } from "../../src/runtime/sessionState";

export function BrowserLock() {
  useLayoutEffect(() => {
    setForeground(true, true);
  }, []);
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        display: "flex",
        flexDirection: "column",
      }}
    >
      <AppLockGate>
        <Text>Synthetic protected content</Text>
      </AppLockGate>
    </div>
  );
}
