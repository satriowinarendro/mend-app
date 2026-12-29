"""Check the reminder declarations in a merged Android manifest."""

ANDROID = "{http://schemas.android.com/apk/res/android}"
RECEIVER = "dev.mend.reminders.ReminderReceiver"
RECOVERY_RECEIVER = "dev.mend.reminders.ReminderRecoveryReceiver"
POST_NOTIFICATIONS = "android.permission.POST_NOTIFICATIONS"
SCHEDULE_EXACT_ALARM = "android.permission.SCHEDULE_EXACT_ALARM"
RECEIVE_BOOT_COMPLETED = "android.permission.RECEIVE_BOOT_COMPLETED"
RECOVERY_ACTIONS = {
    "android.intent.action.BOOT_COMPLETED",
    "android.intent.action.MY_PACKAGE_REPLACED",
}
FORBIDDEN_PERMISSIONS = {
    "android.permission.INTERNET",
    "android.permission.USE_EXACT_ALARM",
    "android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS",
    "android.permission.USE_FULL_SCREEN_INTENT",
    "android.permission.ACCESS_NOTIFICATION_POLICY",
}


def audit_reminder_manifest(manifest):
    for node in manifest:
        if node.tag.startswith("uses-permission") and node.get(ANDROID + "name") in FORBIDDEN_PERMISSIONS:
            raise ValueError(f"Forbidden permission: {node.get(ANDROID + 'name')}")
    for permission in (POST_NOTIFICATIONS, SCHEDULE_EXACT_ALARM, RECEIVE_BOOT_COMPLETED):
        declarations = [node for node in manifest
                        if node.tag.startswith("uses-permission") and node.get(ANDROID + "name") == permission]
        if (len(declarations) != 1 or declarations[0].tag != "uses-permission" or
                declarations[0].get(ANDROID + "maxSdkVersion") is not None):
            raise ValueError(f"Expected one unrestricted {permission.rsplit('.', 1)[-1]} permission")

    app = manifest.find("application")
    if app is None:
        raise ValueError("Missing application")
    if manifest.find("instrumentation") is not None:
        raise ValueError("Regular APK must not contain instrumentation")
    if app.get(ANDROID + "directBootAware") not in (None, "false"):
        raise ValueError("Application must not be direct-boot aware")
    package = manifest.get("package", "")

    def qualified_name(name):
        return package + name if name.startswith(".") else name

    receivers = [
        node for node in app.findall("receiver")
        if qualified_name(node.get(ANDROID + "name", "")) == RECEIVER
    ]
    if len(receivers) != 1:
        raise ValueError("Expected exactly one reminder receiver")
    receiver = receivers[0]
    if receiver.get(ANDROID + "exported") != "false":
        raise ValueError("Reminder receiver must be private")
    if receiver.get(ANDROID + "directBootAware") not in (None, "false"):
        raise ValueError("Reminder receiver must not be direct-boot aware")
    if receiver.get(ANDROID + "process") is not None:
        raise ValueError("Reminder receiver must use the application process")
    if receiver.find("intent-filter") is not None:
        raise ValueError("Reminder receiver must not accept implicit broadcasts")

    recovery = [node for node in app.findall("receiver")
                if qualified_name(node.get(ANDROID + "name", "")) == RECOVERY_RECEIVER]
    if len(recovery) != 1:
        raise ValueError("Expected exactly one reminder recovery receiver")
    receiver = recovery[0]
    if (receiver.get(ANDROID + "exported") != "false" or
            receiver.get(ANDROID + "directBootAware") not in (None, "false") or
            receiver.get(ANDROID + "process") is not None or
            receiver.get(ANDROID + "permission") is not None or
            receiver.get(ANDROID + "enabled") == "false"):
        raise ValueError("Reminder recovery receiver must be private and credential-protected")
    filters = receiver.findall("intent-filter")
    if len(filters) != 1 or filters[0].attrib:
        raise ValueError("Reminder recovery receiver must have one unmodified intent filter")
    actions = filters[0].findall("action")
    if (len(actions) != len(RECOVERY_ACTIONS) or len(list(filters[0])) != len(actions) or
            {action.get(ANDROID + "name") for action in actions} != RECOVERY_ACTIONS or
            any(set(action.attrib) != {ANDROID + "name"} or len(list(action)) for action in actions)):
        raise ValueError("Unexpected reminder recovery actions")
