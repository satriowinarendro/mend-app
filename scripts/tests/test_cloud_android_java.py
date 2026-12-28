import importlib.util
import os
from pathlib import Path
import subprocess
import shutil
import sys
import tempfile
import unittest


HELPER = Path(__file__).resolve().parents[1] / "cloud-android-java.py"
SPEC = importlib.util.spec_from_file_location("cloud_android_java", HELPER)
MODULE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(MODULE)


class CloudJavaTests(unittest.TestCase):
    def test_removes_only_managed_properties(self):
        options = MODULE.without_managed_properties(
            "-Xmx1g -Dhttp.proxyHost=old -Dhttps.proxyPort=1234 "
            "-Djavax.net.ssl.trustStore=old -Dfile.encoding=UTF-8"
        )
        self.assertEqual(options, ["-Xmx1g", "-Dfile.encoding=UTF-8"])

    def test_rejects_proxy_credentials_without_disclosing_them(self):
        env = os.environ.copy()
        env.update(CODEX_PROXY_CERT="/not-used", HTTPS_PROXY="http://user:secret@localhost:1234")
        result = subprocess.run(
            [sys.executable, str(HELPER), "prepare"], env=env, capture_output=True, text=True
        )
        self.assertNotEqual(result.returncode, 0)
        self.assertNotIn("secret", result.stdout + result.stderr)
        self.assertIn("without credentials", result.stderr)

    def test_gradle_properties_are_only_written_for_managed_context(self):
        with tempfile.TemporaryDirectory() as directory:
            output = Path(directory) / "gradle.properties"
            output.write_text("existing=true\n")
            env = os.environ.copy()
            env.pop("CODEX_PROXY_CERT", None)
            env.update(
                MEND_CLOUD_JAVA_PROXY_HOST="localhost",
                MEND_CLOUD_JAVA_PROXY_PORT="1234",
                MEND_CLOUD_JAVA_TRUSTSTORE="/private path/cacerts",
            )
            command = [sys.executable, str(HELPER), "gradle-properties", str(output)]
            subprocess.run(command, env=env, check=True)
            self.assertEqual(output.read_text(), "existing=true\n")
            env["CODEX_PROXY_CERT"] = "/managed/bundle"
            subprocess.run(command, env=env, check=True)
            text = output.read_text()
            self.assertIn("systemProp.https.proxyPort=1234", text)
            self.assertIn("systemProp.javax.net.ssl.trustStore=/private\\ path/cacerts", text)

    @unittest.skipUnless(
        shutil.which("openssl") and shutil.which("keytool") and
        Path("/etc/ssl/certs/java/cacerts").is_file(),
        "requires OpenSSL, keytool and the system Java trust store",
    )
    def test_two_ca_bundle_and_cached_store(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            certificates = []
            for index in range(2):
                cert = root / f"ca-{index}.pem"
                subprocess.run([
                    "openssl", "req", "-x509", "-newkey", "ec",
                    "-pkeyopt", "ec_paramgen_curve:P-256", "-nodes", "-days", "1",
                    "-subj", f"/CN=Test CA {index}", "-addext", "basicConstraints=critical,CA:TRUE",
                    "-keyout", str(root / f"key-{index}.pem"), "-out", str(cert),
                ], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
                certificates.append(cert.read_bytes())
            bundle = root / "bundle.pem"
            bundle.write_bytes(b"".join(certificates))
            env = os.environ.copy()
            for name in MODULE.OPTION_VARIABLES:
                env.pop(name, None)
            env.update(
                CODEX_PROXY_CERT=str(bundle), HTTPS_PROXY="http://localhost:1234",
                JAVA_HOME=str(Path(shutil.which("keytool")).resolve().parents[1]),
                MEND_TOOLCHAIN_ROOT=str(root / "toolchain"),
                GRADLE_OPTS="-Dhttps.proxyHost=old -Xmx1g",
            )
            command = [sys.executable, str(HELPER), "prepare"]
            first = subprocess.run(command, env=env, capture_output=True, text=True, check=True)
            self.assertNotIn("proxyHost=old", first.stdout)
            self.assertIn("-Xmx1g", first.stdout)
            stores = list((root / "toolchain").glob("java-cacerts-*.jks"))
            self.assertEqual(len(stores), 1)
            self.assertEqual(stores[0].stat().st_mode & 0o777, 0o600)
            before = stores[0].stat().st_mtime_ns
            subprocess.run(command, env=env, capture_output=True, text=True, check=True)
            self.assertEqual(stores[0].stat().st_mtime_ns, before)

    def test_build_uses_archived_audit_and_checks(self):
        script = (HELPER.parent / "build-cloud-apk.sh").read_text()
        self.assertIn('python3 "$source_dir/scripts/audit-apk.py"', script)
        self.assertNotIn('python3 "$repo_root/scripts/audit-apk.py"', script)
        self.assertIn('if [[ -f scripts/check-reminders.sh ]]', script)
        self.assertLess(script.index('"$repo_root/scripts/check-cloud-android.sh"'), script.index('mkdir -p "$work_root"'))

    def test_legacy_proxy_fills_only_missing_settings(self):
        env = os.environ.copy()
        env.pop("CODEX_PROXY_CERT", None)
        for name in MODULE.OPTION_VARIABLES:
            env.pop(name, None)
        env.update(HTTPS_PROXY="http://proxy:8080", GRADLE_OPTS="-Dhttps.proxyHost=explicit")
        result = subprocess.run(
            [sys.executable, str(HELPER), "prepare"], env=env, capture_output=True, text=True, check=True
        )
        self.assertNotIn("-Dhttp.proxyHost=", result.stdout)
        self.assertNotIn("-Dhttps.proxyPort=", result.stdout)
        self.assertNotIn("-Dhttps.proxyHost=", result.stdout)
        self.assertEqual(env["GRADLE_OPTS"], "-Dhttps.proxyHost=explicit")
        env["GRADLE_OPTS"] = "-Djavax.net.ssl.trustStore=/custom/store"
        result = subprocess.run(
            [sys.executable, str(HELPER), "prepare"], env=env, capture_output=True, text=True, check=True
        )
        self.assertIn("-Dhttp.proxyHost=proxy", result.stdout)
        self.assertIn("-Dhttps.proxyPort=8080", result.stdout)
        self.assertNotIn("-Djavax.net.ssl.trustStorePassword=", result.stdout)
        self.assertNotIn("-Djavax.net.ssl.trustStore=", result.stdout)

    def test_unmanaged_shell_preserves_explicit_options(self):
        env = os.environ.copy()
        env.pop("CODEX_PROXY_CERT", None)
        env["HTTPS_PROXY"] = "http://unmanaged.example:8080"
        env["GRADLE_OPTS"] = "-Dhttps.proxyHost=explicit"
        shell = (
            'source "$1"; cloud_android_prepare_java; '
            '[[ "$GRADLE_OPTS" == "-Dhttps.proxyHost=explicit" ]]'
        )
        subprocess.run(
            ["bash", "-c", shell, "test", str(HELPER.with_suffix(".sh"))],
            env=env, check=True,
        )


if __name__ == "__main__":
    unittest.main()
