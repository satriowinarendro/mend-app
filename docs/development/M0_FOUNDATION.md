# M0 foundation evidence

This checkpoint contains a synthetic-only Android fixture, storage boundary, and local verification procedure. It does not implement product screens or authorize real journal data.

## 23 December 2026 decision

The owner chose to start M1 while deferring Android device evidence. M0 remains open. Device execution, encryption and recovery behavior, offline startup, privacy behavior, commissioning and release verification remain pending. The decision permits M1 development with synthetic data and does not authorize a pilot or real-data use. Clean build and pre-push checks retain their separate evidence requirements.

## Local checks

Use Node 24.24.0 and npm 11.21.3. Install JDK 21 and the Android SDK inputs listed in the local verification procedure. Run `npm ci`, `npx expo install --check`, `npm run typecheck`, `npm run lint`, `npm run format:check` and `npm test`.

For a Metro development client, set `MEND_BUILD_VARIANT=development` when generating Android and running Expo. This uses the separate `dev.mend.foundation.dev` ID and permits network access for Metro. Regenerate cleanly when switching variants. The default configuration uses `dev.mend.foundation` and blocks Internet access.

For a disposable release-like verification APK, generate with `npx expo prebuild --platform android --clean --no-install`, then run `bash scripts/prepare-verification.sh`. From `android`, run `./gradlew :app:assembleRelease`. From the repository root, run `python3 scripts/audit-apk.py android/app/build/outputs/apk/release/app-release.apk android/app/debug.keystore`. The preparation script replaces only the generated debug keystore with a short-lived disposable key and pins the generated Gradle distribution checksum. Never use this signer for a pilot or production release.

## Evidence and limits

| Check | Current evidence |
| --- | --- |
| Host quality | TypeScript, ESLint, formatting and Jest checks pass. Jest covers storage-state decisions and the bounded JSON codec. |
| Native generation | Clean Expo prebuild generated SQLCipher configuration and backup rules excluding all documented domains from cloud, device and iOS transfer. Generated manifest and XML inspected as source. |
| Android bundle | The audited release APK contains `assets/index.android.bundle`. APK packaging and the embedded bundle were verified. Runtime execution remains unverified. |
| Native build and APK | The pinned Cloud toolchain built and audited a release-like `arm64-v8a` APK. The all-ABI attempt exhausted the available Cloud workspace disk. The APK stays outside Git and can be retrieved with the documented [owner-only download workflow](CLOUD_ANDROID_BUILD.md). This diagnostic result is not a production build or a pre-push verification pass. |
| Android runtime | Pending. No physical device or KVM was available in the sandbox. SQLCipher encryption, plaintext SQLite rejection, process restart, failure and migration behavior, JSON file round trip and offline startup require device evidence. |
| Privacy | The APK audit verified the manifest, backup and data-extraction XML rules, disallowed permissions, embedded bundle and disposable signer. App-switcher behavior, logs and actual transfer behavior remain unverified. M0 is still open. |
| Local commissioning | C01–C05 remain pending. No GitHub Actions workflow, public artifact upload or distribution is configured. |

The database refuses to replace ambiguous existing storage. Recovery after an interrupted first initialization is deliberately blocked pending a reviewed recovery procedure. The JSON check uses a temporary cache file and the fixed synthetic codec. A second clean installation, user-selected file handling and full staged restore remain pending.

Before creating a new store, the app checks SQLCipher on a separate in-memory connection and closes it. The persistent connection checks again before setting its key. A host mock covers missing-cipher ordering and probe closure. Native verification remains pending.

## E1b device procedure

Use a disposable Android device or emulator with no personal records. Use the audited, bundled verification APK from the [Cloud build workflow](CLOUD_ANDROID_BUILD.md) or the local build above. Confirm its ABI matches the device. Record the commit, APK SHA-256, signer fingerprint, ABI, device model and Android version. Record relevant resource constraints when exercising resource limits. Keep evidence synthetic and outside Git if it contains device identifiers. The disposable signer must never be used for a pilot.

