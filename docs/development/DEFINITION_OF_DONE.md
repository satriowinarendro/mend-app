# Release checklist

- [ ] The exact commit passed [verification](WORKFLOW.md#ci-contract). C06 confirms the intended signer and a successful upgrade. Record the artifact digest and inspect the packaged manifest before distribution.
- [ ] Design review approved. All F01 to F12 scenarios and variants pass.
- [ ] Saved data survives a restart. Migrations, restore failures and deletion are tested on device.
- [ ] S01–S08 pass. The personal build warns before JSON export, imports only validated snapshots, clears temporary copies and requires reminder review. Reassess encrypted backups before wider testing.
- [ ] [N01–N14](NOTIFICATION_TESTS.md) have device evidence or documented coverage gaps. No private lock-screen text, unsafe delivery, duplicate action or dependency on exact alarm access. Repeat the signed permission audit after notification integration.
- [ ] Space overrides contact prompts. No blanket pressure to engage. Blank days remain unknown.
- [ ] No personal data on lock screen, recents, logs or diagnostic services. No release internet permission or automatic backup.
- [ ] Timed tasks, light theme contrast, font scaling, TalkBack, offline use and permission denial reviewed.
- [ ] Editorial content reviewed for safety and duplication. Version choices and device test gaps documented.
- [ ] Diagram flows, acceptance tests and actual product behavior agree.
