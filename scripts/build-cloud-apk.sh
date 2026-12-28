#!/usr/bin/env bash
set -euo pipefail

build_variant="${MEND_BUILD_VARIANT:-}"
if [[ -n "$build_variant" && "$build_variant" != "verification" ]]; then
  echo 'MEND_BUILD_VARIANT must be unset or verification for Cloud APK builds.' >&2
  exit 2
fi

repo_root="$(git rev-parse --show-toplevel)"
# shellcheck source=scripts/cloud-android-env.sh
source "$repo_root/scripts/cloud-android-env.sh"

ref="${1:-HEAD}"
commit="$(git -C "$repo_root" rev-parse --verify --end-of-options "${ref}^{commit}")"
short_commit="${commit:0:12}"
gradle_workers="${MEND_GRADLE_WORKERS:-2}"
gradle_jvm_args="${MEND_GRADLE_JVM_ARGS:--Xmx2048m -XX:MaxMetaspaceSize=768m -XX:ActiveProcessorCount=2}"
if [[ ! "$gradle_workers" =~ ^[1-9][0-9]*$ ]]; then
  echo 'MEND_GRADLE_WORKERS must be a positive integer.' >&2
  exit 2
fi
if [[ "$gradle_jvm_args" == *$'\n'* || "$gradle_jvm_args" == *$'\r'* ]]; then
  echo 'MEND_GRADLE_JVM_ARGS must not contain newlines.' >&2
  exit 2
fi
# Check the installed toolchain before creating build or artifact directories.
# shellcheck source=scripts/cloud-android-java.sh
source "$repo_root/scripts/cloud-android-java.sh"
cloud_android_prepare_java
"$repo_root/scripts/check-cloud-android.sh"

work_root="${MEND_WORK_ROOT:-$(dirname "$repo_root")/mend-build-work}"
artifact_root="${MEND_ARTIFACT_DIR:-/workspace/mend-artifacts}"
mkdir -p "$work_root" "$artifact_root"
# Resolve caller-relative paths before changing into the archived checkout.
work_root="$(cd -- "$work_root" && pwd -P)"
artifact_root="$(cd -- "$artifact_root" && pwd -P)"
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

source_dir="$work_dir/source"
mkdir "$source_dir"
git -C "$repo_root" archive --format=tar "$commit" | tar -xf - -C "$source_dir"
cd "$source_dir"
if [[ "$build_variant" == "verification" ]]; then
  export MEND_BUILD_VARIANT=verification
else
  unset MEND_BUILD_VARIANT
fi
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
if [[ -f scripts/check-reminders.sh ]]; then
  bash scripts/check-reminders.sh
fi
npx expo prebuild --platform android --clean --no-install
bash scripts/prepare-verification.sh
# Gradle daemons also read the generated project properties. Nothing is written
# to the user's global Gradle configuration.
python3 "$repo_root/scripts/cloud-android-java.py" gradle-properties "$source_dir/android/gradle.properties"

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

# Limit JVM and native parallelism for the Cloud build. These settings apply
# only to this process and its children, and can be adjusted by the caller.
export JAVA_TOOL_OPTIONS="${JAVA_TOOL_OPTIONS:+$JAVA_TOOL_OPTIONS }-XX:ActiveProcessorCount=2"
export CMAKE_BUILD_PARALLEL_LEVEL="${CMAKE_BUILD_PARALLEL_LEVEL:-2}"
export MAKEFLAGS="${MAKEFLAGS:--j2}"
gradle_args=(
  :app:assembleRelease --no-daemon --console=plain
  "--max-workers=$gradle_workers"
  "-Dorg.gradle.jvmargs=$gradle_jvm_args"
  "-Pkotlin.daemon.jvmargs=-Xmx512m -XX:ActiveProcessorCount=2"
  "-Dorg.gradle.parallel=false"
  "-PreactNativeArchitectures=$architectures"
)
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
if [[ "$build_variant" == "verification" ]]; then
  python3 "$source_dir/scripts/audit-apk.py" "$apk" "$source_dir/android/app/debug.keystore" --verification
else
  python3 "$source_dir/scripts/audit-apk.py" "$apk" "$source_dir/android/app/debug.keystore"
fi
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
artifact_prefix=mend
if [[ "$build_variant" == "verification" ]]; then
  artifact_prefix=mend-verification
fi
artifact_stage="$(mktemp "$artifact_root/.mend-${short_commit}.XXXXXXXX.apk.part")"
cp "$apk" "$artifact_stage"
chmod 0644 "$artifact_stage"
artifact_sha256="$(sha256sum "$artifact_stage" | awk '{print $1}')"
suffix=0
while :; do
  if [[ "$suffix" -eq 0 ]]; then
    artifact="$artifact_root/${artifact_prefix}-${short_commit}-${timestamp}-$$.apk"
  else
    artifact="$artifact_root/${artifact_prefix}-${short_commit}-${timestamp}-$$-$suffix.apk"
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
