#!/usr/bin/env bash
set -euo pipefail
if [[ $# != 2 ]]; then
  echo "Usage: bash scripts/build-reminder-probe.sh DISPOSABLE_KEYSTORE OUTPUT_APK" >&2
  exit 2
fi
cd "$(dirname "$0")/.."
keystore=$(realpath "$1")
output=$(realpath -m "$2")
sdk=${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}
if [[ -z "$sdk" ]]; then echo "Set ANDROID_HOME or ANDROID_SDK_ROOT" >&2; exit 2; fi
tools="$sdk/build-tools/37.0.0"
android_jar="$sdk/platforms/android-37.0/android.jar"
for file in "$tools/aapt2" "$tools/d8" "$tools/zipalign" "$tools/apksigner" "$android_jar"; do
  test -e "$file" || { echo "Missing Android SDK file: $file" >&2; exit 2; }
done
keytool -list -v -keystore "$keystore" -storepass android -alias androiddebugkey |
  grep -F 'CN=Mend Disposable Verification' >/dev/null || {
    echo "Use only the disposable verification signer" >&2; exit 2;
  }
temporary_directory=$(mktemp -d)
trap 'rm -rf "$temporary_directory"' EXIT
mkdir -p "$temporary_directory/classes" "$temporary_directory/dex" "$(dirname "$output")"
javac --release 8 -classpath "$android_jar" -d "$temporary_directory/classes" \
  scripts/reminder-probe/ProbeInstrumentation.java
"$tools/d8" --min-api 26 --lib "$android_jar" --output "$temporary_directory/dex" \
  "$temporary_directory/classes/dev/mend/reminderprobe/ProbeInstrumentation.class"
"$tools/aapt2" link -I "$android_jar" --manifest scripts/reminder-probe/AndroidManifest.xml \
  -o "$temporary_directory/unsigned.apk"
zip -q -j "$temporary_directory/unsigned.apk" "$temporary_directory/dex/classes.dex"
"$tools/zipalign" -f 4 "$temporary_directory/unsigned.apk" "$temporary_directory/aligned.apk"
"$tools/apksigner" sign --ks "$keystore" --ks-key-alias androiddebugkey \
  --ks-pass pass:android --key-pass pass:android --out "$output" "$temporary_directory/aligned.apk"
"$tools/apksigner" verify "$output"
echo "Signed test-only probe: $output"
