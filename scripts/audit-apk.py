"""Inspect the disposable release-like APK. Requires Android SDK command tools."""
import hashlib
import re
import subprocess
import sys
import xml.etree.ElementTree as ET
import zipfile

apk, keystore = sys.argv[1:]


def run(*args: str) -> str:
    return subprocess.check_output(args, text=True)


def require(condition: bool, message: str) -> None:
    if not condition:
        raise SystemExit(message)


manifest = ET.fromstring(run("apkanalyzer", "manifest", "print", apk))
android = "{http://schemas.android.com/apk/res/android}"
require(manifest.get("package") == "dev.mend.foundation", "Unexpected application ID")
permissions = {
    element.get(android + "name")
    for element in manifest
    if element.tag.startswith("uses-permission")
}
for permission in (
    "android.permission.INTERNET",
    "android.permission.SCHEDULE_EXACT_ALARM",
    "android.permission.USE_EXACT_ALARM",
    "android.permission.RECEIVE_BOOT_COMPLETED",
    "android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS",
):
    require(permission not in permissions, f"Forbidden permission: {permission}")
app = manifest.find("application")
require(app is not None, "Missing application")
require(app.get(android + "debuggable") != "true", "Debuggable APK")
require(app.get(android + "allowBackup") == "false", "Automatic backup enabled")
require(app.get(android + "fullBackupContent") is not None, "Missing legacy backup rules")
require(app.get(android + "dataExtractionRules") is not None, "Missing extraction rules")

domains = {
    "root", "file", "database", "sharedpref", "external", "device_root",
    "device_file", "device_database", "device_sharedpref",
}
for resource, sections in [
    ("res/xml/mend_backup_rules.xml", ["."]),
    ("res/xml/mend_data_extraction_rules.xml", ["cloud-backup", "device-transfer", "cross-platform-transfer"]),
]:
    root = ET.fromstring(run("apkanalyzer", "resources", "xml", "--file", resource, apk))
    for section in sections:
        node = root if section == "." else root.find(section)
        require(node is not None, f"Missing {section}")
        if section == "cross-platform-transfer":
            require(node.get("platform") == "ios", "Unexpected cross-platform destination")
        excluded = {item.get("domain") for item in node.findall("exclude") if item.get("path") == "."}
        require(domains <= excluded, f"Incomplete exclusions in {section}")

with zipfile.ZipFile(apk) as archive:
    require("assets/index.android.bundle" in archive.namelist(), "Missing embedded JS bundle")

signing = run("apksigner", "verify", "--print-certs", apk)
match = re.search(r"Signer #1 certificate SHA-256 digest: ([0-9a-fA-F]+)", signing)
require(match is not None, "Missing verified signer")
certificate = subprocess.check_output([
    "keytool", "-exportcert", "-keystore", keystore, "-storepass", "android",
    "-alias", "androiddebugkey",
])
require(hashlib.sha256(certificate).hexdigest() == match.group(1).lower(), "Unexpected signer")
print("APK inspection passed: ID, privacy rules, embedded bundle and disposable signer.")
print("Permissions:", ", ".join(sorted(p for p in permissions if p)))
print("APK SHA-256:", hashlib.file_digest(open(apk, "rb"), "sha256").hexdigest())
