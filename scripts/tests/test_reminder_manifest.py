import sys
import unittest
import xml.etree.ElementTree as ET
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from reminder_manifest import FORBIDDEN_PERMISSIONS, audit_reminder_manifest

FIXTURE = """<manifest xmlns:android="http://schemas.android.com/apk/res/android"
  package="dev.mend.foundation">
  <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
  <uses-permission android:name="android.permission.SCHEDULE_EXACT_ALARM" />
  <uses-permission android:name="android.permission.RECEIVE_BOOT_COMPLETED" />
  <application><receiver android:name="dev.mend.reminders.ReminderReceiver"
    android:exported="false" />
    <receiver android:name="dev.mend.reminders.ReminderRecoveryReceiver"
      android:exported="false" android:directBootAware="false">
      <intent-filter>
        <action android:name="android.intent.action.BOOT_COMPLETED" />
        <action android:name="android.intent.action.MY_PACKAGE_REPLACED" />
      </intent-filter>
    </receiver></application>
</manifest>"""


class ReminderManifestTests(unittest.TestCase):
    def test_private_receiver_and_permission(self):
        audit_reminder_manifest(ET.fromstring(FIXTURE))

    def test_rejects_missing_or_limited_permission(self):
        for fixture in (
            FIXTURE.replace("POST_NOTIFICATIONS", "OTHER"),
            FIXTURE.replace('POST_NOTIFICATIONS"', 'POST_NOTIFICATIONS" android:maxSdkVersion="32"'),
            FIXTURE.replace("SCHEDULE_EXACT_ALARM", "OTHER_EXACT_ALARM"),
            FIXTURE.replace("RECEIVE_BOOT_COMPLETED", "OTHER_BOOT"),
            FIXTURE.replace('RECEIVE_BOOT_COMPLETED"', 'RECEIVE_BOOT_COMPLETED" android:maxSdkVersion="32"'),
            FIXTURE.replace('SCHEDULE_EXACT_ALARM"', 'SCHEDULE_EXACT_ALARM" android:maxSdkVersion="32"'),
            FIXTURE.replace("</manifest>", '<uses-permission android:name="android.permission.SCHEDULE_EXACT_ALARM" /></manifest>'),
            FIXTURE.replace('uses-permission android:name="android.permission.SCHEDULE_EXACT_ALARM"',
                            'uses-permission-sdk-23 android:name="android.permission.SCHEDULE_EXACT_ALARM"'),
        ):
            with self.subTest(fixture=fixture), self.assertRaisesRegex(ValueError, "Expected one unrestricted"):
                audit_reminder_manifest(ET.fromstring(fixture))

    def test_rejects_missing_exported_or_implicit_receiver(self):
        for fixture in (
            FIXTURE.replace("ReminderReceiver", "OtherReceiver"),
            FIXTURE.replace('android:exported="false"', 'android:exported="true"'),
            FIXTURE.replace('android:exported="false"', ""),
            FIXTURE.replace('android:exported="false" />',
                            'android:exported="false"><intent-filter /></receiver>'),
            FIXTURE.replace("</application>",
                            '<receiver android:name="dev.mend.reminders.ReminderReceiver" '
                            'android:exported="false" /></application>'),
            FIXTURE.replace('android:exported="false"',
                            'android:exported="false" android:process=":other"'),
            FIXTURE.replace('android:exported="false" />',
                            'android:exported="false" android:directBootAware="true" />'),
            FIXTURE.replace("<application>", '<application android:directBootAware="true">'),
            FIXTURE.replace("</manifest>", '<instrumentation android:name="test" /></manifest>'),
        ):
            with self.subTest(fixture=fixture), self.assertRaises(ValueError):
                audit_reminder_manifest(ET.fromstring(fixture))

    def test_rejects_unsafe_recovery_receiver(self):
        for fixture in (
            FIXTURE.replace("ReminderRecoveryReceiver", "OtherReceiver"),
            FIXTURE.replace('android:directBootAware="false"', 'android:directBootAware="true"'),
            FIXTURE.replace('android:directBootAware="false"', 'android:process=":other"'),
            FIXTURE.replace('android:directBootAware="false"', 'android:exported="true"').replace(
                'android:exported="false" android:exported="true"', 'android:exported="true"'),
            FIXTURE.replace("MY_PACKAGE_REPLACED", "LOCKED_BOOT_COMPLETED"),
            FIXTURE.replace("MY_PACKAGE_REPLACED", "BOOT_COMPLETED"),
            FIXTURE.replace("<intent-filter>", '<intent-filter android:priority="999">'),
            FIXTURE.replace("</intent-filter>", '<data android:scheme="package" /></intent-filter>'),
            FIXTURE.replace("</application>",
                            '<receiver android:name="dev.mend.reminders.ReminderRecoveryReceiver" '
                            'android:exported="false" /></application>'),
        ):
            with self.subTest(fixture=fixture), self.assertRaises(ValueError):
                audit_reminder_manifest(ET.fromstring(fixture))

    def test_rejects_bypass_and_network_permissions(self):
        for permission in FORBIDDEN_PERMISSIONS:
            for tag in ("uses-permission", "uses-permission-sdk-23"):
                fixture = FIXTURE.replace("</manifest>", f'<{tag} android:name="{permission}" /></manifest>')
                with self.subTest(permission=permission, tag=tag), self.assertRaisesRegex(ValueError, "Forbidden permission"):
                    audit_reminder_manifest(ET.fromstring(fixture))


if __name__ == "__main__":
    unittest.main()
