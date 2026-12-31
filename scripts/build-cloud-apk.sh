#!/usr/bin/env bash
set -euo pipefail

build_variant="${MEND_BUILD_VARIANT:-}"
if [[ -n "$build_variant" && "$build_variant" != "verification" ]]; then
  echo 'MEND_BUILD_VARIANT must be unset or verification for Cloud APK builds.' >&2
  exit 2
fi

strict=0
review_ui=0
owner_release=0
ref=""
for argument in "$@"; do
  case "$argument" in
    --strict) strict=1 ;;
    --ui) review_ui=1 ;;
    --owner-release) owner_release=1; strict=1 ;;
    --help|-h)
      echo 'Usage: scripts/build-cloud-apk.sh [--strict] [--ui] [--owner-release] [commit]'
      echo 'The default is a diagnostic build. --strict fails on Expo compatibility errors.'
      echo '--ui runs the browser checks and saves evidence for visual review.'
      exit 0 ;;
    -*) echo "Unknown option: $argument" >&2; exit 2 ;;
    *)
      if [[ -n "$ref" ]]; then
        echo 'Provide at most one commit.' >&2
        exit 2
      fi
      ref="$argument" ;;
  esac
done
ref="${ref:-HEAD}"
if [[ "$owner_release" -eq 0 ]] && { compgen -e | grep -q '^MEND_OWNER_' || [[ -n "${MEND_PREVIOUS_VERSION_CODE:-}" ]]; }; then
  echo 'Owner signing settings require --owner-release.' >&2
  exit 2
fi
if [[ "$owner_release" -eq 1 && -n "$build_variant" ]]; then
  echo 'Owner release cannot be combined with a development or verification variant.' >&2
  exit 2
fi
if [[ "$strict" -eq 1 && -n "$build_variant" ]]; then
  echo 'Strict verification requires MEND_BUILD_VARIANT to be unset. Unset it to verify the canonical app ID.' >&2
  exit 2
fi

repo_root="$(git rev-parse --show-toplevel)"
# shellcheck source=scripts/cloud-android-env.sh
source "$repo_root/scripts/cloud-android-env.sh"

commit="$(git -C "$repo_root" rev-parse --verify --end-of-options "${ref}^{commit}")"
short_commit="${commit:0:12}"
if [[ "$review_ui" -eq 1 && -n "${MEND_CHROMIUM_EXECUTABLE:-}" ]]; then
  if [[ ! -x "$MEND_CHROMIUM_EXECUTABLE" ]]; then
    echo "Chromium executable is not executable: $MEND_CHROMIUM_EXECUTABLE" >&2
    exit 2
  fi
  MEND_CHROMIUM_EXECUTABLE="$(cd "$(dirname "$MEND_CHROMIUM_EXECUTABLE")" && pwd -P)/$(basename "$MEND_CHROMIUM_EXECUTABLE")"
  export MEND_CHROMIUM_EXECUTABLE
fi
# Check the installed toolchain before creating build or artifact directories.
# shellcheck source=scripts/cloud-android-java.sh
source "$repo_root/scripts/cloud-android-java.sh"
cloud_android_prepare_java
"$repo_root/scripts/check-cloud-android.sh"

