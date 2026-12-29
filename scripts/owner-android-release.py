#!/usr/bin/env python3
"""Guard and sign a locally built Android release with an owner-held key."""

import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import stat
import subprocess
import sys


def require(condition: bool, message: str) -> None:
    if not condition:
        raise SystemExit(message)


def fingerprint(value: str) -> str:
    require(
        re.fullmatch(r"[0-9a-fA-F]{64}|(?:[0-9a-fA-F]{2}:){31}[0-9a-fA-F]{2}", value) is not None,
        "Provide the owner's complete SHA-256 certificate fingerprint.",
    )
    return value.replace(":", "").lower()


def private_file(value: str, forbidden: list[Path]) -> Path:
    path = Path(value)
    require(path.is_absolute(), "Owner credential paths must be absolute.")
    try:
        metadata = path.lstat()
        resolved = path.resolve(strict=True)
    except OSError:
        raise SystemExit("An owner credential file is missing or inaccessible.") from None
    require(stat.S_ISREG(metadata.st_mode), "Owner credentials must be regular files, not symlinks.")
    require(metadata.st_uid == os.getuid() and metadata.st_mode & 0o077 == 0,
            "Owner credential files must be owned by you and have no group or other access.")
    require(metadata.st_nlink == 1, "Owner credential files must not be hard linked.")
    require(not any(resolved.is_relative_to(root.resolve()) for root in forbidden),
            "Keep owner credentials outside the repository, build work and artifact directories.")
    return resolved


def settings(forbidden: list[Path]) -> tuple[Path, str, str, Path | None, Path | None]:
    env = os.environ
    allowed = {"MEND_OWNER_KEYSTORE", "MEND_OWNER_KEY_ALIAS", "MEND_OWNER_CERT_SHA256",
               "MEND_OWNER_STORE_PASSWORD_FILE", "MEND_OWNER_KEY_PASSWORD_FILE", "MEND_OWNER_ARTIFACT_DIR"}
    require(not any(name.startswith("MEND_OWNER_") and name not in allowed for name in env),
            "Unknown owner signing setting. Never supply passwords in environment variables.")
    require(not env.get("MEND_BUILD_VARIANT"), "Owner releases cannot use a development or verification variant.")
    require(not env.get("MEND_KEEP_FAILED_BUILD"), "Owner releases cannot retain failed build scratch.")
    key = private_file(env.get("MEND_OWNER_KEYSTORE", ""), forbidden)
    alias = env.get("MEND_OWNER_KEY_ALIAS", "")
    require(re.fullmatch(r"[A-Za-z0-9_.-]+", alias) is not None and
            re.search(r"debug|disposable|verification", alias, re.I) is None,
            "Provide a non-debug owner key alias.")
    pin = fingerprint(env.get("MEND_OWNER_CERT_SHA256", ""))
    store_pass = (private_file(env["MEND_OWNER_STORE_PASSWORD_FILE"], forbidden)
                  if env.get("MEND_OWNER_STORE_PASSWORD_FILE") else None)
    key_pass = (private_file(env["MEND_OWNER_KEY_PASSWORD_FILE"], forbidden)
                if env.get("MEND_OWNER_KEY_PASSWORD_FILE") else None)
    require(key_pass is None or store_pass is not None, "Supply the store password file with a key password file.")
    return key, alias, pin, store_pass, key_pass


def check_version(source: Path) -> None:
    config = json.loads((source / "app.json").read_text())["expo"]
    android = config["android"]
    require(android.get("package") == "dev.mend.foundation", "Unexpected owner application ID.")
    code = android.get("versionCode")
    require(type(code) is int and 0 < code <= 2147483647, "Invalid Android versionCode.")
    require(isinstance(config.get("version"), str) and bool(config["version"].strip()), "Missing versionName.")
    previous = os.environ.get("MEND_PREVIOUS_VERSION_CODE", "")
    require(re.fullmatch(r"[0-9]{1,10}", previous) is not None,
            "Provide the highest previously installed compatible versionCode, or 0 for a first release.")
    require(code > int(previous), "versionCode must exceed the previous compatible release.")


