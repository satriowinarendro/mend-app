"""Inspect the disposable release-like APK. Requires Android SDK command tools."""
import argparse
import hashlib
import re
import subprocess
import sys
import xml.etree.ElementTree as ET
import zipfile

sys.dont_write_bytecode = True
from reminder_manifest import audit_reminder_manifest

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("apk")
parser.add_argument("keystore", nargs="?", help="Disposable verification keystore")
parser.add_argument("--signer-sha256", help="Expected owner certificate SHA-256 fingerprint")
parser.add_argument("--version-code", type=int, help="Expected Android versionCode")
parser.add_argument("--version-name", help="Expected Android versionName")
parser.add_argument("--verification", action="store_true",
                    help="Expect the separate Mend Verification application ID")
args = parser.parse_args()
apk, keystore = args.apk, args.keystore
if bool(keystore) == bool(args.signer_sha256):
    parser.error("provide exactly one disposable keystore or --signer-sha256")
if args.signer_sha256 and (args.verification or args.version_code is None or args.version_name is None):
    parser.error("owner signing requires a version code and name and cannot use --verification")
application_id = (
    "dev.mend.foundation.verification" if args.verification else "dev.mend.foundation"
)


def run(*args: str) -> str:
    return subprocess.check_output(args, text=True)


def require(condition: bool, message: str) -> None:
    if not condition:
        raise SystemExit(message)


def resolve_xml_resource(reference: str | None, expected_name: str) -> str:
    """Resolve a manifest XML resource through the compiled resource table."""
    require(reference is not None, f"Missing manifest reference for {expected_name}")

    name = f"xml/{expected_name}"
    resource_ids = [rid for rid, names in app_resource_names.items() if name in names]
    require(len(resource_ids) == 1, f"Missing or ambiguous resource {name}")

    numeric_reference = re.fullmatch(r"@(?:ref/)?(0x[0-9a-fA-F]{8})", reference)
    if numeric_reference:
        rid = int(numeric_reference.group(1), 16)
        require(
            app_resource_names.get(rid) == {name},
            f"Manifest reference does not resolve to {name}",
        )
    else:
        symbolic_reference = re.fullmatch(r"@xml/([A-Za-z0-9_]+)", reference)
        require(
            symbolic_reference is not None and symbolic_reference.group(1) == expected_name,
            f"Unexpected manifest reference for {expected_name}: {reference}",
        )

    output = run(
        "apkanalyzer", "resources", "value", "--config", "default",
        "--type", "xml", "--name", expected_name,
        "--package", application_id, apk,
    )
    paths = [line.strip() for line in output.splitlines() if line.strip()]
    require(len(paths) == 1, f"Ambiguous compiled path for {name}")
    path = paths[0]
    parts = path.split("/")
    require(
        path.startswith("res/")
        and "\\" not in path
        and "\x00" not in path
        and path.endswith(".xml")
        and all(part not in {"", ".", ".."} for part in parts),
        f"Invalid compiled XML resource path for {name}",
    )
    with zipfile.ZipFile(apk) as archive:
        matches = sum(info.filename == path for info in archive.infolist())
    require(matches == 1, f"Missing or ambiguous APK entry for {name}")
    return run("apkanalyzer", "resources", "xml", "--file", path, apk)


manifest = ET.fromstring(run("apkanalyzer", "manifest", "print", apk))
android = "{http://schemas.android.com/apk/res/android}"
require(manifest.get("package") == application_id, "Unexpected application ID")
if args.version_code is not None:
    require(manifest.get(android + "versionCode") == str(args.version_code), "Unexpected versionCode")
if args.version_name is not None:
    require(manifest.get(android + "versionName") == args.version_name, "Unexpected versionName")
if args.verification:
    require(
        "application-label:'Mend Verification'" in run("aapt2", "dump", "badging", apk).splitlines(),
        "Unexpected verification application label",
    )
