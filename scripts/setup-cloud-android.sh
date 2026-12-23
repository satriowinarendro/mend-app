#!/usr/bin/env bash
set -euo pipefail

script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/cloud-android-env.sh
source "$script_dir/cloud-android-env.sh"

downloads="$MEND_TOOLCHAIN_ROOT/downloads"
mkdir -p "$downloads" "$MEND_TOOLCHAIN_ROOT" "$MEND_CACHE_ROOT"

for tool in curl tar unzip sha256sum sha1sum python3; do
  command -v "$tool" >/dev/null || { echo "Missing required host tool: $tool" >&2; exit 1; }
done

download_verified() {
  local url="$1" destination="$2" digest="$3" algorithm="$4" temporary
  mkdir -p "$(dirname "$destination")"
  if [[ -f "$destination" ]]; then
    if printf '%s  %s\n' "$digest" "$destination" | "${algorithm}sum" --check --status; then
      return
    fi
    echo "Refusing to overwrite checksum-mismatched file: $destination" >&2
    exit 1
  fi
  temporary="$(mktemp "${destination}.part.XXXXXX")"
  if ! curl --fail --silent --show-error --location --retry 2 --connect-timeout 5 --max-time 600 --output "$temporary" "$url"; then
    rm -f "$temporary"
    return 1
  fi
  if ! printf '%s  %s\n' "$digest" "$temporary" | "${algorithm}sum" --check --status; then
    rm -f "$temporary"
    echo "Checksum failed for $destination" >&2
    return 1
  fi
  mv "$temporary" "$destination"
}

install_tarball() {
  local archive="$1" destination="$2" strip="$3" temporary
  if [[ -e "$destination" ]]; then
    echo "Refusing to replace existing toolchain path: $destination" >&2
    exit 1
  fi
  temporary="$(mktemp -d "$MEND_TOOLCHAIN_ROOT/.extract.XXXXXX")"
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
  temporary="$(mktemp -d "$MEND_TOOLCHAIN_ROOT/.node.XXXXXX")"
  tar -xJf "$node_archive" -C "$temporary"
  [[ "$("$temporary/node-v24.24.0-linux-x64/bin/node" --version)" == "v24.24.0" ]]
  [[ "$("$temporary/node-v24.24.0-linux-x64/bin/node" "$temporary/node-v24.24.0-linux-x64/bin/npm" --version)" == "11.21.3" ]]
  mv "$temporary/node-v24.24.0-linux-x64" "$node_root"
  rm -rf "$temporary" "$node_archive"
fi

jdk_root="$MEND_TOOLCHAIN_ROOT/jdk-21.0.13.1+2"
if [[ -x "$jdk_root/bin/java" && -x "$jdk_root/bin/javac" ]]; then
  [[ "$("$jdk_root/bin/javac" --version)" == "javac 21.0.13.1" ]]
else
  jdk_archive="$downloads/OpenJDK21U-jdk_x64_linux_hotspot_21.0.13.1_2.tar.gz"
  download_verified 'https://github.com/adoptium/temurin21-binaries/releases/download/jdk-21.0.13.1%2B2/OpenJDK21U-jdk_x64_linux_hotspot_21.0.13.1_2.tar.gz' \
    "$jdk_archive" bb8a93f9ae6e7a693b2b721e85dbeff26ae1a77447985a8d7afcdd9c7cf6222e sha256
  install_tarball "$jdk_archive" "$jdk_root" 1
  [[ -x "$jdk_root/bin/javac" ]]
  rm -f "$jdk_archive"
fi

sdkmanager="$ANDROID_HOME/cmdline-tools/20.0/bin/sdkmanager"
if [[ ! -x "$sdkmanager" ]]; then
  command_archive="$downloads/commandlinetools-linux-14742923_latest.zip"
  download_verified 'https://dl.google.com/android/repository/commandlinetools-linux-14742923_latest.zip' \
    "$command_archive" 48833c34b761c10cb20bcd16582129395d121b27 sha1
  mkdir -p "$ANDROID_HOME/cmdline-tools"
  temporary="$(mktemp -d "$ANDROID_HOME/cmdline-tools/.cmdline.XXXXXX")"
  unzip -q "$command_archive" -d "$temporary"
  mv "$temporary/cmdline-tools" "$ANDROID_HOME/cmdline-tools/20.0"
  chmod u+x "$ANDROID_HOME/cmdline-tools/20.0/bin/"*
  rm -rf "$temporary" "$command_archive"
fi
[[ "$("$sdkmanager" --version)" == "20.0" ]]
if [[ ! -e "$ANDROID_HOME/cmdline-tools/latest" ]]; then
  ln -s 20.0 "$ANDROID_HOME/cmdline-tools/latest"
fi
[[ "$(readlink "$ANDROID_HOME/cmdline-tools/latest")" == "20.0" ]]

# JAVA_HOME and Java proxy/CA properties are set by cloud-android-env.sh.
if [[ ! -f "$ANDROID_HOME/licenses/android-sdk-license" ]]; then
  echo 'Review Android SDK licenses interactively; accept android-sdk-license only for the pinned packages.' >&2
  "$sdkmanager" --licenses --sdk_root="$ANDROID_HOME"
fi
if [[ ! -f "$ANDROID_HOME/licenses/android-sdk-license" ]]; then
  echo 'Required android-sdk-license was not accepted.' >&2
  exit 2
fi

"$sdkmanager" --install --sdk_root="$ANDROID_HOME" \
  'platforms;android-37.0' 'build-tools;37.0.0' 'ndk;27.1.12297006' 'cmake;3.22.1'
"$sdkmanager" --list_installed --sdk_root="$ANDROID_HOME"

[[ "$(node --version)" == "v24.24.0" ]]
[[ "$(npm --version)" == "11.21.3" ]]
[[ "$(javac --version)" == "javac 21.0.13.1" ]]
test -f "$ANDROID_HOME/platforms/android-37.0/android.jar"
command -v apkanalyzer >/dev/null
command -v apksigner >/dev/null
command -v aapt2 >/dev/null
echo "Cloud Android toolchain ready under $MEND_TOOLCHAIN_ROOT; caches under $MEND_CACHE_ROOT."