work_root="${MEND_WORK_ROOT:-$(dirname "$repo_root")/mend-build-work}"
if [[ "$owner_release" -eq 1 ]]; then
  umask 077
  if [[ -z "${MEND_OWNER_ARTIFACT_DIR:-}" || "$MEND_OWNER_ARTIFACT_DIR" != /* ]]; then
    echo 'Set MEND_OWNER_ARTIFACT_DIR to an absolute private output directory.' >&2
    exit 2
  fi
  artifact_root="$MEND_OWNER_ARTIFACT_DIR"
else
  artifact_root="$MEND_ARTIFACT_DIR"
fi
resource_profile="$(python3 "$repo_root/scripts/cloud-build-resources.py" "$work_root" "$GRADLE_USER_HOME" "$artifact_root")"
if [[ "$resource_profile" == conservative ]]; then
  default_workers=1
  default_jvm_args="-Xmx1536m -XX:MaxMetaspaceSize=768m -XX:ActiveProcessorCount=2"
  default_native_jobs=1
else
  default_workers=2
  default_jvm_args="-Xmx2048m -XX:MaxMetaspaceSize=768m -XX:ActiveProcessorCount=2"
  default_native_jobs=2
fi
gradle_workers="${MEND_GRADLE_WORKERS:-$default_workers}"
gradle_jvm_args="${MEND_GRADLE_JVM_ARGS:-$default_jvm_args}"
if [[ ! "$gradle_workers" =~ ^[1-9][0-9]*$ ]]; then
  echo 'MEND_GRADLE_WORKERS must be a positive integer.' >&2
  exit 2
fi
if [[ "$gradle_jvm_args" == *$'\n'* || "$gradle_jvm_args" == *$'\r'* ]]; then
  echo 'MEND_GRADLE_JVM_ARGS must not contain newlines.' >&2
  exit 2
fi
mkdir -p "$work_root" "$artifact_root"
# Resolve caller-relative paths before changing into the archived checkout.
work_root="$(cd -- "$work_root" && pwd -P)"
artifact_root="$(cd -- "$artifact_root" && pwd -P)"
if [[ "$review_ui" -eq 1 ]]; then
  ui_artifact_root="$(python3 -c 'import os, sys; print(os.path.realpath(sys.argv[1]))' "${MEND_UI_ARTIFACT_DIR:-$(dirname "$artifact_root")/mend-ui-artifacts}")"
  case "$ui_artifact_root" in
    "$artifact_root"|"$artifact_root"/*)
      echo 'MEND_UI_ARTIFACT_DIR must be outside the APK artifact directory.' >&2
      exit 2 ;;
  esac
fi
work_dir="$(mktemp -d "$work_root/mend-${short_commit}.XXXXXXXX")"
artifact_stage=""
remove_build_scratch() {
  local attempt
  for attempt in 1 2 3; do
    if rm -rf -- "$work_dir" && [[ ! -e "$work_dir" ]]; then
      return
    fi
    if [[ "$attempt" -lt 3 ]]; then
      sleep "$attempt"
    fi
  done
  echo "Could not remove build scratch: $work_dir" >&2
}
cleanup() {
  local status=$?
  trap - EXIT
  if [[ "$status" -ne 0 && "${MEND_KEEP_FAILED_BUILD:-0}" == "1" ]]; then
    echo "Failed build scratch kept at: $work_dir" >&2
  else
    remove_build_scratch
  fi
  if [[ -n "$artifact_stage" && -f "$artifact_stage" ]]; then
    rm -f -- "$artifact_stage" || echo "Could not remove artifact staging file: $artifact_stage" >&2
  fi
  exit "$status"
}
trap cleanup EXIT

source_dir="$work_dir/source"
mkdir "$source_dir"
git -C "$repo_root" archive --format=tar "$commit" | tar -xf - -C "$source_dir"
if [[ "$owner_release" -eq 1 ]]; then
  python3 "$source_dir/scripts/owner-android-release.py" check "$source_dir" "$repo_root" "$work_root" "$artifact_root"
fi
cd "$source_dir"
if [[ "$build_variant" == "verification" ]]; then
  export MEND_BUILD_VARIANT=verification
else
  unset MEND_BUILD_VARIANT
fi
echo 'Installing locked JavaScript dependencies.'
npm ci --no-audit --no-fund --cache "$work_dir/npm-cache"
rm -rf "$work_dir/npm-cache"

if [[ "$review_ui" -eq 1 ]]; then
  echo 'Checking the local Chromium installation.'
  node <<'NODE'
const { chromium } = require("playwright");
chromium
  .launch({
    headless: true,
    executablePath: process.env.MEND_CHROMIUM_EXECUTABLE || undefined,
  })
  .then((browser) => browser.close())
  .catch((error) => {
    console.error(error);
    console.error(
      "Install the pinned browser with npx playwright install chromium, or set MEND_CHROMIUM_EXECUTABLE.",
    );
    process.exitCode = 1;
  });
NODE
fi

# Keep the locked SDK packages for this diagnostic artifact. Report live patch
# drift, but do not modify package.json or package-lock.json.
echo 'Checking live Expo compatibility.'
compatibility_log="$work_dir/expo-install-check.log"
for attempt in 1 2 3; do
  set +e
  npx expo install --check >"$compatibility_log" 2>&1
  compatibility_status=$?
  set -e
  if [[ "$compatibility_status" -eq 0 ]]; then
    break
  fi
  # Retry known transport timeouts only. A reported dependency mismatch must
  # stop immediately, even if the output also contains a timeout.
  if [[ "$attempt" -ge 3 ]] ||
    grep -Eq 'Found outdated dependencies|following packages should be updated' "$compatibility_log" ||
    ! grep -Eq 'HTTP Proxy timed out|UND_ERR_CONNECT_TIMEOUT|ETIMEDOUT|Connect Timeout Error' "$compatibility_log"; then
    break
  fi
  echo "Expo compatibility check timed out (attempt $attempt/3). Retrying." >&2
  sleep "$((attempt * 2))"
done
if [[ "$compatibility_status" -eq 0 ]]; then
  echo 'Expo install check passed.'
else
  cat "$compatibility_log"
  if [[ "$strict" -eq 1 ]]; then
    echo "Expo install check failed ($compatibility_status). Strict verification stopped." >&2
    exit "$compatibility_status"
  fi
  echo "Expo install check exited $compatibility_status; continuing with the unchanged lockfile for this diagnostic build."
fi

echo 'Running host checks.'
npm run typecheck
npm run lint
npm run format:check
npm test
if [[ -f scripts/check-reminders.sh ]]; then
  bash scripts/check-reminders.sh
elif [[ "$strict" -eq 1 ]]; then
  echo 'Strict verification requires scripts/check-reminders.sh.' >&2
  exit 1
fi
if [[ "$review_ui" -eq 1 ]]; then
  echo 'Running browser verification.'
  MEND_UI_SOURCE_COMMIT="$commit" MEND_UI_OUTPUT_DIR="$work_dir/ui" npm run verify:ui
  mkdir -p "$ui_artifact_root"
  ui_evidence="$(mktemp -d "$ui_artifact_root/ui-${short_commit}.XXXXXXXX")"
  cp -a "$work_dir/ui/." "$ui_evidence/"
  echo "UI evidence: $ui_evidence"
  echo 'Review the screenshots and interactions before distributing the APK. Android device checks remain separate.'
fi
echo 'Generating the Android project.'
npx expo prebuild --platform android --clean --no-install
if [[ "$owner_release" -eq 1 ]]; then
  bash scripts/pin-gradle-wrapper.sh
  python3 scripts/owner-android-release.py prepare "$source_dir/android/app/build.gradle"
else
  bash scripts/prepare-verification.sh
fi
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
export CMAKE_BUILD_PARALLEL_LEVEL="${CMAKE_BUILD_PARALLEL_LEVEL:-$default_native_jobs}"
export MAKEFLAGS="${MAKEFLAGS:--j$default_native_jobs}"
gradle_args=(
  :app:assembleRelease --no-daemon --console=plain
  "--max-workers=$gradle_workers"
  "-Dorg.gradle.jvmargs=$gradle_jvm_args"
  "-Pkotlin.daemon.jvmargs=-Xmx512m -XX:ActiveProcessorCount=2"
  "-Dorg.gradle.parallel=false"
  "-PreactNativeArchitectures=$architectures"
)
gradle_log="$work_dir/gradle-build.log"
gradle_runner=()
if [[ "${MEND_CPU_AFFINITY:-1}" != 0 ]] && command -v taskset >/dev/null; then
  available_cpus="$(python3 -c 'import os; print(",".join(map(str, sorted(os.sched_getaffinity(0))[:2])))' 2>/dev/null || true)"
  if [[ -n "$available_cpus" ]] && taskset -c "$available_cpus" true 2>/dev/null; then
    gradle_runner=(taskset -c "$available_cpus")
  fi
fi
echo 'Compiling the Android release APK. This can take many minutes.'
echo "Gradle log: $gradle_log"
set +e
(cd android && "${gradle_runner[@]}" ./gradlew "${gradle_args[@]}") >"$gradle_log" 2>&1
gradle_status=$?
set -e
tail -n 160 "$gradle_log"
if [[ "$gradle_status" -ne 0 ]]; then
  echo "Android Gradle build failed ($gradle_status)." >&2
  exit "$gradle_status"
fi

echo 'Auditing the packaged APK.'
apk="$source_dir/android/app/build/outputs/apk/release/app-release.apk"
if [[ "$owner_release" -eq 1 ]]; then
  python3 scripts/owner-android-release.py sign \
    "$source_dir/android/app/build/outputs/apk/release/app-release-unsigned.apk" \
    "$apk" "$repo_root" "$work_root" "$artifact_root"
fi
test -f "$apk"
if [[ "$owner_release" -eq 1 ]]; then
  python3 "$source_dir/scripts/audit-apk.py" "$apk" --signer-sha256 "$MEND_OWNER_CERT_SHA256" \
    --version-code "$(node -p 'require("./app.json").expo.android.versionCode')" \
    --version-name "$(node -p 'require("./app.json").expo.version')"
elif [[ "$build_variant" == "verification" ]]; then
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
if [[ "$owner_release" -eq 1 ]]; then
  artifact_prefix=mend-daily
elif [[ "$build_variant" == "verification" ]]; then
  artifact_prefix=mend-verification
fi
artifact_stage="$(mktemp "$artifact_root/.mend-${short_commit}.XXXXXXXX.apk.part")"
cp "$apk" "$artifact_stage"
if [[ "$owner_release" -eq 1 ]]; then
  chmod 0600 "$artifact_stage"
else
  chmod 0644 "$artifact_stage"
fi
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
