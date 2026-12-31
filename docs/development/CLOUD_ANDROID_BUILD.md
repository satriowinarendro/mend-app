# Local Android builds in Codex Cloud

This workflow creates a **release-like diagnostic APK** from a committed Mend revision. It uses a disposable source archive, native prebuild and a two-day verification signer. Generated Android files and the signer are deleted after a successful build. Failed scratch is retained only when explicitly requested. The APK is copied to the artifact directory only after the privacy and signature audit passes.

For a daily-use APK with repeatable updates, use the separate [owner-signed release workflow](OWNER_ANDROID_RELEASE.md). The diagnostic signer cannot update an owner-signed installation.

## Set up once per Cloud workspace

Run setup once. Review any Android SDK license prompts interactively.

```bash
scripts/setup-cloud-android.sh
```

The scripts discover retained sibling directories named `mend-cloud-toolchain`, `mend-cloud-cache`, `mend-gradle-home` and `mend-artifacts` when present. Otherwise the original defaults are `/workspace/.mend-toolchain`, `/workspace/.mend-cache`, `$MEND_CACHE_ROOT/gradle` and `/workspace/mend-artifacts`. Explicit `MEND_TOOLCHAIN_ROOT`, `MEND_CACHE_ROOT`, `GRADLE_USER_HOME` and `MEND_ARTIFACT_DIR` take precedence. Android user data defaults to `$MEND_TOOLCHAIN_ROOT/android-user`. npm uses a disposable cache for each build. Setup does not change the user's `HOME` or system Java.

| Tool | Pin |
|---|---|
| Node / npm | 24.24.0 / 11.21.3 |
| Full JDK | Temurin 21.0.13.1+2 |
| Android command-line tools | 20.0 (build 14742923) |
| Android SDK | Platform 37.0, build-tools 37.0.0 and 36.0.0, platform-tools, NDK 27.1.12297006, CMake 3.22.1 |
| Gradle | 9.4.1 from the generated wrapper. Its checksum is pinned by `prepare-verification.sh` |

