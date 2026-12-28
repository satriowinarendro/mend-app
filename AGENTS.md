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

The GitHub Actions workflow definition was removed to avoid hosted billing. Run the equivalent checks locally before pushing any change. Run from the repository root with Node 24.24.0, npm 11.21.3, JDK 21, and Android SDK platform 37.0, build-tools 37.0.0, NDK 27.1.12297006 and CMake 3.22.1. Put Android command-line tools and the pinned build-tools directory containing aapt2, apkanalyzer and apksigner on PATH. Use a disposable checkout for native generation.

For changes affecting screens, navigation or actions, text, layout, theme, assets or accessibility, run the browser visual check after the host checks and inspect the rendered screenshots and flows. Follow the [visual review procedure](docs/development/WORKFLOW.md#visual-and-navigation-review). Pure backend changes need no browser check unless they affect a visible flow. Record the revision, viewport and text sizes, checks, results and artifact location. Browser and host route results leave installed Android checks pending.

For every UI change, identify the approved design source and compare the rendered result and interactions against it. If a deviation is necessary, request user approval before implementing it. Do not make silent substitutions.

```bash
(
set -e
unset MEND_BUILD_VARIANT
node --version
npm --version
java -version
npm ci
npx expo install --check
npm run typecheck
npm run lint
npm run format:check
npm test
bash scripts/check-reminders.sh
)
```

For applicable UI changes, run `npm run verify:ui` and review its output before continuing. See the workflow for Chromium setup and evidence requirements. Then continue the Android checks in the same disposable checkout.

```bash
(
set -e
unset MEND_BUILD_VARIANT
sdkmanager "platforms;android-37.0" "build-tools;37.0.0" "ndk;27.1.12297006" "cmake;3.22.1"
command -v apkanalyzer
command -v apksigner
command -v aapt2
npx expo prebuild --platform android --clean --no-install
bash scripts/prepare-verification.sh
(cd android && ./gradlew :app:assembleRelease --no-daemon --console=plain)
python3 scripts/audit-apk.py android/app/build/outputs/apk/release/app-release.apk android/app/debug.keystore
)
```

The preparation script uses a disposable signer only in generated Android files. Never use it for a pilot or production build. Keep generated files, private records and keys out of Git. Share only sanitized verification results in public pull requests. For a failed or unavailable check, record the exact command, blocker and unverified scope. Never report a blocked build or APK audit as passed. Fix and rerun before a normal push. If the user explicitly authorizes a push with a blocker, report the exception and preserve the hold on release verification.

The [Codex Cloud Android workflow](docs/development/CLOUD_ANDROID_BUILD.md) provides a separate diagnostic build and owner-only APK retrieval process. It does not replace this pre-push verification contract.

## Delegation and review

The lead agent must delegate implementation, test execution and administrative work, including Git commits, pushes and merges, to GPT-6 Luna with maximum reasoning effort. The lead retains responsibility for key decisions and reviews the completed work. On each iteration, delegate these work types again and review the results before proceeding. If the requested model or effort is unavailable, report the limitation accurately.
