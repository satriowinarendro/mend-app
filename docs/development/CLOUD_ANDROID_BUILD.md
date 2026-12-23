# Local Android builds in Codex Cloud

This workflow creates a **release-like diagnostic APK** from a committed Mend revision. It uses a disposable source archive, native prebuild and a two-day verification signer. Generated Android files and the signer are deleted after the build. The APK is copied to `/workspace/mend-artifacts` only after the privacy and signature audit passes.

## Set up once per Cloud workspace

Run `scripts/setup-cloud-android.sh`. It installs the pinned tools under `/workspace/.mend-toolchain` and keeps the shared Gradle cache under `/workspace/.mend-cache/gradle`. Android user data lives under `.mend-toolchain`. npm uses a disposable cache for each build. It does not change the user’s `HOME` or system Java.

| Tool | Pin |
|---|---|
| Node / npm | 24.24.0 / 11.21.3 |
| Full JDK | Temurin 21.0.13.1+2 |
| Android command-line tools | 20.0 (build 14742923) |
| Android SDK | Platform 37.0, build-tools 37.0.0, NDK 27.1.12297006, CMake 3.22.1 |
| Gradle | 9.4.1 from the generated wrapper. Its checksum is pinned by `prepare-verification.sh` |

The SDK packages use `android-sdk-license`. On a fresh SDK root, the setup script runs the license review interactively. Accept that license for the listed packages and decline unrelated TV, XR, preview, GDK and emulator-image licenses.

Command-line tools 20.0 can print a non-blocking SDK XML version 4 warning while reading current package metadata. The setup script still checks the installed package IDs and tool paths before reporting success.

The Cloud Java helper derives the current managed HTTPS proxy host/port and applies them only to Java child processes. It also selects the existing system CA store at `/etc/ssl/certs/java/cacerts` when available. Curl and npm keep the inherited proxy and TLS settings. If the ordinary sandbox cannot reach the proxy, rerun the same setup/build command through the approved Cloud command path. Do not bypass the proxy or TLS checks.

The helper supplies the system CA store's published default integrity password (`changeit`) only when Java needs that store. This is not an app, account or distribution credential. The disposable verification keystore uses Android's public debug convention (`android` / `androiddebugkey`) and is deleted with the generated native project. It must never sign a pilot or production build.

## Build an APK

```bash
scripts/build-cloud-apk.sh
```

The default source is `HEAD`. Pass a committed revision as the first argument to build it explicitly. The script archives that commit, runs `npm ci`, host checks, clean Android prebuild, the disposable signing preparation, Gradle `assembleRelease`, and `scripts/audit-apk.py`. The audit uses Android build-tools `aapt2`, `apkanalyzer` and `apksigner` to resolve manifest XML resources and check privacy rules, embedded JavaScript and the temporary signer. The disposable checkout uses a private `mktemp` directory under `/dev/shm` by default so generated dependencies and intermediates do not fill the Cloud workspace. Override it with `MEND_WORK_ROOT` if needed. The audited APK alone is copied to `/workspace/mend-artifacts`. It reports the commit, output path, native ABI set and SHA-256. Existing artifacts are never overwritten.

`npx expo install --check` runs against live Expo metadata. The latest check reported Expo 58.0.26 → expected `~58.1.5`, expo-sqlite 58.0.19 → expected `~58.0.20`, React Native 0.88.1 → expected `0.88.2`, and jest-expo 58.0.17 → expected `~58.0.18`. The diagnostic build preserves the checked-in lock and can continue after printing these results. The live check remains part of the repository’s pre-push contract, and known drift keeps release verification on hold until resolved and rechecked. A diagnostic APK is not a passed pre-push check.

The Cloud build defaults to `arm64-v8a` because full-ABI native compilation exhausted this workspace’s disk during setup. The script sets both React Native’s architecture property and the generated app’s Android `abiFilters`, then checks the APK’s native libraries match. To request other supported ABIs, set the list explicitly, for example:

```bash
MEND_ANDROID_ARCHITECTURES=arm64-v8a,x86_64 scripts/build-cloud-apk.sh
```

To build a different committed revision, pass its ref as the first argument. Report the ABI set with the artifact. This build does not test install, SQLCipher behavior, offline restart, storage recovery or notifications because no Android emulator or physical-device tests have run. It does not use production signing, EAS, a store, Vercel or any deployment service.

## Download privately from Codex Cloud

The build script writes only an APK that passed the local audit to `/workspace/mend-artifacts`. It prints the verified filename, commit, SHA-256 and ABI set. The artifact directory is separate from the repository and is the only directory served below.

In the Codex Cloud workspace, confirm that port `3000` is configured as an HTTP preview and free for this server. Start the authenticated preview with the restart-on-wake launcher:

```bash
/usr/bin/python3 -IS /run/codex/preview.py start 3000 /usr/bin/python3 -m http.server 3000 --bind 0.0.0.0 --directory /workspace/mend-artifacts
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
