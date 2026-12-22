#!/usr/bin/env bash
# Source this file from a Bash shell to use the workspace-local Cloud toolchain.

MEND_TOOLCHAIN_ROOT="${MEND_TOOLCHAIN_ROOT:-/workspace/.mend-toolchain}"
MEND_CACHE_ROOT="${MEND_CACHE_ROOT:-/workspace/.mend-cache}"
export MEND_TOOLCHAIN_ROOT MEND_CACHE_ROOT

JAVA_HOME="${JAVA_HOME:-$MEND_TOOLCHAIN_ROOT/jdk-21.0.13.1+2}"
ANDROID_HOME="${ANDROID_HOME:-$MEND_TOOLCHAIN_ROOT/android-sdk}"
export JAVA_HOME ANDROID_HOME
export ANDROID_SDK_ROOT="$ANDROID_HOME"
export ANDROID_USER_HOME="${ANDROID_USER_HOME:-$MEND_TOOLCHAIN_ROOT/android-user}"
export GRADLE_USER_HOME="${GRADLE_USER_HOME:-$MEND_CACHE_ROOT/gradle}"
export __UNSAFE_EXPO_HOME_DIRECTORY="${__UNSAFE_EXPO_HOME_DIRECTORY:-$MEND_TOOLCHAIN_ROOT/expo-home}"
export EXPO_NO_TELEMETRY=1

export PATH="$MEND_TOOLCHAIN_ROOT/node-v24.24.0/bin:$JAVA_HOME/bin:$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/build-tools/37.0.0:$PATH"

# Java does not consistently honor inherited HTTP(S)_PROXY variables. In this
# Cloud runtime, scope the managed proxy and system CA to child Java processes.
if [[ -n "${HTTPS_PROXY:-${https_proxy:-}}" ]]; then
  read -r proxy_host proxy_port < <(python3 -c 'import os, urllib.parse; u=urllib.parse.urlsplit(os.getenv("HTTPS_PROXY") or os.getenv("https_proxy") or ""); print(u.hostname or "", u.port or "")')
  if [[ "$proxy_host" == "proxy" && "$proxy_port" == "8080" ]]; then
    java_options="${JAVA_TOOL_OPTIONS:-}"
    if [[ "$java_options" != *"-Dhttp.proxyHost="* ]]; then
      java_options="${java_options:+$java_options }-Dhttp.proxyHost=$proxy_host -Dhttp.proxyPort=$proxy_port -Dhttps.proxyHost=$proxy_host -Dhttps.proxyPort=$proxy_port"
    fi
    if [[ "$java_options" != *"-Djavax.net.ssl.trustStore="* && -r /etc/ssl/certs/java/cacerts ]]; then
      java_options="$java_options -Djavax.net.ssl.trustStore=/etc/ssl/certs/java/cacerts -Djavax.net.ssl.trustStorePassword=changeit"
    fi
    export JAVA_TOOL_OPTIONS="$java_options"
  fi
fi
