import React from "react";
import { useRouter } from "expo-router";
import { AppLockSettingsScreen } from "../../src/screens/settings/AppLockSettingsScreen";
import {
  BackupScreen,
  DeleteAllScreen,
  RestoreBackupScreen,
} from "../../src/screens/settings/PrivacyScreens";
export function BrowserPrivacy({ mode }) {
  const router = useRouter();
  if (mode === "lock") return <AppLockSettingsScreen back={router.back} />;
  if (mode === "delete")
    return <DeleteAllScreen back={router.back} onReset={router.back} />;
  return <BackupScreen back={router.back} />;
}
export function BrowserRestore() {
  const router = useRouter();
  return <RestoreBackupScreen back={router.back} onReset={router.back} />;
}