def verify_key(key: Path, alias: str, pin: str, store_pass: Path | None) -> None:
    command = ["keytool", "-exportcert", "-keystore", str(key), "-alias", alias]
    if store_pass:
        command += ["-storepass:file", str(store_pass)]
    # Capture only the public certificate. Passwords are read by keytool.
    cert = subprocess.check_output(command, stderr=subprocess.DEVNULL if store_pass else None)
    require(hashlib.sha256(cert).hexdigest() == pin, "Owner certificate fingerprint does not match.")
    subject = subprocess.check_output(["keytool", "-printcert"], input=cert, env={**os.environ, "LC_ALL": "C"})
    owner = next((line for line in subject.decode("utf-8", errors="replace").splitlines()
                  if line.startswith("Owner:")), "")
    require(bool(owner) and not re.search(r"android\s*debug|androiddebugkey|disposable|verification", owner, re.I),
            "Debug or disposable signing certificates are not allowed.")


def prepare_gradle(path: Path) -> None:
    source = path.read_text()
    blocks = list(re.finditer(r"(?ms)^        release\s*\{\n.*?^        \}", source))
    require(len(blocks) == 1, "Unexpected generated release build type; refusing to change signing.")
    block = blocks[0]
    replacement, count = re.subn(r"(?m)^([ \t]*)signingConfig[ \t]+signingConfigs\.debug[ \t]*$",
                                  r"\1signingConfig null", block.group())
    require(count == 1, "Unexpected generated release signing config; refusing to continue.")
    path.write_text(source[:block.start()] + replacement + source[block.end():])


def sign(unsigned: Path, output: Path, key: Path, alias: str,
         store_pass: Path | None, key_pass: Path | None) -> None:
    require(unsigned.is_file() and not output.exists(), "Expected a fresh unsigned release APK.")
    aligned = output.with_suffix(".aligned.apk")
    require(not aligned.exists(), "Unexpected existing aligned APK.")
    try:
        subprocess.run(["zipalign", "-P", "16", "-f", "4", str(unsigned), str(aligned)], check=True)
        command = ["apksigner", "sign", "--ks", str(key), "--ks-key-alias", alias]
        if store_pass:
            command += ["--ks-pass", f"file:{store_pass}"]
        if key_pass:
            command += ["--key-pass", f"file:{key_pass}"]
        subprocess.run([*command, "--out", str(output), str(aligned)], check=True,
                       stderr=subprocess.DEVNULL if store_pass else None)
        subprocess.run(["zipalign", "-c", "-P", "16", "4", str(output)], check=True)
    finally:
        aligned.unlink(missing_ok=True)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    check = commands.add_parser("check")
    check.add_argument("source", type=Path)
    check.add_argument("forbidden", type=Path, nargs="+")
    prepare = commands.add_parser("prepare")
    prepare.add_argument("gradle", type=Path)
    signing = commands.add_parser("sign")
    signing.add_argument("unsigned", type=Path)
    signing.add_argument("output", type=Path)
    signing.add_argument("forbidden", type=Path, nargs="+")
    args = parser.parse_args()
    if args.command == "prepare":
        prepare_gradle(args.gradle)
    elif args.command == "check":
        repo, work, output = (path.resolve() for path in args.forbidden)
        require(not output.is_relative_to(repo) and not repo.is_relative_to(output) and
                not output.is_relative_to(work) and not work.is_relative_to(output),
                "Keep owner outputs separate from the repository and build work.")
        diagnostic = os.environ.get("MEND_ARTIFACT_DIR")
        if diagnostic:
            diagnostic_path = Path(diagnostic).resolve()
            require(not output.is_relative_to(diagnostic_path) and not diagnostic_path.is_relative_to(output),
                    "Use an owner output directory separate from diagnostic artifacts.")
        metadata = output.stat()
        require(metadata.st_uid == os.getuid() and metadata.st_mode & 0o077 == 0,
                "The owner output directory must be owned by you and have no group or other access.")
        key, alias, pin, store_pass, _ = settings(args.forbidden)
        require(store_pass is not None or sys.stdin.isatty(),
                "Use an interactive terminal or an owner-local password file.")
        check_version(args.source)
        verify_key(key, alias, pin, store_pass)
    else:
        key, alias, pin, store_pass, key_pass = settings(args.forbidden)
        verify_key(key, alias, pin, store_pass)
        sign(args.unsigned, args.output, key, alias, store_pass, key_pass)


if __name__ == "__main__":
    try:
        main()
    except (OSError, subprocess.CalledProcessError):
        raise SystemExit("Owner signing tool failed. Check the local key, password and Android tools.") from None
