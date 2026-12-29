import hashlib
import importlib.util
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch


ROOT = Path(__file__).resolve().parents[2]
HELPER = ROOT / "scripts/owner-android-release.py"
SPEC = importlib.util.spec_from_file_location("owner_android_release", HELPER)
OWNER = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(OWNER)


class OwnerAndroidReleaseTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.repo = self.root / "repo"
        self.repo.mkdir()
        self.key = self.root / "key.p12"
        self.key.write_bytes(b"synthetic fixture, not a key")
        self.key.chmod(0o600)

    def test_private_files_reject_repo_symlinks_hardlinks_and_open_permissions(self):
        self.assertEqual(OWNER.private_file(str(self.key), [self.repo]), self.key)
        self.key.chmod(0o644)
        with self.assertRaises(SystemExit):
            OWNER.private_file(str(self.key), [self.repo])
        self.key.chmod(0o600)
        link = self.root / "link"
        link.symlink_to(self.key)
        with self.assertRaises(SystemExit):
            OWNER.private_file(str(link), [self.repo])
        link.unlink()
        os.link(self.key, link)
        with self.assertRaises(SystemExit):
            OWNER.private_file(str(self.key), [self.repo])
        link.unlink()
        with self.assertRaises(SystemExit):
            OWNER.private_file(str(self.key), [self.root])
        with self.assertRaises(SystemExit):
            OWNER.private_file("relative.p12", [self.repo])

    def test_version_must_increase_and_id_must_match(self):
        config = {"expo": {"version": "0.1.0", "android": {
            "package": "dev.mend.foundation", "versionCode": 2}}}
        app = self.repo / "app.json"
        app.write_text(json.dumps(config))
        with patch.dict(os.environ, {"MEND_PREVIOUS_VERSION_CODE": "1"}, clear=True):
            OWNER.check_version(self.repo)
        for previous in ("2", "3", "", "-1", "1.5"):
            with self.subTest(previous=previous), patch.dict(
                os.environ, {"MEND_PREVIOUS_VERSION_CODE": previous}, clear=True
            ), self.assertRaises(SystemExit):
                OWNER.check_version(self.repo)
        config["expo"]["android"]["package"] = "dev.mend.foundation.verification"
        app.write_text(json.dumps(config))
        with patch.dict(os.environ, {"MEND_PREVIOUS_VERSION_CODE": "1"}, clear=True), self.assertRaises(SystemExit):
            OWNER.check_version(self.repo)

    def test_certificate_pin_and_disposable_subject_are_rejected(self):
        cert = b"synthetic public certificate"
        pin = hashlib.sha256(cert).hexdigest()
        for subject, expected in ((b"Owner: CN=Mend Owner\n", True),
                                  (b"Owner: CN=Android Debug\n", False),
                                  (b"Owner: CN=Mend Disposable Verification\n", False),
                                  (b"unrecognized output", False)):
            with self.subTest(subject=subject), patch.object(
                OWNER.subprocess, "check_output", side_effect=[cert, subject]
            ):
                if expected:
                    OWNER.verify_key(self.key, "owner", pin, None)
                else:
                    with self.assertRaises(SystemExit):
                        OWNER.verify_key(self.key, "owner", pin, None)
        with patch.object(OWNER.subprocess, "check_output", return_value=cert), self.assertRaises(SystemExit):
            OWNER.verify_key(self.key, "owner", "0" * 64, None)

    def test_settings_reject_mixed_modes_and_raw_password_settings(self):
        base = {"MEND_OWNER_KEYSTORE": str(self.key), "MEND_OWNER_KEY_ALIAS": "owner",
                "MEND_OWNER_CERT_SHA256": "a" * 64}
        for extra in ({"MEND_BUILD_VARIANT": "verification"},
                      {"MEND_KEEP_FAILED_BUILD": "1"},
                      {"MEND_OWNER_KEY_ALIAS": "androiddebugkey"},
                      {"MEND_OWNER_CERT_SHA256": "ab"},
                      {"MEND_OWNER_PASSWORD": "synthetic"}):
            with self.subTest(extra=list(extra)), patch.dict(os.environ, {**base, **extra}, clear=True), self.assertRaises(SystemExit):
                OWNER.settings([self.repo])

    def test_prepare_only_changes_release_debug_signing(self):
        gradle = self.root / "build.gradle"
        original = ("    buildTypes {\n        debug {\n            signingConfig signingConfigs.debug\n"
                    "        }\n        release {\n            signingConfig signingConfigs.debug\n"
                    "            minifyEnabled true\n        }\n    }\n")
        gradle.write_text(original)
        OWNER.prepare_gradle(gradle)
        self.assertEqual(gradle.read_text(), original.replace(
            "        release {\n            signingConfig signingConfigs.debug",
            "        release {\n            signingConfig null"))
        with self.assertRaises(SystemExit):
            OWNER.prepare_gradle(gradle)

    def test_signing_aligns_before_signing_and_never_passes_password_values(self):
        unsigned = self.root / "unsigned.apk"
        unsigned.touch()
        password_file = self.root / "password-file"
        output = self.root / "release.apk"
        with patch.object(OWNER.subprocess, "run") as run:
            OWNER.sign(unsigned, output, self.key, "owner", password_file, None)
        calls = [call.args[0] for call in run.call_args_list]
        self.assertEqual([call[0] for call in calls], ["zipalign", "apksigner", "zipalign"])
        self.assertIn(f"file:{password_file}", calls[1])
        self.assertNotIn("pass:", " ".join(calls[1]))
        self.assertIn("-c", calls[2])

    def test_wrapper_rejects_diagnostic_and_mixed_settings_before_toolchain(self):
        base = {k: v for k, v in os.environ.items() if not k.startswith("MEND_")}
        for args, extra in ((["--owner-release"], {"MEND_BUILD_VARIANT": "verification"}),
                            ([], {"MEND_OWNER_CERT_SHA256": "a" * 64})):
            result = subprocess.run(["bash", "scripts/build-cloud-apk.sh", *args], cwd=ROOT,
                                    env={**base, **extra}, capture_output=True, text=True)
            self.assertEqual(result.returncode, 2)
            self.assertIn("owner", result.stderr.lower())

    def test_audit_rejects_wrong_version_before_other_tools(self):
        tool = self.root / "apkanalyzer"
        tool.write_text('#!/bin/sh\nprintf \'<manifest xmlns:android="http://schemas.android.com/apk/res/android" '
                        'package="dev.mend.foundation" android:versionCode="1" />\'\n')
        tool.chmod(0o755)
        result = subprocess.run([sys.executable, str(ROOT / "scripts/audit-apk.py"), "fake.apk",
                                 "--signer-sha256", "a" * 64, "--version-code", "2", "--version-name", "0.1.0"],
                                env={**os.environ, "PATH": str(self.root) + os.pathsep + os.environ["PATH"]},
                                capture_output=True, text=True)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("Unexpected versionCode", result.stderr)


if __name__ == "__main__":
    unittest.main()
