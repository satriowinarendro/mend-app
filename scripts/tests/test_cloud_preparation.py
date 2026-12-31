import contextlib
import importlib.util
import io
import os
from pathlib import Path
import subprocess
import tempfile
import unittest
from unittest.mock import patch


SCRIPTS = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location("cloud_build_resources", SCRIPTS / "cloud-build-resources.py")
RESOURCES = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(RESOURCES)


class CloudPreparationTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.addCleanup(self.temporary.cleanup)
        self.root = Path(self.temporary.name)
        self.bin = self.root / "bin"
        self.bin.mkdir()
        self.sdk = self.root / "sdk"
        self.sdk.mkdir()
        self.env = {
            **os.environ,
            "PATH": str(self.bin) + os.pathsep + os.environ["PATH"],
            "ANDROID_HOME": str(self.sdk),
            "MEND_TOOLCHAIN_ROOT": str(self.root / "toolchain"),
            "MEND_CACHE_ROOT": str(self.root / "cache"),
        }
        for key in ("CODEX_PROXY_CERT", "JAVA_HOME", "ANDROID_SDK_ROOT"):
            self.env.pop(key, None)

    def executable(self, path, content="#!/bin/sh\nexit 0\n"):
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(content)
        path.chmod(0o755)

    def prepare_sdk(self):
        for tool, output in (
            ("node", "v24.24.0"), ("npm", "11.21.3"),
            ("javac", "javac 21.0.13.1"), ("java", "unused"),
            ("aapt2", "unused"), ("apkanalyzer", "unused"), ("apksigner", "unused"),
        ):
            self.executable(self.bin / tool, f"#!/bin/sh\necho '{output}'\n")
        package_list = self.root / "packages"
        package_list.write_text("\n".join(f"  {name} | installed" for name in (
            "platforms;android-37.0", "build-tools;37.0.0", "build-tools;36.0.0",
            "platform-tools", "ndk;27.1.12297006", "cmake;3.22.1",
        )))
        self.executable(self.bin / "sdkmanager",
                        f"#!/bin/sh\nif [ \"$1\" = --version ]; then echo 20.0; else cat '{package_list}'; fi\n")
        for path in (
            "cmdline-tools/20.0/bin/sdkmanager", "cmdline-tools/20.0/bin/apkanalyzer",
            "build-tools/36.0.0/aapt2", "build-tools/37.0.0/aapt2",
            "build-tools/37.0.0/apksigner", "platform-tools/adb", "cmake/3.22.1/bin/cmake",
        ):
            self.executable(self.sdk / path)
        for path, contents in (
            ("licenses/android-sdk-license", "a" * 40 + "\n"),
            ("platforms/android-37.0/android.jar", ""),
            ("ndk/27.1.12297006/source.properties", ""),
            ("build-tools/36.0.0/source.properties", "Pkg.Revision=36.0.0\n"),
            ("build-tools/37.0.0/source.properties", "Pkg.Revision=37.0.0\n"),
            ("platform-tools/source.properties", "Pkg.Revision=99.1.2\n"),
        ):
            target = self.sdk / path
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_text(contents)

    def test_preflight_accepts_unversioned_platform_tools_but_checks_required_tools(self):
        self.prepare_sdk()
        command = ["bash", str(SCRIPTS / "check-cloud-android.sh")]
        result = subprocess.run(command, env=self.env, text=True, capture_output=True)
        self.assertEqual(result.returncode, 0, result.stderr)
        (self.sdk / "build-tools/36.0.0/aapt2").unlink()
        result = subprocess.run(command, env=self.env, text=True, capture_output=True)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("Missing pinned SDK tool", result.stderr)

    def test_setup_cleans_only_created_temporary_paths_on_failure(self):
        toolchain = self.root / "toolchain"
        node_bin = toolchain / "node-v24.24.0/bin"
        self.executable(node_bin / "node", "#!/bin/sh\ncase \"$1\" in --version) echo v24.24.0;; *) echo 11.21.3;; esac\n")
        self.executable(node_bin / "npm")
        self.executable(self.bin / "sha256sum")
        self.executable(self.bin / "tar", "#!/bin/sh\ntouch \"$4/partial\"\nexit 1\n")
        self.executable(self.bin / "curl", "#!/bin/sh\nwhile [ \"$1\" != --output ]; do shift; done\nprintf data > \"$2\"\n")
        downloads = toolchain / "downloads"
        downloads.mkdir()
        preserved = downloads / "OpenJDK21U-jdk_x64_linux_hotspot_21.0.13.1_2.tar.gz"
        preserved.write_text("existing")
        command = ["bash", str(SCRIPTS / "setup-cloud-android.sh")]
        result = subprocess.run(command, env=self.env, text=True, capture_output=True)
        self.assertNotEqual(result.returncode, 0)
        self.assertEqual(preserved.read_text(), "existing")
        self.assertFalse(list(toolchain.glob(".extract.*")))
        preserved.unlink()
        result = subprocess.run(command, env=self.env, text=True, capture_output=True)
        self.assertNotEqual(result.returncode, 0)
        self.assertFalse(list(downloads.glob("*.part.*")))
        self.assertFalse(list(toolchain.glob(".extract.*")))

    def test_resource_profiles_report_without_blocking_low_space(self):
        output = io.StringIO()
        usage = type("Usage", (), {"free": 1024})()
        with patch.object(RESOURCES.shutil, "disk_usage", return_value=usage), contextlib.redirect_stderr(output):
            self.assertEqual(RESOURCES.resource_profile([("Work", str(self.root))], 2 * RESOURCES.GIB), "conservative")
            self.assertEqual(RESOURCES.resource_profile([("Work", str(self.root))], 5 * RESOURCES.GIB), "standard")
            self.assertEqual(RESOURCES.resource_profile([("Work", str(self.root))], None), "standard")
        self.assertIn("less than 5 GiB", output.getvalue())
        self.assertEqual(RESOURCES.existing_parent(self.root / "missing" / "child"), self.root)


if __name__ == "__main__":
    unittest.main()
