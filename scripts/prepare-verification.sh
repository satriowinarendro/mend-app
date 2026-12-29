#!/usr/bin/env bash
set -euo pipefail
# Only the disposable, generated Android project is modified.
test -d android/app
bash scripts/pin-gradle-wrapper.sh
rm -f android/app/debug.keystore
keytool -genkeypair -noprompt -storetype JKS -keystore android/app/debug.keystore \
  -storepass android -keypass android -alias androiddebugkey -keyalg RSA -keysize 2048 \
  -validity 2 -dname 'CN=Mend Disposable Verification' >/dev/null 2>&1
