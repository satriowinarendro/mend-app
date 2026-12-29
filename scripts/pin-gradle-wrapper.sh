#!/usr/bin/env bash
# Pin the Gradle distribution in the generated Android project.
set -euo pipefail
wrapper=android/gradle/wrapper/gradle-wrapper.properties
grep -q 'gradle-9.4.1-bin.zip' "$wrapper"
if grep -q '^distributionSha256Sum=' "$wrapper"; then
  echo 'Unexpected existing Gradle distribution checksum.' >&2
  exit 1
fi
printf '\n%s\n' 'distributionSha256Sum=2ab2958f2a1e51120c326cad6f385153bb11ee93b3c216c5fccebfdfbb7ec6cb' >> "$wrapper"
