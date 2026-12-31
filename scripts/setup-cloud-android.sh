#!/usr/bin/env bash
set -euo pipefail

script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/cloud-android-env.sh
source "$script_dir/cloud-android-env.sh"

downloads="$MEND_TOOLCHAIN_ROOT/downloads"
mkdir -p "$downloads" "$MEND_TOOLCHAIN_ROOT" "$MEND_CACHE_ROOT"

# Only paths created by this invocation are eligible for cleanup.
created_paths=()
cleanup_setup() {
  local status=$? path
  trap - EXIT
  for path in "${created_paths[@]}"; do
    rm -rf -- "$path" || echo "Could not remove setup temporary path: $path" >&2
  done
  exit "$status"
}
trap cleanup_setup EXIT

for tool in curl tar unzip sha256sum sha1sum python3; do
  command -v "$tool" >/dev/null || { echo "Missing required host tool: $tool" >&2; exit 1; }
done

download_verified() {
  local url="$1" destination="$2" digest="$3" algorithm="$4" temporary
  mkdir -p "$(dirname "$destination")"
  if [[ -f "$destination" ]]; then
    if printf '%s  %s\n' "$digest" "$destination" | "${algorithm}sum" --check --status; then
      verified_archive="$destination"
      verified_archive_owned=0
      return
    fi
    echo "Refusing to overwrite checksum-mismatched file: $destination" >&2
    exit 1
  fi
  temporary="$(mktemp "${destination}.part.XXXXXX")"
  created_paths+=("$temporary")
  if ! curl --fail --silent --show-error --location --retry 2 --connect-timeout 5 --max-time 600 --output "$temporary" "$url"; then
    rm -f "$temporary"
    return 1
  fi
  if ! printf '%s  %s\n' "$digest" "$temporary" | "${algorithm}sum" --check --status; then
    rm -f "$temporary"
    echo "Checksum failed for $destination" >&2
    return 1
  fi
  verified_archive="$temporary"
  verified_archive_owned=1
}

remove_verified_archive() {
  if [[ "$verified_archive_owned" -eq 1 ]]; then
    rm -f -- "$verified_archive"
  fi
}

install_tarball() {
  local archive="$1" destination="$2" strip="$3" temporary
  if [[ -e "$destination" ]]; then
    echo "Refusing to replace existing toolchain path: $destination" >&2
    exit 1
  fi
  temporary="$(mktemp -d "$MEND_TOOLCHAIN_ROOT/.extract.XXXXXX")"
  created_paths+=("$temporary")
  tar -xf "$archive" -C "$temporary" --strip-components="$strip"
  mv "$temporary" "$destination"
}

node_root="$MEND_TOOLCHAIN_ROOT/node-v24.24.0"
if [[ -x "$node_root/bin/node" && -x "$node_root/bin/npm" ]]; then
  [[ "$("$node_root/bin/node" --version)" == "v24.24.0" ]]
  [[ "$("$node_root/bin/node" "$node_root/bin/npm" --version)" == "11.21.3" ]]
else
  node_archive="$downloads/node-v24.24.0-linux-x64.tar.xz"
  download_verified "https://nodejs.org/dist/v24.24.0/node-v24.24.0-linux-x64.tar.xz" "$node_archive" \
    e18f625c59096773a08eabc889e41a9b44a265478ca3ad36441b66f8216dde17 sha256
  node_archive="$verified_archive"
  temporary="$(mktemp -d "$MEND_TOOLCHAIN_ROOT/.node.XXXXXX")"
  created_paths+=("$temporary")
  tar -xJf "$node_archive" -C "$temporary"
  [[ "$("$temporary/node-v24.24.0-linux-x64/bin/node" --version)" == "v24.24.0" ]]
  [[ "$("$temporary/node-v24.24.0-linux-x64/bin/node" "$temporary/node-v24.24.0-linux-x64/bin/npm" --version)" == "11.21.3" ]]
  mv "$temporary/node-v24.24.0-linux-x64" "$node_root"
  rm -rf -- "$temporary"
  remove_verified_archive
fi

jdk_root="$MEND_TOOLCHAIN_ROOT/jdk-21.0.13.1+2"
if [[ -x "$jdk_root/bin/java" && -x "$jdk_root/bin/javac" ]]; then
  [[ "$("$jdk_root/bin/javac" --version)" == "javac 21.0.13.1" ]]
else
  jdk_archive="$downloads/OpenJDK21U-jdk_x64_linux_hotspot_21.0.13.1_2.tar.gz"
  download_verified 'https://github.com/adoptium/temurin21-binaries/releases/download/jdk-21.0.13.1%2B2/OpenJDK21U-jdk_x64_linux_hotspot_21.0.13.1_2.tar.gz' \
    "$jdk_archive" bb8a93f9ae6e7a693b2b721e85dbeff26ae1a77447985a8d7afcdd9c7cf6222e sha256
  jdk_archive="$verified_archive"
  install_tarball "$jdk_archive" "$jdk_root" 1
  [[ -x "$jdk_root/bin/javac" ]]
  remove_verified_archive
fi

# Configure Java only after the pinned JDK is available.
# shellcheck source=scripts/cloud-android-java.sh
source "$script_dir/cloud-android-java.sh"
cloud_android_prepare_java

sdkmanager="$ANDROID_HOME/cmdline-tools/20.0/bin/sdkmanager"
if [[ ! -x "$sdkmanager" ]]; then
  command_archive="$downloads/commandlinetools-linux-14742923_latest.zip"
  download_verified 'https://dl.google.com/android/repository/commandlinetools-linux-14742923_latest.zip' \
    "$command_archive" 48833c34b761c10cb20bcd16582129395d121b27 sha1
  command_archive="$verified_archive"
  mkdir -p "$ANDROID_HOME/cmdline-tools"
  temporary="$(mktemp -d "$ANDROID_HOME/cmdline-tools/.cmdline.XXXXXX")"
  created_paths+=("$temporary")
  unzip -q "$command_archive" -d "$temporary"
  mv "$temporary/cmdline-tools" "$ANDROID_HOME/cmdline-tools/20.0"
  chmod u+x "$ANDROID_HOME/cmdline-tools/20.0/bin/"*
  rm -rf -- "$temporary"
  remove_verified_archive
fi
[[ "$("$sdkmanager" --version)" == "20.0" ]]
if [[ ! -e "$ANDROID_HOME/cmdline-tools/latest" ]]; then
  ln -s 20.0 "$ANDROID_HOME/cmdline-tools/latest"
fi
[[ "$(readlink "$ANDROID_HOME/cmdline-tools/latest")" == "20.0" ]]

# sdkmanager prompts only for licenses required by these packages. Never auto-accept.
"$sdkmanager" --install --sdk_root="$ANDROID_HOME" \
  'platforms;android-37.0' 'build-tools;37.0.0' 'build-tools;36.0.0' \
  'platform-tools' 'ndk;27.1.12297006' 'cmake;3.22.1'
"$script_dir/check-cloud-android.sh"
echo "Cloud Android toolchain ready under $MEND_TOOLCHAIN_ROOT; caches under $MEND_CACHE_ROOT."
