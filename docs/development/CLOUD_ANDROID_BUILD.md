# Local Android builds in Codex Cloud

This workflow creates a **release-like diagnostic APK** from a committed Mend revision. It uses a disposable source archive, native prebuild and a two-day verification signer. Generated Android files and the signer are deleted after a successful build. Failed scratch is retained only when explicitly requested. The APK is copied to the artifact directory only after the privacy and signature audit passes.

## Set up once per Cloud workspace

Use the same retained toolchain and cache directories for setup and every build. In this Cloud workspace they are siblings of the checkout. Reapply these exports in each shell session.

```bash
cloud_root="$(dirname "$(git rev-parse --show-toplevel)")"
export MEND_TOOLCHAIN_ROOT="$cloud_root/mend-cloud-toolchain"
export MEND_CACHE_ROOT="$cloud_root/mend-cloud-cache"
export MEND_ARTIFACT_DIR="$cloud_root/mend-artifacts"
# Reuse the Gradle cache from the verified build when it is available.
export GRADLE_USER_HOME="$cloud_root/mend-gradle-home"
scripts/setup-cloud-android.sh
```

Without overrides, the toolchain and cache default to `/workspace/.mend-toolchain` and `/workspace/.mend-cache`. The Gradle cache defaults to `$MEND_CACHE_ROOT/gradle` and Android user data to `$MEND_TOOLCHAIN_ROOT/android-user`. npm uses a disposable cache for each build. Setup does not change the user's `HOME` or system Java.

| Tool | Pin |
|---|---|
| Node / npm | 24.24.0 / 11.21.3 |
| Full JDK | Temurin 21.0.13.1+2 |
| Android command-line tools | 20.0 (build 14742923) |
| Android SDK | Platform 37.0, build-tools 37.0.0, NDK 27.1.12297006, CMake 3.22.1 |
| Gradle | 9.4.1 from the generated wrapper. Its checksum is pinned by `prepare-verification.sh` |