The setup script asks `sdkmanager` to install the listed packages. Build-tools 36.0.0 and platform-tools are needed by the observed Gradle build. The platform-tools package has no versioned ID, so setup installs the available revision and preflight checks its registration and `adb`. The observed revision was 37.0.3. Review any license prompt interactively. The script never accepts licenses automatically. The build runs a local preflight before `npm ci` and checks the installed package IDs and tool paths. If a package is missing, run setup first. Gradle may still install other ancillary SDK packages covered by an accepted license, as described in the [Android SDK documentation](https://developer.android.com/studio/intro/update).

Command-line tools 20.0 can print a non-blocking SDK XML version 4 warning while reading current package metadata. The setup script still checks the installed package IDs and tool paths before reporting success.

In the managed Cloud environment, the Java helper derives the current proxy host and port from `HTTPS_PROXY`. It validates every CA in the runtime-provided `CODEX_PROXY_CERT` bundle and imports them into a private copy of the system trust store under the toolchain root. A fingerprint of the bundle and base store permits reuse. Java settings apply only to the script and its children. The generated Android project also receives scoped Gradle system properties, so its daemon uses the same proxy and trust store. For the older `proxy:8080` Cloud endpoint without a bundle, the helper fills missing Java proxy and system CA settings while honoring explicit JVM settings. Other environments retain their existing Java and proxy settings. Curl and npm keep their inherited settings. Do not bypass the proxy or TLS checks.

The helper supplies the system CA store's published default integrity password (`changeit`) only for that scoped store. This is not an app, account or distribution credential. The disposable verification keystore uses Android's public debug convention (`android` / `androiddebugkey`) and is deleted with the generated native project. It must never sign a pilot or production build.

The [Expo overview](https://github.com/expo/skills/blob/759923e0f388dbdab41d014a47fbf87a74bf6621/plugins/expo/skills/expo-overview/SKILL.md) and [development build guidance](https://github.com/expo/skills/blob/759923e0f388dbdab41d014a47fbf87a74bf6621/plugins/expo/skills/expo-dev-client/SKILL.md) inform the local native build approach. The [Vercel native dependency guidance](https://github.com/vercel-labs/agent-skills/blob/18e8440f8e9eebe072fe1617bf19af957e942a97/skills/react-native-skills/rules/monorepo-native-deps-in-app.md) favors keeping native dependencies in the app package for autolinking. The workflow retains the existing app configuration and dependencies. It does not use a hosted build service.

## Build and verify

For the installable daily APK, first push and merge the reviewed change, confirm the exact GitHub `main` SHA and follow the [owner release guide](OWNER_ANDROID_RELEASE.md). The owner build runs the strict checks at build time. The diagnostic commands below archive a committed revision, defaulting to `HEAD`, and exclude uncommitted files.

```bash
scripts/build-cloud-apk.sh
scripts/build-cloud-apk.sh --strict
scripts/build-cloud-apk.sh --strict --ui
```

These commands are optional local diagnostics. The first reports a failed live `npx expo install --check` and continues with the unchanged lockfile. Strict mode stops on that failure. Unset `MEND_BUILD_VARIANT` to verify the canonical app ID. Add `--ui` for visible changes when diagnosing them. An optional commit can follow the flags. No separate pre-push suite or diagnostic APK is required.

The script checks the pinned tools, runs clean `npm ci`, Expo compatibility, TypeScript, lint, formatting, Jest and reminder checks, then performs clean Android prebuild, disposable signing, Gradle release compilation and the packaged APK audit. It validates the native ABI set and reports the source commit, output path and SHA-256. The default work directory is the sibling `mend-build-work`. Set `MEND_WORK_ROOT` for a disk-backed location with sufficient space and `GRADLE_USER_HOME` for a reusable disk-backed cache. Existing artifacts are never overwritten.

The compatibility check makes up to three attempts, with two retries for recognized proxy or connection timeouts. Strict mode still stops on dependency mismatches, other failures or exhausted retries. Setup removes only temporary downloads and extraction directories it created. Build cleanup removes its own temporary checkout and staging file, unless failed-build retention is enabled. Existing downloads, caches and published artifacts are preserved.

`--ui` runs the existing browser harness after host checks. It uses `MEND_CHROMIUM_EXECUTABLE` when set, otherwise the Playwright cache. The script checks that the selected browser launches before host checks. Install the pinned Playwright browser with `npx playwright install chromium` if needed. No browser or package is installed automatically. Successful screenshots and `run.json` are saved in a unique `ui-<commit>-<suffix>` directory under `MEND_UI_ARTIFACT_DIR`, which defaults to the sibling `mend-ui-artifacts` directory outside the APK artifact directory. Review the screenshots and interactions against the [approved design](../design/INDEX.md) using the [visual review procedure](WORKFLOW.md#visual-and-navigation-review). Record the review and any remaining device checks. Browser tests cannot certify Android system Back, TalkBack, safe areas, font scaling, encrypted storage or notification behavior.

The APK audit uses Android build-tools `aapt2`, `apkanalyzer` and `apksigner` to check privacy rules, embedded JavaScript and the temporary signer. Native compilation can take many minutes even with cached dependencies. A successful build establishes the checks run for that commit and ABI set. Installed Android checks remain separate.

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

Preflight reports available space for work, Gradle cache and artifacts. It warns when work or Gradle cache space falls below 5 GiB. It also reports available memory when detectable. These reports do not block the build. The standard profile uses two Gradle workers, a 2 GiB Gradle heap, 768 MiB metaspace, a 512 MiB Kotlin daemon heap and two active JVM processors. Native CMake and make parallelism default to two jobs. Below an estimated 4 GiB available memory, the defaults use one worker, a 1536 MiB heap and one native job. Gradle parallel execution is disabled. The build applies these settings to its child processes only.

When `taskset` and CPU affinity are available, the script selects up to two allowed CPUs for Gradle. Set `MEND_CPU_AFFINITY=0` to disable this limit. `MEND_GRADLE_WORKERS` accepts a positive integer. `MEND_GRADLE_JVM_ARGS` replaces the full Gradle JVM argument string. `CMAKE_BUILD_PARALLEL_LEVEL` and `MAKEFLAGS` can also be set by the caller. Explicit settings take precedence. Free memory and disk before retrying a resource failure.

On failure, `MEND_KEEP_FAILED_BUILD=1` retains the generated checkout and log and prints its location. The directory may contain the disposable signer and build configuration. Keep it private and delete it after diagnosis. A manual retry does not automatically audit or copy an APK.

## Troubleshooting

- For a missing SDK package or tool, run `scripts/setup-cloud-android.sh` and review the requested license. The build preflight does not install anything or accept terms.
- For managed Java TLS failures, check that the current Cloud session supplies its proxy and CA bundle. Use the approved Cloud command path if the ordinary shell cannot reach the proxy. The helper fails if the bundle cannot be validated. Keep certificate verification enabled.
- If the Gradle daemon disappears, check free disk and memory. Use a disk-backed work directory and the resource profile above. For a metaspace error, account for total available memory when adjusting the limit.

## Download privately from Codex Cloud

The build script writes an APK to `MEND_ARTIFACT_DIR` only after the local audit passes. It prints the verified filename, commit, SHA-256 and ABI set. Optional synthetic UI evidence is stored separately. The artifact directory is separate from the repository and is the only directory served below.

In the Codex Cloud workspace, confirm that port `3000` is configured as an HTTP preview and free for this server. Start the authenticated preview with the restart-on-wake launcher:

```bash
source scripts/cloud-android-env.sh
artifact_dir="$MEND_ARTIFACT_DIR"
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
