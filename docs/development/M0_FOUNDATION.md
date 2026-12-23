# M0 foundation evidence

This checkpoint contains a synthetic-only Android fixture, storage boundary, and local verification procedure. It does not implement product screens or authorize real journal data.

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

On a disposable Android device, save the fictional entry, stop the process, disable network access and reopen the bundled build. Read the entry and run the synthetic JSON file check. Verify the database cannot be read by plain SQLite. Exercise missing-key, interrupted initialization and migration failures without deleting the original data. Capture only synthetic evidence. A successful build alone does not complete M0.

The database refuses to replace ambiguous existing storage. Recovery after an interrupted first initialization is deliberately blocked pending a reviewed recovery procedure. The JSON check uses a temporary cache file and the fixed synthetic codec. A second clean installation, user-selected file handling and full staged restore remain pending.

## Local verification run

The 22 December 2026 local pre-push attempt, after removing the hosted workflow, passed a clean `npm ci`, TypeScript, ESLint, Prettier and Jest (2 suites, 4 tests). Live `npx expo install --check` reported recommendations for Expo ~58.1.4 and React Native 0.88.2 against the locked Expo 58.0.26 and React Native 0.88.1. `EXPO_OFFLINE=1 npx expo install --check` passed against the installed SDK metadata, which reports that offline validation is unreliable. No dependency upgrade was made in this documentation and workflow adjustment.

Clean Android prebuild and disposable signer generation passed in that local attempt. The Gradle wrapper download was refused in this environment. Retrying with the checksum-verified local Gradle distribution reached dependency resolution but could not resolve `org.gradle.toolchains.foojay-resolver-convention:1.0.0` from the configured repositories, so no APK was produced by that attempt. The separate Cloud diagnostic build is recorded in the table above. C01–C05 commissioning and Android runtime verification remain pending. M0 remains open.
