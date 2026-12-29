# Development and local verification workflow

This workflow applies to Mend v0.1. Introduce checks with the code they verify, starting at [E1a](BACKLOG.md#first-planned-work--e1--m0).

**Decision.** Use one Expo application, npm and short-lived pull requests. Build the owner APK locally from the verified merged main commit. GitHub Actions definitions are disabled to avoid hosted billing. Keep pilot and production signing local under the owner's control. Publishing stays manual. The [distribution plan](DISTRIBUTION.md) covers store accounts separately.

The [Codex Cloud Android workflow](CLOUD_ANDROID_BUILD.md) documents the local build script, build-time checks and an authenticated, owner-only APK download. It does not upload artifacts.

## A change from start to finish

1. Branch from current `main` for one small outcome, for example `e1b/encrypted-restart`. Include the backlog ID, impacted acceptance cases, relevant guidance, available evidence and device gaps in the pull request. Use fictional data throughout. See the [coverage map](TESTING_STRATEGY.md#engineering-coverage-map) for the primary test environment.
2. Review the diff for private data, unexpected permissions, new dependencies and migration effects. Push the feature branch and open a pull request. A separate pre-push test or diagnostic APK is not required.
3. Review and merge the pull request into `main`. A solo maintainer can review their own diff. Record relevant findings and blockers in the pull request. Keep implementation branches short.
4. Confirm the exact merged GitHub `main` SHA, fetch that commit, and run the [owner build](OWNER_ANDROID_RELEASE.md) from that revision. Build the installable APK only after the merge. If build-time checks fail, fix or revert through another reviewed merge before building again. Never erase a store to recover a build. If a newer schema has reached a device, prove backward compatibility or ship a forward repair.

The [release checklist](DEFINITION_OF_DONE.md) remains separate from source publication. Record the exact main SHA and audited artifact identity.

## Build inputs and dependency policy

| Area | Decision | Evidence required |
|---|---|---|
| App and runtime | One root package. Start from the [M0 runtime proposal](IMPLEMENTATION_PLAN.md#starting-assumptions). Record exact Expo, React, React Native, Node and npm versions after compatibility checks. | Record runtime versions in version-controlled project metadata. Match them in local development and verification. |
| JavaScript dependencies | Commit `package-lock.json`. Use [npm ci](https://docs.npmjs.com/cli/v11/commands/npm-ci/) in clean checkouts. Use the installed Expo CLI for SDK-aware dependency changes. Review install scripts, dependency source and native permission changes before accepting an update. | Reject mismatched manifests, extra package-manager locks and unexpected tracked changes. Pin test and diagnostic tools. Avoid unreviewed downloads of latest tools. |
| Android toolchain | Record JDK, Android SDK and build tools, NDK when required, Android Gradle plugin and [Gradle wrapper](https://docs.gradle.org/current/userguide/gradle_wrapper.html). Record the host OS and toolchain versions used for verification. | Verify the Gradle distribution checksum. Record resolved native dependencies. Review dynamic or changing inputs. Keep any [Gradle dependency locks](https://docs.gradle.org/current/userguide/dependency_locking.html) outside disposable native output and restore them during generation. |
| Native code | Use [Expo Continuous Native Generation](https://docs.expo.dev/workflow/continuous-native-generation/). Commit app config, plugins, assets and local Expo module source. Regenerate the Android project in a disposable checkout. | Clean generation must reproduce SQLCipher, backup exclusions, signing variants and, from M4, the [reminder receiver](../architecture/NOTIFICATIONS.md). Never depend on edits only inside generated Android files. |
| Maintenance | Review dependency updates in focused PRs. Separate SDK migrations from feature changes. Keep a single compatible version of each native dependency and check autolinking. | Explain the need, inspect lockfile and permission changes, run a clean build and repeat affected device checks. Re-run storage upgrade and offline startup after SDK changes. |

The [required engineering guidance](REQUIRED_SKILLS.md) informs package ownership, native generation and development builds. Build tools may need network access to restore dependencies. The installed release app must work offline with no internet permission.

The pinned Expo skill now routes Expo commands through its unpinned `@latest` agent CLI. The build script uses the Expo CLI installed by `npm ci` from the checked-in lockfile. This keeps build inputs repeatable. The script does not use EAS, remote builds or uploads.

## Local verification contract

The owner build runs the strict host and Android checks on the selected committed `main` revision after merge. Use `scripts/build-owner-apk.sh --ui "$MEND_MAIN_COMMIT"` for visible changes. The script archives that revision, installs from the lockfile, checks Expo compatibility, runs TypeScript, lint, formatting and tests, performs the applicable browser review, generates Android cleanly, signs the release and audits the packaged output. Record the commit and results. A blocked check remains unverified.

No separate pre-push suite is required. For diagnosis, `scripts/build-cloud-apk.sh --strict` and `--ui` can produce a disposable-signer APK locally. See [AGENTS.md](../../AGENTS.md#source-publication-and-apk-builds) and the [owner release guide](OWNER_ANDROID_RELEASE.md). Build tools may need network access to resolve dependencies.

Review documentation links and acceptance IDs when changing specifications. Catalog inputs, bundled art, native code, migrations, plugins, lockfiles and tests require build-time verification. Preserve historical answer meanings and version changes to question semantics. Add tests with each feature. Keep [D01–D17](DATABASE_TESTS.md), [S01–S08](../architecture/STATE_MANAGEMENT.md#acceptance-checks) and [N01–N14](NOTIFICATION_TESTS.md) mapped to their actual test environments. Host tests cannot certify Android encryption, reboot or notification delivery.

## Visual and navigation review

For changes affecting screens, navigation or actions, user-facing text, layout, theme, assets or accessibility, add `--ui` to the owner build from merged `main` and inspect its evidence. For a standalone browser check in a normal checkout, run `npm run verify:ui` after the host checks. Pure backend changes need no browser run unless they affect a visible flow. Use synthetic fixtures. Install Chromium with `npx playwright install chromium` when needed, or set `MEND_CHROMIUM_EXECUTABLE` to an available Chromium executable. Standalone screenshots are written to the ignored local `test-output/ui/` directory. The build wrapper saves its screenshots and manifest under the separate `mend-ui-artifacts` directory by default and prints the path. Keep screenshots outside Git and share only sanitized evidence.

The browser renders source components with host adapters and fixtures. Inspect the generated screenshots at the reported viewport and text sizes. Compare changed screens with the relevant [approved design](../design/INDEX.md) and neighboring flows. Exercise entry, actions and Back through each affected route. Check the expected destination, return focus and scroll position, visible labels and 48 dp touch targets where observable. Review pause and privacy behavior when relevant. Request user approval before implementing a necessary deviation from the approved design. Fix failures and repeat the affected flow and its neighbors.

The build runs the host Expo Router tests for route guards and navigation state. For diagnosis, run `npm test` locally. Record the revision, command, viewport and text sizes, routes and checks inspected, result, and screenshot location. Record failures or blocked checks with their cause and remaining scope. A screenshot alone cannot establish accessibility or navigation behavior.

Browser component renders and host router tests leave installed Android checks pending. Verify system Back, native tabs, keyboard behavior, system font scaling, TalkBack, safe areas, SQLite and app-switcher privacy on Android as applicable. Record the device, OS and build separately. Build-time Android checks and the release checklist still apply. An explicit owner deferral must be recorded with the outstanding evidence and release hold.

## Android variants and privacy

The inspected SDK 58 template declares [internet access](https://github.com/expo/expo/blob/5dff6ca95f0855103ea5713ddd13310cbb0810b7/templates/expo-template-bare-minimum/android/app/src/main/AndroidManifest.xml) and assigns [debug signing to the release build](https://github.com/expo/expo/blob/5dff6ca95f0855103ea5713ddd13310cbb0810b7/templates/expo-template-bare-minimum/android/app/build.gradle). These are upstream template observations. Verify the chosen generated project and every packaged variant.

| Artifact | Purpose | Signing and handling |
|---|---|---|
| Development client | Local iteration with Metro and native debugging | Separate development ID. Allow development tooling only here. Synthetic data only. |
| Verification APK | Local release-like build, embedded JS and assets, production privacy policy | Distinct test ID and disposable verification certificate. No distribution key. Inspect locally and discard after device tests. |
| Pilot APK | Install and upgrade on approved devices | Stable owner-controlled ID and key. Preserve upgrade compatibility, keep keys outside Git and record certificate identity. |
| Play bundle, if chosen | Store submission | Build locally from the approved commit using the designated upload key. Verify the bundle and an installed Play test build separately. [Expo local release guide](https://docs.expo.dev/guides/local-app-production/). |

Keep the verification and pilot configurations identical except for documented identifiers, signing and test-only fixtures. Confirm the install and update path before switching from direct distribution to Play. If the signer will differ, plan a deliberate JSON transfer and verify it on synthetic records before removing an existing install. Build twice from clean checkouts at M0.1 and after toolchain changes. Compare resolved inputs, permissions, assets and observed behavior. Record each artifact digest for traceability. Disposable signing means byte equality is not the acceptance criterion.

- Run [APK Analyzer](https://developer.android.com/tools/apkanalyzer) on the packaged manifest and file list. Check application ID, versions, debuggability, permissions, exported components, embedded JS and local assets. Reject unapproved changes, especially internet access, boot receivers before their milestone or automatic transfer of private files. Allow `SCHEDULE_EXACT_ALARM` only for explicitly timed plan reminders and `POST_NOTIFICATIONS` where required. Reject `USE_EXACT_ALARM`, alarm-clock and battery-exemption dependencies. Inspect the referenced backup XML as well.
- Verify the APK signature and signing certificate with [apksigner](https://developer.android.com/tools/apksigner). A shipping build must fail if the designated key is absent or the certificate differs. Never fall back to a debug key. Record version code, commit, artifact digest, certificate fingerprint and result in the local release record.
- Stop Metro, launch the candidate in airplane mode, restart with a synthetic journal and test an upgrade retaining the entry. These are device checks. No automatic upload to GitHub Releases, Expo or a store.

## Local safeguards and cost

- No GitHub Actions workflow is configured, to avoid hosted billing. No hosted artifacts, credentials or distribution are configured.
- Review native scripts, config plugins and install scripts as executable changes. Use fictional data and keep signing keys, private exports and credentials outside Git. Review untrusted changes before running their code locally.
- Use a disposable checkout for native generation and disposable signing. Do not log private records or environment secrets.

## Commissioning checks

Run relevant checks locally at M0 and after material toolchain changes. C01–C05 are planned verification exercises. Record each result and any missing evidence. Run C06 at M6 before distributing a build.

| ID | Test | Expected result |
|---|---|---|
| C01 | Change an explanatory document and introduce a broken local link in a disposable copy | Review resolves links and identifies the broken link. |
| C02 | Change a catalog key or remove a bundled asset in a disposable copy | Relevant validation detects the incompatible key or missing asset. |
| C03 | Alter a dependency without updating its lock or remove a required build input | Clean installation or build fails without silently repairing tracked files. |
| C04 | Build two clean Android verification APKs, then introduce an unwanted release permission in a disposable copy | Valid builds pass inspection. The privacy regression fails inspection. |
| C05 | Omit required build or audit evidence from a review record | The review remains unverified. No credentials or distribution are required. |
| C06 | Attempt a local candidate build without the expected signer and exercise an upgrade with synthetic data | Missing signer blocks release. Correctly signed upgrade retains the prior journal. |
