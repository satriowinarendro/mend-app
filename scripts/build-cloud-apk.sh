#!/usr/bin/env bash
set -euo pipefail

repo_root="$(git rev-parse --show-toplevel)"
# shellcheck source=scripts/cloud-android-env.sh
source "$repo_root/scripts/cloud-android-env.sh"

ref="${1:-HEAD}"
commit="$(git -C "$repo_root" rev-parse --verify --end-of-options "${ref}^{commit}")"
short_commit="${commit:0:12}"
work_root="${MEND_WORK_ROOT:-/dev/shm}"
artifact_root="${MEND_ARTIFACT_DIR:-/workspace/mend-artifacts}"
mkdir -p "$work_root" "$artifact_root"
work_dir="$(mktemp -d "$work_root/mend-${short_commit}.XXXXXXXX")"
artifact_stage=""
cleanup() {
  local status=$?
  trap - EXIT
  if [[ "$status" -ne 0 && "${MEND_KEEP_FAILED_BUILD:-0}" == "1" ]]; then
    echo "Failed build scratch kept at: $work_dir" >&2
  else
    rm -rf -- "$work_dir"
  fi
  if [[ -n "$artifact_stage" && -f "$artifact_stage" ]]; then
    rm -f -- "$artifact_stage"
  fi
  exit "$status"
}
trap cleanup EXIT

for tool in node npm javac python3 aapt2 apkanalyzer apksigner; do
  command -v "$tool" >/dev/null || { echo "Missing tool: $tool; run scripts/setup-cloud-android.sh first." >&2; exit 1; }
done
[[ "$(node --version)" == "v24.24.0" ]]
[[ "$(npm --version)" == "11.21.3" ]]
[[ "$(javac --version)" == "javac 21.0.13.1" ]]

source_dir="$work_dir/source"
mkdir "$source_dir"
git -C "$repo_root" archive --format=tar "$commit" | tar -xf - -C "$source_dir"
cd "$source_dir"
unset MEND_BUILD_VARIANT
npm ci --no-audit --no-fund --cache "$work_dir/npm-cache"
rm -rf "$work_dir/npm-cache"

# Keep the locked SDK packages for this diagnostic artifact. Report live patch
# drift, but do not modify package.json or package-lock.json.
compatibility_log="$work_dir/expo-install-check.log"
set +e
npx expo install --check >"$compatibility_log" 2>&1
compatibility_status=$?
set -e
if [[ "$compatibility_status" -eq 0 ]]; then
  echo 'Expo install check passed.'
else
  echo "Expo install check exited $compatibility_status; continuing with the unchanged lockfile for this diagnostic build:"
  cat "$compatibility_log"
fi

npm run typecheck
npm run lint
npm run format:check
npm test
npx expo prebuild --platform android --clean --no-install
bash scripts/prepare-verification.sh

architectures="${MEND_ANDROID_ARCHITECTURES:-arm64-v8a}"
if [[ ! "$architectures" =~ ^(armeabi-v7a|arm64-v8a|x86|x86_64)(,(armeabi-v7a|arm64-v8a|x86|x86_64))*$ ]]; then
  echo 'MEND_ANDROID_ARCHITECTURES must be a comma-separated list of armeabi-v7a, arm64-v8a, x86, or x86_64.' >&2
  exit 2
fi
python3 - "$source_dir/android/app/build.gradle" "$architectures" <<'PY'
import pathlib
import sys

build_file = pathlib.Path(sys.argv[1])
architectures = sys.argv[2].split(",")
text = build_file.read_text()
needle = "    defaultConfig {\n"
if text.count(needle) != 1:
    raise SystemExit(f"Expected one android defaultConfig block in {build_file}")
filters = ", ".join(f'"{abi}"' for abi in architectures)
insertion = f"    defaultConfig {{\n        ndk {{ abiFilters {filters} }}\n"
build_file.write_text(text.replace(needle, insertion, 1))
PY

gradle_args=(:app:assembleRelease --no-daemon --console=plain --max-workers=2 "-PreactNativeArchitectures=$architectures")
gradle_log="$work_dir/gradle-build.log"
set +e
(cd android && ./gradlew "${gradle_args[@]}") >"$gradle_log" 2>&1
gradle_status=$?
set -e
tail -n 160 "$gradle_log"
if [[ "$gradle_status" -ne 0 ]]; then
  exit "$gradle_status"
fi

apk="$source_dir/android/app/build/outputs/apk/release/app-release.apk"
test -f "$apk"
python3 "$repo_root/scripts/audit-apk.py" "$apk" "$source_dir/android/app/debug.keystore"
python3 - "$apk" "$architectures" <<'PY'
import sys
import zipfile

apk, expected_text = sys.argv[1:]
expected = set(expected_text.split(","))
with zipfile.ZipFile(apk) as archive:
    actual = {
        name.split("/", 2)[1]
        for name in archive.namelist()
        if name.startswith("lib/") and name.count("/") >= 2 and name.endswith(".so")
    }
if actual != expected:
    raise SystemExit(f"APK native ABI mismatch: expected {sorted(expected)}, found {sorted(actual)}")
print("APK native ABIs: " + ", ".join(sorted(actual)))
PY

timestamp="$(date -u +%Y%m%dT%H%M%SZ)"
artifact_stage="$(mktemp "$artifact_root/.mend-${short_commit}.XXXXXXXX.apk.part")"
cp "$apk" "$artifact_stage"
chmod 0644 "$artifact_stage"
artifact_sha256="$(sha256sum "$artifact_stage" | awk '{print $1}')"
suffix=0
while :; do
  if [[ "$suffix" -eq 0 ]]; then
    artifact="$artifact_root/mend-${short_commit}-${timestamp}-$$.apk"
  else
    artifact="$artifact_root/mend-${short_commit}-${timestamp}-$$-$suffix.apk"
  fi
  if ln "$artifact_stage" "$artifact" 2>/dev/null; then
    rm -f "$artifact_stage"
    artifact_stage=""
    break
  fi
  if [[ ! -e "$artifact" ]]; then
    echo "Could not publish the audited APK to $artifact" >&2
    exit 1
  fi
  suffix=$((suffix + 1))
done

echo "Verified APK: $artifact"
echo "Source commit: $commit"
echo "SHA-256: $artifact_sha256"
echo "ABIs: $architectures"
