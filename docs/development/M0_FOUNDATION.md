# M0 foundation evidence

This checkpoint contains a synthetic-only Android fixture, storage boundary, and verification workflow. It does not implement product screens or authorize real journal data.

## Local checks

Use Node 24.24.0 and npm 11.21.3. Install JDK 21 and the Android SDK inputs listed in the verification workflow. Run `npm ci`, `npx expo install --check`, `npm run typecheck`, `npm run lint`, `npm run format:check` and `npm test`.

For a Metro development client, set `MEND_BUILD_VARIANT=development` when generating Android and running Expo. This uses the separate `dev.mend.foundation.dev` ID and permits network access for Metro. Regenerate cleanly when switching variants. The default configuration uses `dev.mend.foundation` and blocks Internet access.

For a disposable release-like verification APK, generate with `npx expo prebuild --platform android --clean --no-install`, then run `bash scripts/prepare-verification.sh`. From `android`, run `./gradlew :app:assembleRelease`. From the repository root, run `python3 scripts/audit-apk.py android/app/build/outputs/apk/release/app-release.apk android/app/debug.keystore`. The preparation script replaces only the generated debug keystore with a short-lived disposable key and pins the generated Gradle distribution checksum. Never use this signer for a pilot or production release.

## Evidence and limits

| Check | Current evidence |
| --- | --- |
| Host quality | TypeScript, ESLint, formatting and Jest checks pass. Jest covers storage-state decisions and the bounded JSON codec. |
| Native generation | Clean Expo prebuild generated SQLCipher configuration and backup rules excluding all documented domains from cloud, device and iOS transfer. Generated manifest and XML inspected as source. |
| Android bundle | Expo Android JavaScript export is checked separately from native compilation. |
| Native build and APK | Local Gradle dependency resolution was blocked by the sandbox proxy. CI builds and inspects the packaged APK when the workflow runs. No packaged APK or signature has been verified locally. |
| Android runtime | Pending. No physical device or KVM was available in the sandbox. SQLCipher encryption, plaintext SQLite rejection, process restart, failure and migration behavior, JSON file round trip and offline startup require device evidence. |
| Privacy | Packaged manifest, backup resources, permissions and signer require the APK audit. App-switcher behavior, logs and actual transfer behavior remain unverified. |
| CI | Full verification runs on each applicable event. Documentation-only classification and C01 commissioning remain pending. No artifacts are uploaded, no secrets are used and no distribution is configured. |

On a disposable Android device, save the fictional entry, stop the process, disable network access and reopen the bundled build. Read the entry and run the synthetic JSON file check. Verify the database cannot be read by plain SQLite. Exercise missing-key, interrupted initialization and migration failures without deleting the original data. Capture only synthetic evidence. A successful build alone does not complete M0.

The database refuses to replace ambiguous existing storage. Recovery after an interrupted first initialization is deliberately blocked pending a reviewed recovery procedure. The JSON check uses a temporary cache file and the fixed synthetic codec. A second clean installation, user-selected file handling and full staged restore remain pending.
