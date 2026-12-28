import sys
import unittest
import xml.etree.ElementTree as ET
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from reminder_manifest import audit_reminder_manifest

FIXTURE = """<manifest xmlns:android="http://schemas.android.com/apk/res/android"
  package="dev.mend.foundation">
  <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
  <application><receiver android:name="dev.mend.reminders.ReminderReceiver"
    android:exported="false" /></application>
</manifest>"""


class ReminderManifestTests(unittest.TestCase):
    def test_private_receiver_and_permission(self):
        audit_reminder_manifest(ET.fromstring(FIXTURE))

    def test_rejects_missing_or_limited_permission(self):
        for fixture in (
            FIXTURE.replace("POST_NOTIFICATIONS", "OTHER"),
            FIXTURE.replace('POST_NOTIFICATIONS"', 'POST_NOTIFICATIONS" android:maxSdkVersion="32"'),
        ):
            with self.subTest(fixture=fixture), self.assertRaisesRegex(ValueError, "POST_NOTIFICATIONS"):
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
            FIXTURE.replace('android:exported="false"',
                            'android:exported="false" android:directBootAware="true"'),
            FIXTURE.replace("<application>", '<application android:directBootAware="true">'),
            FIXTURE.replace("</manifest>", '<instrumentation android:name="test" /></manifest>'),
        ):
            with self.subTest(fixture=fixture), self.assertRaises(ValueError):
                audit_reminder_manifest(ET.fromstring(fixture))


if __name__ == "__main__":
    unittest.main()
