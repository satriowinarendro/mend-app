#!/usr/bin/env bash
# Source this file from a Bash shell to use the workspace-local Cloud toolchain.

# Prefer retained sibling directories when present. Keep the original
# workspace defaults for other provisioned installations.
_mend_script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)"
_mend_workspace="$(dirname "$(dirname "$_mend_script_dir")")"
_mend_toolchain=/workspace/.mend-toolchain
_mend_cache=/workspace/.mend-cache
_mend_artifacts=/workspace/mend-artifacts
if [[ -d "$_mend_workspace/mend-cloud-toolchain" ]]; then
  _mend_toolchain="$_mend_workspace/mend-cloud-toolchain"
fi
if [[ -d "$_mend_workspace/mend-cloud-cache" ]]; then
  _mend_cache="$_mend_workspace/mend-cloud-cache"
fi
if [[ -d "$_mend_workspace/mend-artifacts" ]]; then
  _mend_artifacts="$_mend_workspace/mend-artifacts"
fi
_mend_gradle="$_mend_cache/gradle"
if [[ -d "$_mend_workspace/mend-gradle-home" ]]; then
  _mend_gradle="$_mend_workspace/mend-gradle-home"
fi
_mend_cache_override="${MEND_CACHE_ROOT:-}"
MEND_TOOLCHAIN_ROOT="${MEND_TOOLCHAIN_ROOT:-$_mend_toolchain}"
MEND_CACHE_ROOT="${MEND_CACHE_ROOT:-$_mend_cache}"
MEND_ARTIFACT_DIR="${MEND_ARTIFACT_DIR:-$_mend_artifacts}"
export MEND_TOOLCHAIN_ROOT MEND_CACHE_ROOT MEND_ARTIFACT_DIR

JAVA_HOME="${JAVA_HOME:-$MEND_TOOLCHAIN_ROOT/jdk-21.0.13.1+2}"
ANDROID_HOME="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$MEND_TOOLCHAIN_ROOT/android-sdk}}"
export JAVA_HOME ANDROID_HOME
export ANDROID_SDK_ROOT="$ANDROID_HOME"
export ANDROID_USER_HOME="${ANDROID_USER_HOME:-$MEND_TOOLCHAIN_ROOT/android-user}"
# An explicit cache root also controls its default Gradle subdirectory.
if [[ -n "${_mend_cache_override:-}" ]]; then
  _mend_gradle="$MEND_CACHE_ROOT/gradle"
fi
export GRADLE_USER_HOME="${GRADLE_USER_HOME:-$_mend_gradle}"
export __UNSAFE_EXPO_HOME_DIRECTORY="${__UNSAFE_EXPO_HOME_DIRECTORY:-$MEND_TOOLCHAIN_ROOT/expo-home}"
export EXPO_NO_TELEMETRY=1

export PATH="$MEND_TOOLCHAIN_ROOT/node-v24.24.0/bin:$JAVA_HOME/bin:$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/build-tools/37.0.0:$PATH"

unset _mend_script_dir _mend_workspace _mend_toolchain _mend_cache _mend_artifacts _mend_gradle _mend_cache_override
