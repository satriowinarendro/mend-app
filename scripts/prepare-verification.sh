#!/usr/bin/env bash
set -euo pipefail
# Only the disposable, generated Android project is modified.
test -d android/app
grep -q "gradle-9.4.1-bin.zip" android/gradle/wrapper/gradle-wrapper.properties
checksum=2ab2958f2a1e51120c326cad6f385153bb11ee93b3c216c5fccebfdfbb7ec6cb
printf '\ndistributionSha256Sum=%s\n' "$checksum" >> android/gradle/wrapper/gradle-wrapper.properties
rm -f android/app/debug.keystore
keytool -genkeypair -noprompt -storetype JKS -keystore android/app/debug.keystore \
  -storepass android -keypass android -alias androiddebugkey -keyalg RSA -keysize 2048 \
  -validity 2 -dname 'CN=Mend Disposable Verification' >/dev/null 2>&1
