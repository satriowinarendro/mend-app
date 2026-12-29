# Working on Mend

## Required engineering and design guidance

For every task in this repository, including planning, implementation, testing, debugging and review, consult both engineering sources before making decisions. Apply the guidance relevant to the task.

1. Start with [Expo Skills](https://docs.expo.dev/skills/) and load [expo-overview](https://github.com/expo/skills/blob/main/plugins/expo/skills/expo-overview/SKILL.md). Follow its routing to the relevant official Expo skills and read their referenced guidance for the work.
2. Always load [`vercel-react-native-skills`](https://github.com/vercel-labs/agent-skills/blob/main/skills/react-native-skills/SKILL.md). Read the applicable rule files before selecting a pattern or reviewing a change.
3. For UI planning, design, implementation and review, also use [UI/UX Pro Max](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill/blob/dfb47a4fd6861a50da10e1591ea78d74fe583e1b/.claude/skills/ui-ux-pro-max/SKILL.md). Read its [native UI checklist](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill/blob/dfb47a4fd6861a50da10e1591ea78d74fe583e1b/.claude/skills/ui-ux-pro-max/references/pro-rules.md), [quick reference](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill/blob/dfb47a4fd6861a50da10e1591ea78d74fe583e1b/.claude/skills/ui-ux-pro-max/references/quick-reference.md) and [React Native guidance](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill/blob/dfb47a4fd6861a50da10e1591ea78d74fe583e1b/src/ui-ux-pro-max/data/stacks/react-native.csv). Use focused accessibility and interaction guidance for component reviews. Treat suggestions as input to the approved Mend design, safety and privacy constraints.

Use the installed skills when available. If one is missing, read its actual upstream files directly. [Required skills](docs/development/REQUIRED_SKILLS.md) records the Expo and Vercel source revisions, specific paths and fallback. For UI/UX Pro Max, the pinned upstream links above provide the fallback without installing a project dependency. If you cannot retrieve a required source, state the gap and which decision is affected. Never claim guidance was applied without reading it.

Check guidance against the target Expo SDK, Android support and Mend’s approved product, safety and privacy constraints. Record any relevant conflict or exception with the decision. A recommendation for a remote service does not authorize accounts, uploads or runtime network access.

## Project context

Read the [MVP baseline](docs/product/BASELINE.md), [scope](docs/product/MVP_SCOPE.md), [safety rules](docs/privacy/SAFETY_GUIDELINES.md), [privacy requirements](docs/privacy/PRIVACY_REQUIREMENTS.md) and [engineering plan](docs/development/IMPLEMENTATION_PLAN.md). Use [prototype requirements](docs/design/PROTOTYPE_REQUIREMENTS.md) and [validation status](docs/development/VALIDATION.md) to distinguish agreed behavior from pending checks.

Keep Mend offline, private, individual and usable without notification permission. Never add analytics, AI, accounts, network dependencies at runtime or partner communication. Capacity is a private journal event. Preserve deadlines and distinguish a missing outcome from an explicit miss.

Use synthetic fixtures. Include acceptance IDs and relevant tests with changes. Update diagrams, rules, migration tests and safety cases when behavior changes. Report checks actually run and any missing device coverage. Keep planning requests documentation-only until implementation is requested.

## Source publication and APK builds

GitHub Actions remains disabled to avoid hosted billing.

Commit the feature changes, review the diff for private data and unintended changes, then push a branch and review and merge its pull request. Confirm the exact GitHub `main` commit after merging. Build the installable owner APK once from that verified merged commit. Never distribute a feature-branch build. No separate pre-push test suite or diagnostic APK is required.

From a checkout of the intended GitHub repository, fetch and confirm the merged commit before building.

```bash
git fetch origin main &&
  MEND_MAIN_COMMIT="$(git rev-parse FETCH_HEAD)" &&
  test "$MEND_MAIN_COMMIT" = "$(git ls-remote origin refs/heads/main | cut -f1)" &&
  scripts/build-owner-apk.sh --ui "$MEND_MAIN_COMMIT"
```

Confirm that the fetched SHA is the reviewed merge on GitHub and record it with the audited APK. In connector-only environments, verify the GitHub main SHA and tree, materialize the exact merged commit, and build that revision. Use `--ui` for changes affecting screens, navigation, text, layout, theme, assets or accessibility. Inspect the saved screenshots and flows using the [visual review procedure](docs/development/WORKFLOW.md#visual-and-navigation-review). Omit `--ui` only for changes known to have no visible effect.

The owner build runs the strict host checks, applicable browser review, clean Android generation, release compilation, signing and packaged privacy and signature audit. Its result applies to the selected committed source. The default ABI is `arm64-v8a`; record any additional ABI coverage. See the [owner release guide](docs/development/OWNER_ANDROID_RELEASE.md) and [Cloud Android guide](docs/development/CLOUD_ANDROID_BUILD.md) for setup, signing and evidence handling.

Local diagnostic commands are available for investigation. Run `scripts/build-cloud-apk.sh --strict` or add `--ui` when diagnosing an issue that warrants a disposable build. These commands are optional and produce a disposable signer unsuitable for daily use. Set up the pinned toolchain with `scripts/setup-cloud-android.sh` if needed and review Android SDK license prompts interactively.

The scripts use Node 24.24.0, npm 11.21.3, JDK 21.0.13.1, Android platform 37.0, build-tools 37.0.0, NDK 27.1.12297006 and CMake 3.22.1. Keep generated files, private records, keys and passwords out of Git. Preserve the owner signing identity and use increasing version codes for updates.

Browser and host route results leave installed Android checks pending. Verify system Back, native tabs, keyboard behavior, system font scaling, TalkBack, safe areas, SQLite and app-switcher privacy on Android as applicable. Record the device, OS and build separately. Record the exact command, blocker and unverified scope for failed or unavailable checks. An explicit owner deferral must preserve the release hold. Share only sanitized verification results in public pull requests.

## Delegation and review

The lead agent must delegate implementation, test execution and administrative work, including Git commits, pushes and merges, to GPT-6 Luna with maximum reasoning effort. The lead retains responsibility for key decisions and reviews the completed work. On each iteration, delegate these work types again and review the results before proceeding. If the requested model or effort is unavailable, report the limitation accurately.
