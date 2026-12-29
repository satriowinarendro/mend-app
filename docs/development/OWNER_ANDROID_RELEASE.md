# Owner-signed Android APKs

Use this path for a private daily-use APK and its updates. It runs the existing strict checks, creates a clean Expo Android project, builds an unsigned release, aligns it, signs it with the owner-held key, and audits the result. It uses the canonical `dev.mend.foundation` ID. The diagnostic build remains separately signed with a disposable key and cannot update an owner-signed installation.

## Before the first release

1. Confirm the permanent application ID, supported device and distribution channel. Check whether that ID is already installed. An existing installation can only accept a normal update signed by its compatible signing identity. Do not uninstall or clear data to work around a mismatch.
2. Keep the owner signing keystore outside Git, the build work directory, and all output or preview directories. Use a strong password and a private file owned by the build user with no group or other permissions. Store an encrypted recovery copy separately under owner control and verify it can be opened. Losing the key can prevent future updates.
3. Record the public SHA-256 certificate fingerprint separately from the key. Verify it against the intended owner identity on subsequent releases. Never send the key or password through chat or commit it.
4. Set `expo.android.versionCode` in `app.json` higher than every prior compatible release. Set `expo.version` to the intended display version. Commit, push and merge the reviewed source before building. Confirm the exact GitHub `main` SHA and pass it to the script. The script archives that commit and excludes uncommitted edits.

The Android [signing guide](https://developer.android.com/studio/publish/app-signing) and [versioning guide](https://developer.android.com/studio/publish/versioning) describe the platform requirements. The [local Expo build guide](https://docs.expo.dev/guides/local-app-production/) covers native generation and release builds. A Play upload key and an app signing key have different roles if Play App Signing is adopted later. Decide that channel before changing identities.

## Build

Set up the pinned tools with `scripts/setup-cloud-android.sh` if needed. Review any SDK license prompts. See [Cloud Android builds](CLOUD_ANDROID_BUILD.md) for the toolchain, browser prerequisites, ABI settings and local checks.

Set the following values in a trusted local shell. Replace the example paths and fingerprint with the owner's actual values. The output directory must be private and separate from the repository, build work and diagnostic artifact directory. The key and optional password files must be absolute paths to owner-only regular files outside those locations.

```bash
install -d -m 700 "$HOME/mend-private-apks"
export MEND_OWNER_ARTIFACT_DIR="$HOME/mend-private-apks"
export MEND_OWNER_KEYSTORE="/absolute/private/path/to/owner.p12"
export MEND_OWNER_KEY_ALIAS="mend-owner"
export MEND_OWNER_CERT_SHA256="<recorded-public-certificate-sha256>"
export MEND_PREVIOUS_VERSION_CODE=1
git fetch origin main &&
  MEND_MAIN_COMMIT="$(git rev-parse FETCH_HEAD)" &&
  test "$MEND_MAIN_COMMIT" = "$(git ls-remote origin refs/heads/main | cut -f1)" &&
  scripts/build-owner-apk.sh --ui "$MEND_MAIN_COMMIT"
```

`MEND_PREVIOUS_VERSION_CODE` is the highest version code of an earlier compatible release. Use `0` for a first release with no previous compatible version. The example uses `1` as a conservative initial floor. The selected source must have a higher code. Confirm the fetched SHA matches the reviewed merge on GitHub. In a connector-only environment, verify the remote main SHA and tree and materialize that exact commit before building. Always pass the verified main SHA to the owner build. `--ui` runs browser verification and saves separate evidence for visible changes. Omit it only for changes with no visible effect. The strict host, native, signing and privacy checks run during this build, so no separate pre-push suite is required.

The script prompts for the keystore password when needed. For a noninteractive trusted local build, set `MEND_OWNER_STORE_PASSWORD_FILE` to an absolute owner-only file containing one password line. If the private key has a different password, also set `MEND_OWNER_KEY_PASSWORD_FILE` to a separate owner-only file. These files contain plaintext passwords and must stay private and outside backups or outputs unless encrypted. Never pass password values in environment variables, command arguments or logs. Remove the files securely according to the owner's local storage policy when no longer needed. With separate passwords and no password files, the signing tool prompts in the terminal.

The script refuses missing or mismatched fingerprints, known debug or disposable certificates, mixed build variants, unsafe credential permissions and a non-increasing version code. It checks the packaged ID, version, privacy settings, embedded JavaScript, ABI and signer before publishing the APK to the private output directory. It does not upload or install the APK. No key is generated by this command.

## Verify and retain

Record the printed source commit, APK SHA-256, public certificate fingerprint, version and ABI. Keep the exact audited APK privately. Rebuilding creates another candidate. Use a disposable installation and fictional records to test clean install and an in-place upgrade with the same signer and a higher version code. Verify encrypted restart, migration, recovery and backup behavior on the intended device before relying on it for personal data. Follow the [release checklist](DEFINITION_OF_DONE.md) for remaining device checks.

If a signature mismatch or failed migration occurs, preserve the installed app and its data. Use the supported backup and recovery flow where appropriate and handle exported JSON as sensitive. Repair forward with a compatible, higher-version build. Never replace the owner's signing key as a troubleshooting shortcut.
