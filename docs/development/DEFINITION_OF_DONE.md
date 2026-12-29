# Release checklist

**Current decision · Hold.** Mend has a browser prototype and planning records. No Android candidate has been built or tested. This checklist governs a personal Android pilot. A personal pilot decision does not authorize external distribution, store publication or access to private records.

## Decision rule

```mermaid
flowchart TD
 A["Reviewed main commit"] --> B{"Build and signer verified?"}
 B -->|No| H["Hold and repair"]
 B -->|Yes| C{"Upgrade and recovery proven?"}
 C -->|No| H
 C -->|Yes| D{"Safety and privacy pass?"}
 D -->|No| H
 D -->|Yes| E{"All pilot journeys pass?"}
 E -->|No| H
 E -->|Yes| F["Record device scope and limitations"]
 F --> G["Eligible for personal pilot"]
```

Treat any missing required result as a hold. Additional device coverage may remain open only outside the proposed pilot population. For example, a missing second manufacturer can limit the decision to one tested phone. A missing pause test on that phone blocks it. Never treat a missing test as a pass.

## 1. Identify one candidate

- [ ] Confirm the exact reviewed, merged main commit and run the [build-time verification](WORKFLOW.md#local-verification-contract) as part of the owner APK build. Confirm applicable commissioning results still apply. Re-run affected checks after changes to the build, toolchain or workflow.
- [ ] Confirm application ID, signing owner, supported Android range, pilot device, distribution channel and last known good version. Keep the signing key and recovery copy outside Git. Use an increasing Android `versionCode` and a human-readable `versionName`. Track database, JSON and question versions independently.
- [ ] Build the pilot APK locally. Verify signer, digest, package ID, debuggability, manifest, components, local assets and backup exclusions using [artifact inspection](WORKFLOW.md#android-variants-and-privacy). Reject unexpected permissions, runtime internet access, remote updates, private fixtures and debug signing. Retain the exact tested file privately. A rebuild creates a new candidate.
- [ ] Use disposable installations for both clean install and in-place upgrade, with Metro stopped. For the first build, use a lower-version synthetic predecessor signed by the same owner in an isolated test setup. Record this as a rehearsal. Later use the actual previous release populated only with fictional records. Verify upgrade without uninstalling or wiping data. Complete C06.

## 2. Verify data, privacy and safety

- [ ] Review [D01–D17](DATABASE_TESTS.md) and [S01–S08](../architecture/STATE_MANAGEMENT.md#acceptance-checks). Cold-start offline. Confirm encrypted restart, migration rollback, key unavailability, failed writes, concurrent editing, original dates and historical answers. A failed save never displays Saved.
- [ ] Exercise the [JSON transfer contract](../architecture/STORAGE_RECOVERY.md#portable-backup). Confirm the readability warning, cancellation, invalid input, previewed replacement, imported reminder review, cache cleanup and interrupted deletion. Round-trip on an independent clean installation. Record whether that target was physical or simulated.
- [ ] Complete [N01–N14](NOTIFICATION_TESTS.md) at their assigned layers, including real device controls. Show an eligible explicitly timed plan alert and verify denial, revocation, pause, expiry and cancellation in the installed app. Test DND according to device settings. A force-stop can interrupt delivery. Verify repair on return and disclose timing limitations. No contact cue during a space request, stale action or unintended repeat.
- [ ] Inspect the lock screen, notification history, recent apps, logs, temporary files and backup behavior. No private records in any unintended location. Confirm Help and immediate exit work without logging an incident. Verify the app remains useful with notification access denied.
- [ ] Use an isolated diagnostic build from the same revision for forced corruption, missing cipher support and interrupted writes. Document any differences. Repeat normal recovery, upgrade, restart and privacy checks on the unchanged signed candidate. Never include fault controls in the pilot APK.

## 3. Verify the user experience

- [ ] Run all [six journeys](TESTING_STRATEGY.md#six-candidate-journeys) on the signed candidate. All F01–F12 cases and variants pass. Account for the detailed [acceptance scenarios](../product/ACCEPTANCE_CRITERIA.md) as well. No hidden deadline changes, duplicated outcomes or inferred progress from blank days, capacity or writing.
- [ ] Complete the [design review](VALIDATION.md#open-validation-questions) with the approved single light theme. Check TalkBack, large text, color contrast, long labels, keyboard, Back, 500-note search and a crowded day. Verify that an unprompted user can find a next action and explain what a snooze changed.
- [ ] Review the shipped practice cues, exact question versions, optional templates and fallback copy against the [safety rules](../privacy/SAFETY_GUIDELINES.md). Never imply that Mend contacted a partner. Track remaining wording and timing hypotheses separately from release defects. Confirm the current diagrams and written rules agree with behavior.

## 4. Record and respond

Keep a sanitized decision record for each candidate. Do not attach real backups, device identifiers, production credentials, private screenshots or journal content.

| Record | Required details |
|---|---|
| Candidate | Commit, APK digest, version, signing certificate fingerprint, schema and backup versions, date and reviewer |
| Evidence | Device family and OS, synthetic fixture, case IDs, expected and observed result, build type and evidence location |
| Decision | Hold or eligible for named pilot scope, unresolved defects, excluded devices, retest trigger and responsible owner |

**Stop immediately** for unintended disclosure, lost or silently overwritten records, unsafe contact, incorrect deadlines, an unusable core path, a signing mismatch or failed recovery. Pause distribution and affected pilot use. Record the build and a synthetic reproduction. Never ask for a real journal or export to debug the incident. For an offline installation, the owner must install a replacement manually.

**Repair forward.** Preserve the existing store. Do not recommend uninstalling, clearing data or forcing a version downgrade. If reverting a code change, package the fix with a higher version code and verify it can open the newest affected schema. If it cannot, produce a compatible repair first. Repeat the failing test, relevant adjacent cases, upgrade and all six journeys on the replacement artifact.

**After approval.** The [four-week personal pilot](../product/PRD.md#evaluation) is voluntary. Ask about cue recall, pressure and visibility of due items without collecting entries or adding telemetry. Before wider testing, reconsider encrypted export, expand device evidence and review the selected [distribution channel](DISTRIBUTION.md). A Play bundle requires separate testing of the installed store-delivered build.

Platform references · [Android versioning](https://developer.android.com/studio/publish/versioning) · [Signing and update identity](https://developer.android.com/studio/publish/app-signing).
