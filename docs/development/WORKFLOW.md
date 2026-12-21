# Development workflow and continuous integration

Proposed for Mend v0.1. No automation, repository settings, signing credentials or project files are configured by this plan. Introduce checks with the code they verify, starting at [E1a](BACKLOG.md#first-planned-work--e1--m0).

**Decision.** Use one Expo application, npm, short-lived pull requests and GitHub Actions on standard hosted Linux runners. Automate verification and a disposable Android build. Keep pilot and production signing local under the owner's control. Publishing stays manual. The [distribution plan](DISTRIBUTION.md) covers store accounts separately.

## A change from start to finish

1. Branch from current `main` for one small outcome, for example `e1b/encrypted-restart`. Include the backlog ID, impacted acceptance cases, relevant guidance, test evidence and device gaps in the pull request. Use fictional data throughout. See the [coverage map](TESTING_STRATEGY.md#engineering-coverage-map) for the primary test environment.
2. Run the same checks locally as CI. Review the diff for private data, unexpected permissions, new dependencies and migration effects. Reviewers should be able to reproduce the relevant failure and verify the result.
3. Squash a passing change into `main`. A solo maintainer can review their own diff. Propose one required status after the workflow has demonstrated both success and intentional failure. Keep implementation branches short. Skip a persistent development branch and release branches for the personal build.
4. Verify the merged commit. If it fails, stop candidate builds and fix or revert the change. Never roll a database back by force or erase a store to recover a build. If a newer schema has reached a device, prove backward compatibility or ship a forward repair.

```mermaid
flowchart TD
 A["Pull request or main update"] --> B["Classify complete diff"]
 B --> C["Check documentation and content"]
 B --> D{"App inputs changed?"}
 D -->|Yes or unknown| E["Install and verify app"]
 E --> F["Build and inspect Android APK"]
 D -->|Proven docs only| G["Record skip reason"]
 C --> H{"Mend verification"}
 F --> H
 G --> H
 H -->|Failed or missing| I["Fix and rerun"]
 H -->|Passed| J["Eligible for review"]
```

A passing check does not distribute a binary. A manual candidate starts from a reviewed, passing **main commit** and repeats verification before local signing and the [release checklist](DEFINITION_OF_DONE.md).

## Build inputs and dependency policy

| Area | Decision | Evidence required |
|---|---|---|
| App and runtime | One root package. Start from the [M0 runtime proposal](IMPLEMENTATION_PLAN.md#starting-assumptions). Record exact Expo, React, React Native, Node and npm versions after compatibility checks. | Record runtime versions in version-controlled project metadata. Match them in local development and CI. |
| JavaScript dependencies | Commit `package-lock.json`. Use [npm ci](https://docs.npmjs.com/cli/v11/commands/npm-ci/) in clean checkouts. Use the installed Expo CLI for SDK-aware dependency changes. Review install scripts, dependency source and native permission changes before accepting an update. | Reject mismatched manifests, extra package-manager locks and unexpected tracked changes. Pin test and diagnostic tools. Avoid unreviewed downloads of latest tools in CI. |
| Android toolchain | Record JDK, Android SDK and build tools, NDK when required, Android Gradle plugin and [Gradle wrapper](https://docs.gradle.org/current/userguide/gradle_wrapper.html). Select a specific supported runner OS label and record its image version. | Verify the Gradle distribution checksum. Record resolved native dependencies. Review dynamic or changing inputs. Keep any [Gradle dependency locks](https://docs.gradle.org/current/userguide/dependency_locking.html) outside disposable native output and restore them during generation. |
| Native code | Use [Expo Continuous Native Generation](https://docs.expo.dev/workflow/continuous-native-generation/). Commit app config, plugins, assets and local Expo module source. Regenerate the Android project in a disposable checkout. | Clean generation must reproduce SQLCipher, backup exclusions, signing variants and, from M4, the [reminder receiver](../architecture/NOTIFICATIONS.md). Never depend on edits only inside generated Android files. |
| Maintenance | Review dependency updates in focused PRs. Separate SDK migrations from feature changes. Keep a single compatible version of each native dependency and check autolinking. | Explain the need, inspect lockfile and permission changes, run a clean build and repeat affected device checks. Re-run storage upgrade and offline startup after SDK changes. |

The [required engineering guidance](REQUIRED_SKILLS.md) informs package ownership, native generation and development builds. Build tools may need network access to restore dependencies. The installed release app must work offline with no internet permission.

## CI contract

Run on `pull_request` targeting `main` and pushes to `main`. Support manual verification of a trusted main revision. Cancel superseded PR runs by PR number. Keep main runs separate. Use a stable final status named **Mend verification**. Never skip the entire required workflow with path filters. [GitHub can leave skipped workflow checks pending](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax).

| Stage | When | Pass condition |
|---|---|---|
| Classify | Every run | Compare the full change set including both sides of renames and deletions. Only known documentation paths may skip the app jobs. Treat unknown files, an incomplete comparison and changes to the classifier as full runs. |
| Documents and catalog | Every run | Resolve internal links and anchors, check Markdown tables and fences, validate JSON structure, IDs, cross-references, versioned answers, prompt eligibility and acceptance IDs. Check scope and safety metadata. Never execute the browser prototype as part of parsing. |
| App quality | Full run | Frozen install, Expo package compatibility, strict TypeScript with no emit, [Expo ESLint and Prettier](https://docs.expo.dev/guides/using-eslint/), rule tests and component tests using [jest-expo](https://docs.expo.dev/develop/unit-testing/). Check formatting without rewriting files. |
| Android build | Full run after app quality | Use a fresh checkout with the same toolchain and lockfile. Generate Android cleanly and run the generated Gradle wrapper for Android lint, available JVM tests and release-like APK assembly. Inspect the resulting package below. |
| Final status | Every run, even after an upstream failure | Fail on any required failed, cancelled, missing or unexpectedly skipped job. Accept a skip only for the explicitly classified documentation path. Check that the evidence matches this commit. |

**Mend-specific classification.** The `docs/content` JSON catalog, bundled art, native module code, migrations, config plugins, lockfile, tests and workflow files always require full verification. A change solely to explanatory Markdown can use the documentation route. If a documentation file becomes an app input, remove it from the allowlist first. Compare answer keys and meaning with the base revision. Preserve old labels and require a question version change when an answer changes meaning. Full manual candidate runs always build Android.

At M0, run real foundation checks on the host and the synthetic storage fixture on Android. Add tests with each feature. No placeholder green test jobs. Keep [D01–D17](DATABASE_TESTS.md), [S01–S08](../architecture/STATE_MANAGEMENT.md#acceptance-checks) and [N01–N14](NOTIFICATION_TESTS.md) explicitly mapped to their actual test environments. A host-side test cannot certify Android encryption, reboot or notification delivery.

## Android variants and privacy

The inspected SDK 58 template declares [internet access](https://github.com/expo/expo/blob/5dff6ca95f0855103ea5713ddd13310cbb0810b7/templates/expo-template-bare-minimum/android/app/src/main/AndroidManifest.xml) and assigns [debug signing to the release build](https://github.com/expo/expo/blob/5dff6ca95f0855103ea5713ddd13310cbb0810b7/templates/expo-template-bare-minimum/android/app/build.gradle). These are upstream template observations. Verify the chosen generated project and every packaged variant.

| Artifact | Purpose | Signing and handling |
|---|---|---|
| Development client | Local iteration with Metro and native debugging | Separate development ID. Allow development tooling only here. Synthetic data only. |
| Verification APK | Automated release-like build, embedded JS and assets, production privacy policy | Distinct test ID and disposable verification certificate. No distribution key. Inspect on the runner and discard. Repeat locally for device tests. |
| Pilot APK | Install and upgrade on approved devices | Stable owner-controlled ID and key. Preserve upgrade compatibility, keep keys outside Git and record certificate identity. |
| Play bundle, if chosen | Store submission | Build locally from the approved commit using the designated upload key. Verify the bundle and an installed Play test build separately. [Expo local release guide](https://docs.expo.dev/guides/local-app-production/). |

Keep the verification and pilot configurations identical except for documented identifiers, signing and test-only fixtures. Confirm the install and update path before switching from direct distribution to Play. If the signer will differ, plan a deliberate JSON transfer and verify it on synthetic records before removing an existing install. Build twice from clean checkouts at M0.1 and after toolchain changes. Compare resolved inputs, permissions, assets and observed behavior. Record each artifact digest for traceability. Disposable signing means byte equality is not the acceptance criterion.

- Run [APK Analyzer](https://developer.android.com/tools/apkanalyzer) on the packaged manifest and file list. Check application ID, versions, debuggability, permissions, exported components, embedded JS and local assets. Reject unapproved changes, especially internet access, exact alarms, boot receivers before their milestone or automatic transfer of private files. Inspect the referenced backup XML as well.
- Verify the APK signature and signing certificate with [apksigner](https://developer.android.com/tools/apksigner). A shipping build must fail if the designated key is absent or the certificate differs. Never fall back to a debug key. Record version code, commit, artifact digest, certificate fingerprint and result in the local release record.
- Stop Metro, launch the candidate in airplane mode, restart with a synthetic journal and test an upgrade retaining the entry. These are device checks. No automatic upload to GitHub Releases, Expo or a store.

## Public-repository safeguards and cost

- Use ephemeral standard Linux runners and read-only repository contents permissions. Keep checkout credentials out of later steps. No signing material, Android publishing credentials, private exports or service tokens in PR jobs. Use `pull_request` for untrusted changes. Never execute proposed code in a privileged workflow or on a personal runner.
- Pin action dependencies to reviewed immutable revisions. Review changes to workflows, config plugins, native scripts and install scripts as executable changes. Follow [GitHub secure use](https://docs.github.com/en/actions/reference/security/secure-use).
- Start without persistent build caches or uploaded artifacts. Retain only sanitized job summaries. Never print environment dumps, user records, real journals, backup paths or keys. Set initial timeouts of 10 minutes for checks and 40 minutes for Android. Tune from observed runs. Reproduce failures from a cold checkout before adding caches.
- Target **$0 hosted CI compute** while this repository remains public and uses [standard GitHub-hosted runners](https://docs.github.com/en/billing/concepts/product-billing/github-actions). Reassess before using larger runners, private visibility, persistent storage or EAS. Maintain a local equivalent for outages. A failed service run stays unresolved until reverified.

## Commissioning checks

At M0 demonstrate C01 through C05 on disposable branches before making the status required. Repeat after material workflow changes. Use the [release decision](DEFINITION_OF_DONE.md#decision-rule) before a personal pilot. Run C06 locally at M6 with the intended signer before distributing a build. A required CI check must never depend on production credentials.

| ID | Proposed test | Expected result |
|---|---|---|
| C01 | Markdown-only change followed by a broken local link | App jobs skip with a reason. Broken link fails the final status. |
| C02 | Change a catalog key or a bundled asset under docs | Full app checks run. An incompatible historical key or missing asset fails verification. |
| C03 | Alter a dependency without updating its lock or remove a required build input | Clean build fails without silently repairing tracked files. |
| C04 | Build two clean Android verification APKs, then add an unwanted release permission in a fixture | Both valid builds pass inspection. The privacy regression fails even when compilation succeeds. |
| C05 | Run a fork PR and simulate cancelled or missing build evidence | No privileged credentials or distribution. Missing required evidence cannot produce a successful status. |
| C06 | Attempt a local candidate build without the expected signer and exercise an upgrade with synthetic data | Missing signer blocks release. Correctly signed upgrade retains the prior journal. |

All commissioning checks remain pending until implementation.