The setup script asks `sdkmanager` to install only the four pinned packages. Review any license prompt interactively. The script never accepts licenses automatically. The build runs a local preflight before `npm ci` and checks the exact installed package IDs and tool paths. If a pin is missing, run setup first. Gradle may still install ancillary SDK packages covered by an accepted license, as described in the [Android SDK documentation](https://developer.android.com/studio/intro/update).

Command-line tools 20.0 can print a non-blocking SDK XML version 4 warning while reading current package metadata. The setup script still checks the installed package IDs and tool paths before reporting success.

In the managed Cloud environment, the Java helper derives the current proxy host and port from `HTTPS_PROXY`. It validates every CA in the runtime-provided `CODEX_PROXY_CERT` bundle and imports them into a private copy of the system trust store under the toolchain root. A fingerprint of the bundle and base store permits reuse. Java settings apply only to the script and its children. The generated Android project also receives scoped Gradle system properties, so its daemon uses the same proxy and trust store. For the older `proxy:8080` Cloud endpoint without a bundle, the helper fills missing Java proxy and system CA settings while honoring explicit JVM settings. Other environments retain their existing Java and proxy settings. Curl and npm keep their inherited settings. Do not bypass the proxy or TLS checks.

The helper supplies the system CA store's published default integrity password (`changeit`) only for that scoped store. This is not an app, account or distribution credential. The disposable verification keystore uses Android's public debug convention (`android` / `androiddebugkey`) and is deleted with the generated native project. It must never sign a pilot or production build.

The [Expo overview](https://github.com/expo/skills/blob/759923e0f388dbdab41d014a47fbf87a74bf6621/plugins/expo/skills/expo-overview/SKILL.md) and [development build guidance](https://github.com/expo/skills/blob/759923e0f388dbdab41d014a47fbf87a74bf6621/plugins/expo/skills/expo-dev-client/SKILL.md) inform the local native build approach. The [Vercel native dependency guidance](https://github.com/vercel-labs/agent-skills/blob/18e8440f8e9eebe072fe1617bf19af957e942a97/skills/react-native-skills/rules/monorepo-native-deps-in-app.md) favors keeping native dependencies in the app package for autolinking. The workflow retains the existing app configuration and dependencies. It does not use a hosted build service.

## Build an APK

```bash
scripts/build-cloud-apk.sh
```

The default source is `HEAD`. Pass a committed revision as the first argument to build it explicitly. The script archives that commit, runs `npm ci`, host checks, clean Android prebuild, the disposable signing preparation, Gradle `assembleRelease`, and the archived revision's `scripts/audit-apk.py`. It runs the archived reminder checks when present. The audit uses Android build-tools `aapt2`, `apkanalyzer` and `apksigner` to resolve manifest XML resources and check privacy rules, embedded JavaScript and the temporary signer. The disposable checkout uses a private `mktemp` directory under the sibling `mend-build-work` directory by default. Set `MEND_WORK_ROOT` to choose a disk-backed location with enough free space. Avoid memory-backed storage for large native builds. The audited APK alone is copied to `MEND_ARTIFACT_DIR`, which defaults to `/workspace/mend-artifacts`. It reports the commit, output path, native ABI set and SHA-256. Existing artifacts are never overwritten.

`npx expo install --check` runs against live Expo metadata. The diagnostic build preserves the checked-in lock and can continue after printing a failed check. The live check remains part of the repository's pre-push contract. Resolve and recheck any reported drift before release verification. A diagnostic APK does not establish that the pre-push checks passed.

The Cloud build defaults to `arm64-v8a` because full-ABI native compilation exhausted this workspace’s disk during setup. The script sets both React Native’s architecture property and the generated app’s Android `abiFilters`, then checks the APK’s native libraries match. To request other supported ABIs, set the list explicitly, for example:

```bash
MEND_ANDROID_ARCHITECTURES=arm64-v8a,x86_64 scripts/build-cloud-apk.sh
```

To build a different committed revision, pass its ref as the first argument. Report the ABI set with the artifact. This build does not test install, SQLCipher behavior, offline restart, storage recovery or notifications because no Android emulator or physical-device tests have run. It does not use production signing, EAS, a store, Vercel or any deployment service.

For a separate, side-by-side diagnostic install, set the verification variant explicitly.

```bash
MEND_BUILD_VARIANT=verification scripts/build-cloud-apk.sh
```

This variant uses the application ID `dev.mend.foundation.verification` and the launcher label **Mend Verification**. It keeps the release privacy restrictions and SQLCipher configuration. The APK audit accepts this ID only when the build passes `--verification`. The default build retains `dev.mend.foundation`.

Each Cloud build generates and deletes a new disposable signer. A later build cannot update an earlier install signed by a different key, including a previous verification install. Keep existing installs and their data intact. For repeatable in-place updates, arrange an owner-controlled signing key and a separately reviewed signing workflow before distributing builds.

## Gradle resources

The default profile uses two Gradle workers, a 2 GiB Gradle heap, 768 MiB metaspace, a 512 MiB Kotlin daemon heap and two active JVM processors. Gradle parallel execution is disabled. Native CMake and make parallelism default to two jobs. The build applies these settings to its child processes only.

For a constrained Cloud workspace, use a disk-backed work directory and retain failed scratch for diagnosis. On Linux, the following example also selects two CPUs from the current allowed set when `taskset` is available.

```bash
export MEND_WORK_ROOT="$(dirname "$(git rev-parse --show-toplevel)")/mend-build-work"
export MEND_KEEP_FAILED_BUILD=1
available_cpus="$(python3 -c 'import os; print(",".join(map(str, sorted(os.sched_getaffinity(0))[:2])))')"
taskset -c "$available_cpus" scripts/build-cloud-apk.sh
```

If `taskset` or CPU affinity is unavailable, run `scripts/build-cloud-apk.sh` directly. `MEND_GRADLE_WORKERS` accepts a positive integer. `MEND_GRADLE_JVM_ARGS` replaces the full Gradle JVM argument string. `CMAKE_BUILD_PARALLEL_LEVEL` and `MAKEFLAGS` can also be set by the caller. The successful Cloud build used this profile together. The individual settings were not tested independently.

On failure, `MEND_KEEP_FAILED_BUILD=1` retains the generated checkout and log and prints its location. The directory may contain the disposable signer and build configuration. Keep it private and delete it after diagnosis. A manual retry does not automatically audit or copy an APK.

## Troubleshooting

- For a missing SDK package or tool, run `scripts/setup-cloud-android.sh` and review the requested license. The build preflight does not install anything or accept terms.
- For managed Java TLS failures, check that the current Cloud session supplies its proxy and CA bundle. Use the approved Cloud command path if the ordinary shell cannot reach the proxy. The helper fails if the bundle cannot be validated. Keep certificate verification enabled.
- If the Gradle daemon disappears, check free disk and memory. Use a disk-backed work directory and the resource profile above. For a metaspace error, account for total available memory when adjusting the limit.

## Download privately from Codex Cloud

The build script writes only an APK that passed the local audit to `MEND_ARTIFACT_DIR` (default `/workspace/mend-artifacts`). It prints the verified filename, commit, SHA-256 and ABI set. The artifact directory is separate from the repository and is the only directory served below.

In the Codex Cloud workspace, confirm that port `3000` is configured as an HTTP preview and free for this server. Start the authenticated preview with the restart-on-wake launcher:

```bash
artifact_dir="${MEND_ARTIFACT_DIR:-/workspace/mend-artifacts}"
/usr/bin/python3 -IS /run/codex/preview.py start 3000 /usr/bin/python3 -m http.server 3000 --bind 0.0.0.0 --directory "$artifact_dir"
```

The HTTP preview is authenticated for the workspace owner. It is not a public website. The launcher restarts the server when the Cloud workspace wakes. Verify the intended APK responds on a non-loopback address of the selected machine. Use the approved Cloud execution path if the preview launcher or socket is blocked in an ordinary shell:

```bash
preview_ip="$(hostname -I | awk '{print $1}')"
read -r -p 'APK path from the Verified APK line: ' apk_path
apk_filename="${apk_path##*/}"
curl --noproxy "$preview_ip" --fail --silent --show-error --head \
  "http://${preview_ip}:3000/${apk_filename}"
```

Use the current private HTTP preview URL shown by Codex Cloud for port `3000`. Keep its trailing slash and append the basename derived from the APK path printed after `Verified APK:`. Share that full download URL only in a private channel. Never add the portal URL, APK, signing key or private configuration to this public repository. If a preview is already serving the intended artifact directory on port `3000`, reuse it instead of starting a second server.
