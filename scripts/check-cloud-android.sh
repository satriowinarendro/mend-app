#!/usr/bin/env bash
# Check the local toolchain without installing packages or accepting licenses.
set -euo pipefail
for tool in node npm java javac python3 sdkmanager aapt2 apkanalyzer apksigner; do
  command -v "$tool" >/dev/null || {
    echo "Missing $tool. Run scripts/setup-cloud-android.sh first." >&2
    exit 1
  }
done
[[ "$(node --version)" == "v24.24.0" ]] || { echo 'Expected Node 24.24.0.' >&2; exit 1; }
[[ "$(npm --version)" == "11.21.3" ]] || { echo 'Expected npm 11.21.3.' >&2; exit 1; }
[[ "$(javac --version)" == "javac 21.0.13.1" ]] || { echo 'Expected JDK 21.0.13.1.' >&2; exit 1; }
[[ "$(sdkmanager --version)" == "20.0" ]] || { echo 'Expected Android command-line tools 20.0.' >&2; exit 1; }
if ! grep -Eq '^[[:xdigit:]]{40}$' "$ANDROID_HOME/licenses/android-sdk-license" 2>/dev/null; then
  echo 'Android SDK license record missing or invalid. Run scripts/setup-cloud-android.sh to review required terms.' >&2
  exit 1
fi
for path in \
  "$ANDROID_HOME/platforms/android-37.0/android.jar" \
  "$ANDROID_HOME/ndk/27.1.12297006/source.properties" \
  "$ANDROID_HOME/platform-tools/source.properties"; do
  [[ -f "$path" ]] || { echo "Missing pinned SDK component: $path. Run scripts/setup-cloud-android.sh first." >&2; exit 1; }
done
for path in \
  "$ANDROID_HOME/cmdline-tools/20.0/bin/sdkmanager" \
  "$ANDROID_HOME/cmdline-tools/20.0/bin/apkanalyzer" \
  "$ANDROID_HOME/build-tools/37.0.0/aapt2" \
  "$ANDROID_HOME/build-tools/37.0.0/apksigner" \
  "$ANDROID_HOME/build-tools/36.0.0/aapt2" \
  "$ANDROID_HOME/platform-tools/adb" \
  "$ANDROID_HOME/cmake/3.22.1/bin/cmake"; do
  [[ -x "$path" ]] || { echo "Missing pinned SDK tool: $path. Run scripts/setup-cloud-android.sh first." >&2; exit 1; }
done
installed="$(sdkmanager --list_installed --sdk_root="$ANDROID_HOME")"
for package in 'platforms;android-37.0' 'build-tools;37.0.0' 'build-tools;36.0.0' \
  'platform-tools' 'ndk;27.1.12297006' 'cmake;3.22.1'; do
  if ! awk -F'|' -v expected="$package" '{ gsub(/^[[:space:]]+|[[:space:]]+$/, "", $1); if ($1 == expected) found=1 } END { exit !found }' <<<"$installed"; then
    echo "Missing registered SDK package: $package. Run scripts/setup-cloud-android.sh first." >&2
    exit 1
  fi
done
for version in 36.0.0 37.0.0; do
  grep -Fqx "Pkg.Revision=$version" "$ANDROID_HOME/build-tools/$version/source.properties" || {
    echo "Unexpected Android build-tools revision at $ANDROID_HOME/build-tools/$version." >&2
    exit 1
  }
done
grep -Eq '^Pkg\.Revision=[0-9]+([.][0-9]+)*[[:space:]]*$' "$ANDROID_HOME/platform-tools/source.properties" || {
  echo 'Android platform-tools revision is missing or invalid.' >&2
  exit 1
}
echo 'Pinned Cloud Android toolchain is ready.'
