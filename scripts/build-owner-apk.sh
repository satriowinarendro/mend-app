#!/usr/bin/env bash
# Owner-signed daily APKs always use strict checks and the canonical app ID.
set -euo pipefail
repo_root="$(git rev-parse --show-toplevel)"
exec "$repo_root/scripts/build-cloud-apk.sh" --owner-release "$@"
