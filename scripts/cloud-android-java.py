#!/usr/bin/env python3
"""Prepare scoped Java settings for the managed Cloud proxy without bypassing TLS."""

import hashlib
import os
from pathlib import Path
import re
import shlex
import shutil
import subprocess
import sys
import tempfile
from urllib.parse import urlsplit

PROXY_PROPERTIES = {
    "http.proxyHost", "http.proxyPort", "https.proxyHost", "https.proxyPort",
    "javax.net.ssl.trustStore", "javax.net.ssl.trustStorePassword",
    "javax.net.ssl.trustStoreType",
}
OPTION_VARIABLES = ("JAVA_TOOL_OPTIONS", "JDK_JAVA_OPTIONS", "_JAVA_OPTIONS", "GRADLE_OPTS")
PEM = re.compile(rb"-----BEGIN CERTIFICATE-----.*?-----END CERTIFICATE-----", re.S)


class ConfigurationError(Exception):
    """A safe diagnostic that never includes proxy credentials or certificate data."""


def run_checked(command):
    result = subprocess.run(command, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    if result.returncode:
        raise ConfigurationError("Could not validate or import the managed proxy CA bundle")
    return result.stdout


def without_managed_properties(value):
    parts = shlex.split(value)
    return [part for part in parts if not (
        part.startswith("-D") and part[2:].split("=", 1)[0] in PROXY_PROPERTIES
    )]


def prepare_legacy():
    # Older Cloud sessions use the fixed proxy endpoint and system CA store.
    # Fill only missing settings, respecting explicit JVM and Gradle options.
    try:
        proxy = urlsplit(os.environ.get("HTTPS_PROXY") or os.environ.get("https_proxy") or "")
        if proxy.hostname != "proxy" or proxy.port != 8080 or proxy.username is not None:
            return
    except ValueError:
        return
    existing = set()
    for variable in OPTION_VARIABLES:
        for option in shlex.split(os.environ.get(variable, "")):
            if option.startswith("-D"):
                existing.add(option[2:].split("=", 1)[0])
    properties = {}
    if not existing.intersection({"http.proxyHost", "http.proxyPort", "https.proxyHost", "https.proxyPort"}):
        properties.update({
            "http.proxyHost": "proxy", "http.proxyPort": "8080",
            "https.proxyHost": "proxy", "https.proxyPort": "8080",
        })
    system_store = Path("/etc/ssl/certs/java/cacerts")
    trust_properties = {
        "javax.net.ssl.trustStore", "javax.net.ssl.trustStorePassword", "javax.net.ssl.trustStoreType",
    }
    if system_store.is_file() and not existing.intersection(trust_properties):
        properties.update({
            "javax.net.ssl.trustStore": str(system_store),
            "javax.net.ssl.trustStorePassword": "changeit",
        })
    additions = ["-D%s=%s" % item for item in properties.items() if item[0] not in existing]
    if additions:
        options = shlex.split(os.environ.get("JAVA_TOOL_OPTIONS", "")) + additions
        print("export JAVA_TOOL_OPTIONS=" + shlex.quote(shlex.join(options)))


def prepare():
    if not os.environ.get("CODEX_PROXY_CERT"):
        prepare_legacy()
        return
    bundle_path = Path(os.environ["CODEX_PROXY_CERT"])
    proxy = urlsplit(os.environ.get("HTTPS_PROXY") or os.environ.get("https_proxy") or "")
    if (proxy.scheme != "http" or not proxy.hostname or not proxy.port or
            proxy.username is not None or proxy.password is not None or
            proxy.path not in ("", "/") or proxy.query or proxy.fragment or
            not re.fullmatch(r"[a-zA-Z0-9._:-]+", proxy.hostname)):
        raise ConfigurationError("Managed Java proxy must be an HTTP host and port without credentials")
    bundle = bundle_path.read_bytes()
    certs = PEM.findall(bundle)
    if not certs or PEM.sub(b"", bundle).strip():
        raise ConfigurationError("Managed proxy certificate bundle is not a PEM certificate bundle")
    base = Path("/etc/ssl/certs/java/cacerts")
    if not base.is_file():
        base = Path(os.environ["JAVA_HOME"]) / "lib/security/cacerts"
    keytool = Path(os.environ["JAVA_HOME"]) / "bin/keytool"
    root = Path(os.environ["MEND_TOOLCHAIN_ROOT"]).resolve()
    root.mkdir(parents=True, exist_ok=True)
    digest = hashlib.sha256(base.read_bytes() + b"\0" + bundle).hexdigest()
    store = root / ("java-cacerts-" + digest + ".jks")
    with tempfile.TemporaryDirectory(prefix=".java-trust-", dir=root) as temporary:
        temporary = Path(temporary)
        cert_files = []
        for index, cert in enumerate(certs):
            cert_file = temporary / ("ca-%d.pem" % index)
            cert_file.write_bytes(cert + b"\n")
            details = run_checked(["openssl", "x509", "-in", str(cert_file), "-noout", "-text"])
            if b"CA:TRUE" not in details:
                raise ConfigurationError("Managed proxy bundle contains a non-CA certificate")
            run_checked(["openssl", "verify", "-partial_chain", "-CAfile", str(bundle_path), str(cert_file)])
            cert_files.append(cert_file)
        if not store.exists():
            candidate = temporary / "cacerts"
            shutil.copyfile(base, candidate)
            candidate.chmod(0o600)
            for cert_file in cert_files:
                alias = "mend-codex-proxy-" + hashlib.sha256(cert_file.read_bytes()).hexdigest()
                run_checked([str(keytool), "-importcert", "-noprompt", "-alias", alias,
                             "-file", str(cert_file), "-keystore", str(candidate), "-storepass", "changeit"])
            os.replace(candidate, store)
        else:
            for cert_file in cert_files:
                alias = "mend-codex-proxy-" + hashlib.sha256(cert_file.read_bytes()).hexdigest()
                run_checked([str(keytool), "-list", "-alias", alias, "-keystore", str(store),
                             "-storepass", "changeit"])
    properties = {
        "http.proxyHost": proxy.hostname, "http.proxyPort": str(proxy.port),
        "https.proxyHost": proxy.hostname, "https.proxyPort": str(proxy.port),
        "javax.net.ssl.trustStore": str(store), "javax.net.ssl.trustStorePassword": "changeit",
    }
    # Only override stale proxy and trust settings in the managed Cloud context.
    # Preserve unrelated JVM options and leave the caller's global environment untouched.
    options = {}
    for variable in OPTION_VARIABLES:
        parts = without_managed_properties(os.environ.get(variable, ""))
        options[variable] = shlex.join(parts)
    java_properties = ["-D%s=%s" % item for item in properties.items()]
    options["JAVA_TOOL_OPTIONS"] = shlex.join(
        shlex.split(options["JAVA_TOOL_OPTIONS"]) + java_properties
    )
    options.update({
        "MEND_CLOUD_JAVA_PROXY_HOST": proxy.hostname,
        "MEND_CLOUD_JAVA_PROXY_PORT": str(proxy.port),
        "MEND_CLOUD_JAVA_TRUSTSTORE": str(store),
    })
    # The shell evaluates only fixed variable names and shell-quoted values.
    for name, value in options.items():
        print("export %s=%s" % (name, shlex.quote(value)) if value else "unset %s" % name)


def gradle_properties(path):
    host = os.environ.get("MEND_CLOUD_JAVA_PROXY_HOST")
    if not os.environ.get("CODEX_PROXY_CERT") or not host:
        return
    port = os.environ["MEND_CLOUD_JAVA_PROXY_PORT"]
    store = os.environ["MEND_CLOUD_JAVA_TRUSTSTORE"]
    properties = {
        "http.proxyHost": host, "http.proxyPort": port,
        "https.proxyHost": host, "https.proxyPort": port,
        "javax.net.ssl.trustStore": store, "javax.net.ssl.trustStorePassword": "changeit",
    }
    # The Android project is generated in the disposable checkout.
    with open(path, "a", encoding="utf-8") as output:
        output.write("\n# Scoped Cloud build Java settings\n")
        for key, value in properties.items():
            escaped = value.replace("\\", "\\\\").replace(" ", "\\ ")
            output.write("systemProp.%s=%s\n" % (key, escaped))


if __name__ == "__main__":
    try:
        if sys.argv[1:] == ["prepare"]:
            prepare()
        elif len(sys.argv) == 3 and sys.argv[1] == "gradle-properties":
            gradle_properties(sys.argv[2])
        else:
            raise ValueError("Expected prepare or gradle-properties <generated-file>")
    except ConfigurationError as error:
        print("Cloud Java configuration failed: " + str(error), file=sys.stderr)
        sys.exit(1)
    except (OSError, KeyError, ValueError) as error:
        # Never include proxy URLs, credentials, or certificate contents in diagnostics.
        print("Cloud Java configuration failed: " + type(error).__name__, file=sys.stderr)
        sys.exit(1)