| Action | Expected observation |
|---|---|
| Install the verification APK. Stop Metro and any development server. Enable airplane mode and confirm Wi-Fi and mobile data are off. Launch **Mend Foundation** from the launcher. | The foundation screen opens without a server. |
| Tap **Save fictional entry**, then **Read fictional entry**. | Both actions display `Fictional journal entry`. |
| Open Android Settings, find **Mend Foundation** under Apps and tap **Force stop**, then confirm. Keep airplane mode enabled. Launch the app from the launcher and tap **Read fictional entry** without saving first. | The app opens offline and displays the same entry. |
| Tap **Check synthetic JSON file**. | The screen displays `Synthetic JSON file round trip passed`. The check uses a fixed cache file and attempts deletion in a finally block. |

For a dedicated privacy pass, tap **Read fictional entry**, then open Android's recent apps switcher and inspect the preview for the displayed entry. Return to the app, tap **Check synthetic JSON file** and inspect the preview again. Check app logs with authorized debugging tools on the disposable device while repeating the actions. Record preview and log observations separately. A visible entry in the preview or logs fails the corresponding privacy assertion. Inspect the packaged manifest and backup rules using the APK audit above. Actual backup and device-transfer behavior requires separate evidence.

Record actual observations and status for each [database test criterion](DATABASE_TESTS.md#native-foundation-and-recovery). The following coverage applies after the procedure is run.

| Check | Coverage | Remaining evidence |
|---|---|---|
| D01 / M0.2 | Partial if offline cold start and the saved entry survive force-stop. | Prove cipher support and plain SQLite rejection with controlled access to the synthetic database. Exercise missing-cipher build, wrong key, lost key and cancelled authentication separately. The bundled screen cannot induce these cases, and it has no authentication gate. |
| D04 / M0.4 | Partial for observed offline launch, preview and logs plus the packaged audit. | Verify actual transfer behavior and cache cleanup after interruption on a disposable device. |
| D05 / M0.5 | Partial for the fixed local cache round trip. | Export and restore on a second clean install with a distinct key, compare logical fields, and test cancellation, malformed and valid edited files and resource limits. The bundled screen has no file picker or restore path. |

For controlled D01 negatives, use an isolated diagnostic build or harness with only synthetic data and explicit fixture setup. Verify the original store and key state before and after each failure, and confirm no replacement key or schema was created. A plain SQLite reader must fail to read the encrypted test schema. Do not extract or log keys. A release-like app may disallow `run-as`; use an authorized diagnostic environment with access to the synthetic file. Record D02 and D03 transaction and migration exercises separately, including the original version and contents after rollback. Do not add diagnostic controls to the pilot or reset storage to make a failing case pass.

For each check record the fixture, expected result, observed result, pass/fail/partial/pending status and remaining gaps alongside the build and device details. Host tests cover decision logic and codec validation only. M0 remains open until the required native evidence is collected.

## Local verification run

The 22 December 2026 local pre-push attempt, after removing the hosted workflow, passed a clean `npm ci`, TypeScript, ESLint, Prettier and Jest (2 suites, 4 tests). Live `npx expo install --check` reported recommendations for Expo ~58.1.4 and React Native 0.88.2 against the locked Expo 58.0.26 and React Native 0.88.1. `EXPO_OFFLINE=1 npx expo install --check` passed against the installed SDK metadata, which reports that offline validation is unreliable. No dependency upgrade was made in this documentation and workflow adjustment.

Clean Android prebuild and disposable signer generation passed in that local attempt. The Gradle wrapper download was refused in this environment. Retrying with the checksum-verified local Gradle distribution reached dependency resolution but could not resolve `org.gradle.toolchains.foojay-resolver-convention:1.0.0` from the configured repositories, so no APK was produced by that attempt. The separate Cloud diagnostic build is recorded in the table above. C01–C05 commissioning and Android runtime verification remain pending. M0 remains open.
