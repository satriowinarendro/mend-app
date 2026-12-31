import json
import os
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]

# The fake tools exercise the real archive and wrapper without installing
# dependencies, invoking Gradle, or creating a signed APK.
FAKE_TOOL = r'''#!/usr/bin/env python3
import json
import os
import sys
import zipfile
from pathlib import Path

name = Path(sys.argv[0]).name
args = sys.argv[1:]
with open(os.environ["STUB_LOG"], "a") as log:
    log.write(json.dumps({"tool": name, "args": args,
                          "variant": os.environ.get("MEND_BUILD_VARIANT"),
                          "native_jobs": os.environ.get("CMAKE_BUILD_PARALLEL_LEVEL"),
                          "makeflags": os.environ.get("MAKEFLAGS")}) + "\n")
if name == "npm" and args[:2] == ["run", "verify:ui"]:
    if os.environ.get("STUB_UI_FAIL"):
        sys.exit(3)
    output = Path(os.environ["MEND_UI_OUTPUT_DIR"])
    output.mkdir()
    (output / "run.json").write_text(json.dumps({
        "revision": os.environ["MEND_UI_SOURCE_COMMIT"], "workingTreeChanged": False
    }))
elif name == "npx" and args[:3] == ["expo", "install", "--check"]:
    case = os.environ.get("STUB_EXPO_CASE")
    counter = Path(os.environ["STUB_LOG"] + ".expo-count")
    attempt = int(counter.read_text()) + 1 if counter.exists() else 1
    counter.write_text(str(attempt))
    if case == "timeout-always" or (case == "timeout-once" and attempt == 1):
        print("Error: HTTP Proxy timed out")
        sys.exit(4)
    if case == "mismatch-timeout":
        print("Found outdated dependencies\nError: HTTP Proxy timed out")
        sys.exit(1)
    if os.environ.get("STUB_EXPO_FAIL"):
        print("Synthetic compatibility failure")
        sys.exit(4)
elif name == "npx" and args[:2] == ["expo", "prebuild"]:
    app = Path("android/app")
    app.mkdir(parents=True)
    (app / "build.gradle").write_text("    defaultConfig {\n    }\n")
    (Path("android") / "gradle.properties").touch()
    (Path("android") / "gradlew").symlink_to(Path(os.environ["STUB_BIN"]) / "gradle-wrapper")
elif name == "gradlew":
    abi = next(arg.split("=", 1)[1] for arg in args if arg.startswith("-PreactNativeArchitectures="))
    apk = Path("app/build/outputs/apk/release/app-release.apk")
    apk.parent.mkdir(parents=True)
    with zipfile.ZipFile(apk, "w") as archive:
        for arch in abi.split(","):
            archive.writestr("lib/" + arch + "/libtest.so", b"synthetic")
'''


class CloudBuildWrapperTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.addCleanup(self.temporary.cleanup)
        self.root = Path(self.temporary.name)
        self.repo = self.root / "repo"
        self.scripts = self.repo / "scripts"
        self.scripts.mkdir(parents=True)
        for filename in ("build-cloud-apk.sh", "cloud-android-env.sh", "cloud-build-resources.py",
                         "cloud-android-java.sh", "cloud-android-java.py"):
            shutil.copy2(ROOT / "scripts" / filename, self.scripts / filename)
        for filename in ("check-cloud-android.sh", "prepare-verification.sh",
                         "check-reminders.sh"):
            (self.scripts / filename).write_text("#!/bin/sh\nexit 0\n")
            (self.scripts / filename).chmod(0o755)
        (self.scripts / "audit-apk.py").write_text(
            "import os, sys, json\n"
            "with open(os.environ['STUB_LOG'], 'a') as f:\n"
            "    f.write(json.dumps({'tool':'audit','args':sys.argv[1:]}) + '\\n')\n"
        )
        bin_dir = self.root / "bin"
        bin_dir.mkdir()
        for name in ("npm", "npx", "node", "gradle-wrapper", "sleep"):
            tool = bin_dir / name
            tool.write_text(FAKE_TOOL)
            tool.chmod(0o755)
        self.log = self.root / "calls.jsonl"
        self.env = {
            key: value for key, value in os.environ.items()
            if not key.startswith(("MEND_", "ANDROID_", "CODEX_", "GRADLE_"))
            and not key.lower().endswith("_proxy")
            and key not in ("JAVA_HOME", "JAVA_TOOL_OPTIONS")
        }
        self.env.update({
            "PATH": str(bin_dir) + os.pathsep + os.environ["PATH"],
            "STUB_BIN": str(bin_dir), "STUB_LOG": str(self.log),
            "MEND_TOOLCHAIN_ROOT": str(self.root / "toolchain"),
            "MEND_CACHE_ROOT": str(self.root / "cache"),
            "MEND_WORK_ROOT": str(self.root / "work"),
            "MEND_ARTIFACT_DIR": str(self.root / "apks"),
            "MEND_UI_ARTIFACT_DIR": str(self.root / "ui"),
            "MEND_CPU_AFFINITY": "0",
        })
        for args in (
            ["git", "init", "-q"], ["git", "add", "."],
            ["git", "-c", "user.name=Test", "-c", "user.email=test@example.invalid",
             "-c", "commit.gpgsign=false", "commit", "-qm", "fixture"],
        ):
            subprocess.run(args, cwd=self.repo, check=True, capture_output=True)
        self.commit = subprocess.check_output(
            ["git", "rev-parse", "HEAD"], cwd=self.repo, text=True
        ).strip()

    def build(self, *args, **overrides):
        return subprocess.run(
            ["bash", "scripts/build-cloud-apk.sh", *args],
            cwd=self.repo, env={**self.env, **overrides},
            text=True, capture_output=True,
        )

    def calls(self):
        return [json.loads(line) for line in self.log.read_text().splitlines()] if self.log.exists() else []

    def test_strict_stops_at_live_expo_failure(self):
        result = self.build("--strict", STUB_EXPO_FAIL="1")
        self.assertEqual(result.returncode, 4, result.stderr)
        self.assertIn("Strict verification stopped", result.stderr)
        self.assertFalse(any(c["args"][:2] == ["run", "typecheck"] for c in self.calls()))
        self.assertFalse(list((self.root / "apks").glob("*.apk")))

    def test_expo_timeout_retries_then_succeeds(self):
        result = self.build("--strict", STUB_EXPO_CASE="timeout-once")
        self.assertEqual(result.returncode, 0, result.stderr + result.stdout)
        calls = self.calls()
        self.assertEqual(sum(c["args"][:3] == ["expo", "install", "--check"] for c in calls), 2)
        self.assertTrue(any(c["tool"] == "sleep" for c in calls))

    def test_expo_timeout_exhaustion_stops_strict(self):
        result = self.build("--strict", STUB_EXPO_CASE="timeout-always")
        self.assertEqual(result.returncode, 4, result.stderr)
        self.assertEqual(sum(c["args"][:3] == ["expo", "install", "--check"] for c in self.calls()), 3)
        self.assertFalse(list((self.root / "apks").glob("*.apk")))

    def test_expo_mismatch_is_not_retried_even_with_timeout(self):
        result = self.build("--strict", STUB_EXPO_CASE="mismatch-timeout")
        self.assertEqual(result.returncode, 1, result.stderr)
        self.assertEqual(sum(c["args"][:3] == ["expo", "install", "--check"] for c in self.calls()), 1)

    def test_conservative_profile_and_explicit_overrides(self):
        (self.scripts / "cloud-build-resources.py").write_text("print('conservative')\n")
        result = self.build("--strict")
        self.assertEqual(result.returncode, 0, result.stderr + result.stdout)
        gradle = next(c for c in self.calls() if c["tool"] == "gradlew")
        self.assertIn("--max-workers=1", gradle["args"])
        self.assertIn("-Dorg.gradle.jvmargs=-Xmx1536m -XX:MaxMetaspaceSize=768m -XX:ActiveProcessorCount=2", gradle["args"])
        self.assertEqual(gradle["native_jobs"], "1")
        self.assertEqual(gradle["makeflags"], "-j1")
        self.log.unlink()
        result = self.build("--strict", MEND_GRADLE_WORKERS="3",
                            MEND_GRADLE_JVM_ARGS="-Xmx1g", CMAKE_BUILD_PARALLEL_LEVEL="4",
                            MAKEFLAGS="-j4")
        self.assertEqual(result.returncode, 0, result.stderr + result.stdout)
        gradle = next(c for c in self.calls() if c["tool"] == "gradlew")
        self.assertIn("--max-workers=3", gradle["args"])
        self.assertIn("-Dorg.gradle.jvmargs=-Xmx1g", gradle["args"])
        self.assertEqual(gradle["native_jobs"], "4")
        self.assertEqual(gradle["makeflags"], "-j4")

    def test_diagnostic_variant_continues_and_audits(self):
        result = self.build(MEND_BUILD_VARIANT="verification", STUB_EXPO_FAIL="1")
        self.assertEqual(result.returncode, 0, result.stderr + result.stdout)
        self.assertIn("continuing with the unchanged lockfile", result.stdout)
        self.assertEqual(len(list((self.root / "apks").glob("mend-verification-*.apk"))), 1)
        audit = next(c for c in self.calls() if c["tool"] == "audit")
        self.assertIn("--verification", audit["args"])
        self.assertFalse((self.root / "ui").exists())

    def test_strict_ui_persists_provenance_outside_apk_directory(self):
        result = self.build("--strict", "--ui", self.commit)
        self.assertEqual(result.returncode, 0, result.stderr + result.stdout)
        evidence = list((self.root / "ui").glob("ui-*/run.json"))
        self.assertEqual(len(evidence), 1)
        self.assertEqual(json.loads(evidence[0].read_text())["revision"], self.commit)
        calls = self.calls()
        ui = next(i for i, c in enumerate(calls) if c["args"] == ["run", "verify:ui"])
        native = next(i for i, c in enumerate(calls) if c["args"][:2] == ["expo", "prebuild"])
        self.assertLess(ui, native)
        self.assertEqual(len(list((self.root / "apks").glob("*.apk"))), 1)

    def test_ui_failure_prevents_native_build(self):
        result = self.build("--strict", "--ui", STUB_UI_FAIL="1")
        self.assertNotEqual(result.returncode, 0)
        self.assertFalse(any(c["args"][:2] == ["expo", "prebuild"] for c in self.calls()))
        self.assertFalse((self.root / "ui").exists())

    def test_strict_rejects_variant_and_public_ui_directory(self):
        result = self.build("--strict", MEND_BUILD_VARIANT="verification")
        self.assertEqual(result.returncode, 2)
        self.assertIn("canonical app ID", result.stderr)
        result = self.build("--ui", MEND_UI_ARTIFACT_DIR=str(self.root / "apks" / "ui"))
        self.assertEqual(result.returncode, 2)
        self.assertIn("outside the APK artifact directory", result.stderr)

    def test_sibling_discovery_and_overrides(self):
        for name in ("mend-cloud-toolchain", "mend-cloud-cache", "mend-gradle-home", "mend-artifacts"):
            (self.root / name).mkdir()
        env = {key: value for key, value in self.env.items()
               if not key.startswith("MEND_") and key != "GRADLE_USER_HOME"}
        command = (
            'source "$1"; printf "%s\\n" "$MEND_TOOLCHAIN_ROOT" "$MEND_CACHE_ROOT" '
            '"$GRADLE_USER_HOME" "$MEND_ARTIFACT_DIR"'
        )
        def paths(current):
            return subprocess.check_output(
                ["bash", "-c", command, "test", str(self.scripts / "cloud-android-env.sh")],
                env=current, text=True,
            ).splitlines()
        self.assertEqual(paths(env), [str(self.root / name) for name in (
            "mend-cloud-toolchain", "mend-cloud-cache", "mend-gradle-home", "mend-artifacts"
        )])
        override = {**env, "MEND_CACHE_ROOT": str(self.root / "custom-cache"),
                    "MEND_ARTIFACT_DIR": str(self.root / "custom-apks")}
        self.assertEqual(paths(override)[2:], [
            str(self.root / "custom-cache" / "gradle"), str(self.root / "custom-apks")
        ])


if __name__ == "__main__":
    unittest.main()
