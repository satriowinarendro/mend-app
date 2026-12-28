#!/usr/bin/env bash
# Call after the JDK is installed. No changes outside the current shell/toolchain.
cloud_android_prepare_java() {
  local helper_dir settings
  helper_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
  if [[ -z "${CODEX_PROXY_CERT:-}" && -z "${HTTPS_PROXY:-${https_proxy:-}}" ]]; then
    return 0
  fi
  command -v python3 >/dev/null || { echo 'Missing required host tool: python3' >&2; return 1; }
  if [[ -n "${CODEX_PROXY_CERT:-}" ]]; then
    command -v openssl >/dev/null || { echo 'Missing required host tool: openssl' >&2; return 1; }
    [[ -x "$JAVA_HOME/bin/keytool" ]] || { echo 'Pinned JDK keytool is missing.' >&2; return 1; }
  fi
  settings="$(python3 "$helper_dir/cloud-android-java.py" prepare)" || return 1
  eval "$settings"
}
