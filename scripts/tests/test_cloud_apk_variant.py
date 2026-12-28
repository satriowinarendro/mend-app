import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


class CloudApkVariantTests(unittest.TestCase):
    def test_app_configuration_keeps_verification_separate(self):
        for variant, package, name in (
            ("", "dev.mend.foundation", "Mend"),
            ("development", "dev.mend.foundation.dev", "Mend"),
            ("verification", "dev.mend.foundation.verification", "Mend Verification"),
        ):
            with self.subTest(variant=variant):
                env = {**os.environ, "MEND_BUILD_VARIANT": variant}
                result = subprocess.check_output(
                    ["node", "-e", "console.log(JSON.stringify(require('./app.config.js')()))"],
                    cwd=ROOT, env=env, text=True,
                )
                config = json.loads(result)
                self.assertEqual(config["android"]["package"], package)
                self.assertEqual(config["name"], name)
                self.assertIn(["expo-sqlite", {"useSQLCipher": True}], config["plugins"])
                if variant != "development":
                    self.assertIn("android.permission.INTERNET", config["android"]["blockedPermissions"])

    def test_audit_accepts_only_the_explicitly_selected_id(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            analyzer = root / "apkanalyzer"
            analyzer.write_text(
                '#!/bin/sh\nprintf \'<manifest package="%s" />\' "$TEST_PACKAGE"\n'
            )
            analyzer.chmod(0o755)
            aapt = root / "aapt2"
            aapt.write_text("#!/bin/sh\nprintf \"application-label:'Mend Verification'\\n\"\n")
            aapt.chmod(0o755)
            for package, verification, expected in (
                ("dev.mend.foundation", False, "Missing application"),
                ("dev.mend.foundation.verification", True, "Missing application"),
                ("dev.mend.foundation.verification", False, "Unexpected application ID"),
                ("dev.mend.foundation", True, "Unexpected application ID"),
                ("dev.mend.foundation.other", True, "Unexpected application ID"),
            ):
                with self.subTest(package=package, verification=verification):
                    env = {**os.environ, "TEST_PACKAGE": package,
                           "PATH": directory + os.pathsep + os.environ["PATH"]}
                    command = [sys.executable, str(ROOT / "scripts/audit-apk.py"), "test.apk", "test.jks"]
                    if verification:
                        command.append("--verification")
                    result = subprocess.run(command, env=env, capture_output=True, text=True)
                    self.assertNotEqual(result.returncode, 0)
                    self.assertIn(expected, result.stderr)

    def test_cloud_build_rejects_development_variant(self):
        env = {**os.environ, "MEND_BUILD_VARIANT": "development"}
        result = subprocess.run(
            ["bash", "scripts/build-cloud-apk.sh"], cwd=ROOT, env=env,
            capture_output=True, text=True,
        )
        self.assertEqual(result.returncode, 2)
        self.assertIn("unset or verification", result.stderr)


if __name__ == "__main__":
    unittest.main()
