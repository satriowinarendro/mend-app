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

## Local verification before every push

The GitHub Actions workflow definition was removed to avoid hosted billing. Run verification locally from the repository root. The build script archives the selected committed revision, so commit the changes to be checked first. It never builds uncommitted edits.

Set up the pinned toolchain once per workspace. Review Android SDK license prompts interactively.

```bash
scripts/setup-cloud-android.sh
```

The script discovers retained sibling toolchain, cache, Gradle and artifact directories in this workspace. Existing installations and explicit environment overrides are supported. See the [Cloud Android guide](docs/development/CLOUD_ANDROID_BUILD.md) for paths, pins and resource settings.

| Purpose | Command |
|---|---|
| Diagnostic APK, with Expo compatibility warnings recorded | `scripts/build-cloud-apk.sh` |
| Strict pre-push host and Android build checks | `scripts/build-cloud-apk.sh --strict` |
| Strict checks including browser verification for UI changes | `scripts/build-cloud-apk.sh --strict --ui` |
| Separate verification application ID | `MEND_BUILD_VARIANT=verification scripts/build-cloud-apk.sh` |

An optional commit follows the flags. Strict mode stops on a failed live Expo compatibility check. Both modes use the lockfile, run TypeScript, lint, formatting, Jest and reminder checks, generate Android cleanly, build with a disposable signer, and audit the APK. The strict command requires `MEND_BUILD_VARIANT` to be unset and verifies the canonical app ID. The default ABI is `arm64-v8a` for this workspace. Use `MEND_ANDROID_ARCHITECTURES` for additional ABI coverage when required and record the set actually checked.

For changes affecting screens, navigation or actions, text, layout, theme, assets or accessibility, add `--ui` to the strict command. Inspect the saved screenshots and flows using the [visual review procedure](docs/development/WORKFLOW.md#visual-and-navigation-review). Identify the approved design source and compare the rendered result and interactions against it. Request user approval before implementing a necessary deviation. Pure backend changes need no browser run unless they affect a visible flow. Record the revision, viewport, text sizes, checks, results and evidence location. The browser check requires an existing Playwright Chromium or an executable selected with `MEND_CHROMIUM_EXECUTABLE`.

The script uses Node 24.24.0, npm 11.21.3, JDK 21.0.13.1, Android platform 37.0, build-tools 37.0.0, NDK 27.1.12297006 and CMake 3.22.1. It checks the pinned installation before building. Native compilation can take substantial time and disk space. The temporary signer is for disposable verification only. Never use it for pilot or production builds. Keep generated files, private records and keys out of Git.

Browser and host route results leave installed Android checks pending. Verify system Back, native tabs, keyboard behavior, system font scaling, TalkBack, safe areas, SQLite and app-switcher privacy on Android as applicable. Record the device, OS and build separately. Record the exact command, blocker and unverified scope for any failed or unavailable check. Fix and rerun before a normal push. An explicit owner deferral must preserve the release hold. Share only sanitized verification results in public pull requests.

## Delegation and review

The lead agent must delegate implementation, test execution and administrative work, including Git commits, pushes and merges, to GPT-6 Luna with maximum reasoning effort. The lead retains responsibility for key decisions and reviews the completed work. On each iteration, delegate these work types again and review the results before proceeding. If the requested model or effort is unavailable, report the limitation accurately.
