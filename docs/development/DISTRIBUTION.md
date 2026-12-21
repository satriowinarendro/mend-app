# Testing and distribution costs

Planning snapshot, 21 December 2026. Prices in USD, assuming existing development hardware. Recheck eligibility, fees and regional rules before distribution. No account, purchase, upload, signing identity or release channel has been authorized here.

**Recommendation for Mend**. Budget $0 in Expo service fees through production. Start with local Android builds. If the target is Google Play, allow $25 once for a new eligible publisher account and plan its testing window before promising a date.

For automated checks the [proposed workflow](WORKFLOW.md) uses standard GitHub-hosted Linux runners on the public repository. It avoids paid build services and artifact uploads. Recheck [GitHub billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions) if visibility, storage or runner size changes. Device signing and publication remain separate.

## Android paths

| When | Route | Direct fee | Constraint |
|---|---|---|---|
| M0 through M6 | Local Android development build and a separate signed, bundled test APK on project devices | $0 | SQLCipher requires a native build. Check offline start, encryption, recovery and release permissions independently of the dev client. |
| Small private pilot after M6 | Android limited distribution outside Play, if eligible | $0 | Google describes noncommercial hobbyist and learning uses. Register the package and obtain explicit authorization for each of up to 50 devices. Confirm eligibility for the actual pilot. |
| Play testing and public rollout | Signed Android App Bundle through Play Console | $25 once for a new developer account | Publisher must meet Google's verification and age requirements (18+). For personal accounts created after 13 November 2023, run a closed test with at least 12 testers opted in continuously for at least 14 days, then apply for production access. Approval is separate. |

The voluntary four-week product pilot and Google’s closed test have different purposes. If Play is the goal, consider running eligible pilot participants on the closed track from the start. An independently shared APK or an internal track does not satisfy the closed test. Never require testers to share personal entries.

Android verification protections have started in Indonesia and Thailand. Confirm the device and distribution route against current rules. Before inviting testers, decide who holds signing credentials, the permanent application ID and the update path. Test an upgrade retaining synthetic history. Prove recovery from the supported backup format before a change that might require uninstalling. Keep keys and credentials outside Git.

## Why the Expo bill can stay at zero

The SDK and CLI are free. Local production builds avoid hosted build quotas. Bundle JS, fonts and the practice catalog with the app. Distribute updates through the chosen channel, with no runtime update service or backend. Expo Go lacks SQLCipher support.

Expo’s optional free cloud tier currently includes 15 Android and 15 iOS builds per month in a lower-priority queue and store submission. The 1,000 monthly active user allowance concerns EAS Update. It does not cap installations of a locally built app delivered through a store. Cloud services would require a separate privacy and credentials review.

**Future iOS scope**. With a Mac and Xcode, free personal testing has seven-day provisioning limits. Standard TestFlight and App Store distribution require Apple Developer Program membership, normally $99 annually. Exclude iOS from the Android pilot budget.

## Primary sources

- Expo [free SDK and CLI](https://docs.expo.dev/faq/), [local release builds](https://docs.expo.dev/guides/local-app-production/), [SQLCipher](https://docs.expo.dev/versions/v58.0.0/sdk/sqlite/#sqlcipher) and [service quotas](https://expo.dev/pricing).
- Android [verification rollout](https://developer.android.com/developer-verification) and [limited distribution](https://developer.android.com/developer-verification/guides/limited-distribution).
- Google Play [registration](https://support.google.com/googleplay/android-developer/answer/6112435?hl=en) and [production access](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en).
- Apple [personal testing limits](https://developer.apple.com/help/account/basics/about-your-developer-account) and [program benefits and cost](https://developer.apple.com/programs/).