permissions = {
    element.get(android + "name")
    for element in manifest
    if element.tag.startswith("uses-permission")
}
app = manifest.find("application")
require(app is not None, "Missing application")
if args.signer_sha256:
    require("application-label:'Mend'" in run("aapt2", "dump", "badging", apk).splitlines(),
            "Unexpected owner application label")
    require(re.fullmatch(r"@(?:(?:ref/)?0x[0-9a-fA-F]{8}|(?:[A-Za-z0-9_.]+:)?(?:mipmap|drawable)/[A-Za-z0-9_]+)",
                         app.get(android + "icon", "")) is not None,
            "Missing or unexpected owner launcher icon resource")
require(app.get(android + "debuggable") != "true", "Debuggable APK")
require(app.get(android + "allowBackup") == "false", "Automatic backup enabled")
try:
    audit_reminder_manifest(manifest)
except ValueError as error:
    raise SystemExit(str(error)) from error

resource_dump = run("aapt2", "dump", "resources", "--no-values", apk)
app_resource_names: dict[int, set[str]] = {}
in_app_package = False
for line in resource_dump.splitlines():
    package_match = re.fullmatch(r"Package name=(\S+) id=(?:0x)?[0-9a-fA-F]+", line.strip())
    if package_match:
        in_app_package = package_match.group(1) == application_id
        continue
    resource_match = re.fullmatch(
        rf"\s*resource (0x[0-9a-fA-F]{{8}}) (?:{re.escape(application_id)}:)?xml/([A-Za-z0-9_]+)\s*",
        line,
    )
    if in_app_package and resource_match:
        rid = int(resource_match.group(1), 16)
        app_resource_names.setdefault(rid, set()).add(f"xml/{resource_match.group(2)}")

domains = {
    "root", "file", "database", "sharedpref", "external", "device_root",
    "device_file", "device_database", "device_sharedpref",
}
for reference, expected_name, sections in [
    (app.get(android + "fullBackupContent"), "mend_backup_rules", ["."]),
    (
        app.get(android + "dataExtractionRules"),
        "mend_data_extraction_rules",
        ["cloud-backup", "device-transfer", "cross-platform-transfer"],
    ),
]:
    root = ET.fromstring(resolve_xml_resource(reference, expected_name))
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
digest_lines = [line for line in signing.splitlines() if "certificate SHA-256 digest:" in line]
require(digest_lines, "Missing verified signer certificate digest")
signer_digests = set()
for line in digest_lines:
    match = re.fullmatch(
        r"(?:V[1-4](?:\.\d+)? Signer(?: #\d+)?|Signer #\d+):?\s+"
        r"certificate SHA-256 digest:\s*([0-9a-fA-F:]+)\s*",
        line,
        re.IGNORECASE,
    )
    require(match is not None, "Unexpected verified signer certificate digest format")
    value = match.group(1)
    if ":" in value:
        require(
            re.fullmatch(r"(?:[0-9a-fA-F]{2}:){31}[0-9a-fA-F]{2}", value) is not None,
            "Malformed verified signer certificate digest",
        )
    else:
        require(
            re.fullmatch(r"[0-9a-fA-F]{64}", value) is not None,
            "Malformed verified signer certificate digest",
        )
    signer_digests.add(value.replace(":", "").lower())
require(len(signer_digests) == 1, "Multiple unrelated verified signer certificates")
if args.signer_sha256:
    require(re.fullmatch(r"[0-9a-fA-F]{64}|(?:[0-9a-fA-F]{2}:){31}[0-9a-fA-F]{2}", args.signer_sha256)
            is not None, "Malformed expected owner fingerprint")
    expected_signer = args.signer_sha256.replace(":", "").lower()
else:
    certificate = subprocess.check_output([
        "keytool", "-exportcert", "-keystore", keystore, "-storepass", "android",
        "-alias", "androiddebugkey",
    ])
    expected_signer = hashlib.sha256(certificate).hexdigest()
require(expected_signer == signer_digests.pop(), "Unexpected signer")
print("APK inspection passed: ID, privacy rules, embedded bundle and expected signer.")
print("Permissions:", ", ".join(sorted(p for p in permissions if p)))
print("APK SHA-256:", hashlib.file_digest(open(apk, "rb"), "sha256").hexdigest())
