package dev.mend.reminders;

import java.io.ByteArrayOutputStream;
import java.io.DataOutputStream;
import java.io.IOException;
import java.util.Arrays;
import java.util.List;

/** Host tests for the authenticated snapshot's plaintext format and title selection. */
public final class ReminderCategoryTest {
  private static int checks;

  private static void check(boolean condition, String name) {
    if (!condition) throw new AssertionError(name);
    checks++;
  }

  // Independently construct bytes written by older app versions.
  private static byte[] legacy(int version, String group) throws IOException {
    ByteArrayOutputStream bytes = new ByteArrayOutputStream();
    try (DataOutputStream out = new DataOutputStream(bytes)) {
      out.writeInt(version);
      out.writeUTF("token");
      out.writeUTF("ARMED");
      out.writeLong(100);
      out.writeLong(200);
      out.writeUTF("UTC");
      out.writeLong(10);
      out.writeLong(20);
      out.writeInt(1);
      out.writeLong(50);
      if (version >= 3) {
        out.writeBoolean(group != null);
        if (group != null) {
          out.writeUTF(group);
          out.writeBoolean(true);
        }
      }
      if (version >= 4) {
        out.writeInt(7);
        out.writeLong(5);
        out.writeLong(15);
      }
    }
    return bytes.toByteArray();
  }

  private static void sameIdentity(ReminderSnapshotFormat.Snapshot before,
      ReminderSnapshotFormat.Snapshot after) {
    check(before.token.equals(after.token) && before.state.equals(after.state) &&
        before.triggerMillis == after.triggerMillis && before.expiresMillis == after.expiresMillis &&
        before.zoneId.equals(after.zoneId) && before.wallMillis == after.wallMillis &&
        before.elapsedMillis == after.elapsedMillis && Arrays.equals(before.consumedTriggers, after.consumedTriggers) &&
        java.util.Objects.equals(before.group, after.group) && before.opened == after.opened &&
        before.bootCount == after.bootCount && before.originalWallMillis == after.originalWallMillis &&
        before.originalElapsedMillis == after.originalElapsedMillis, "identity and history preserved");
  }

  public static void main(String[] args) throws Exception {
    usingCategories();
    String group = ReminderGroup.create();
    for (int version = 2; version <= 4; version++) {
      ReminderSnapshotFormat.Snapshot old = ReminderSnapshotFormat.decode(legacy(version, group));
      check(old.category == ReminderCategory.GENERIC, "legacy generic");
      check(old.bootCount == (version == 4 ? 7 : -1), "legacy boot");
      check(version == 2 ? old.group == null : group.equals(old.group) && old.opened, "legacy group");
      ReminderSnapshotFormat.Snapshot updated = old.withCategory(ReminderCategory.DAILY);
      sameIdentity(old, updated);
      ReminderSnapshotFormat.Snapshot roundTrip = ReminderSnapshotFormat.decode(ReminderSnapshotFormat.encode(updated));
      sameIdentity(updated, roundTrip);
      check(roundTrip.category == ReminderCategory.DAILY, "upgraded category");
    }
    ReminderSnapshotFormat.Snapshot armed = new ReminderSnapshotFormat.Snapshot(
        "token", "ARMED", 100, 200, "UTC", 10, 20, new long[] {50}, 7, ReminderCategory.TRANSITION);
    check(armed.withState("CANCELLED").category == ReminderCategory.TRANSITION, "state retains category");
    check(armed.consume("SUPPRESSED").category == ReminderCategory.TRANSITION, "suppression retains category");
    ReminderSnapshotFormat.Snapshot claimed = armed.claimGroup(group);
    check(claimed.category == ReminderCategory.TRANSITION && claimed.consumed(100), "claim retains category and history");
    check(claimed.withState("POSTED").markOpened().category == ReminderCategory.TRANSITION, "open retains category");
    check(claimed.rebase(30, 40, 8).category == ReminderCategory.TRANSITION, "rebase retains category");
    byte[] encoded = ReminderSnapshotFormat.encode(armed);
    encoded[encoded.length - 1] = (byte) 255;
    check(ReminderSnapshotFormat.decode(encoded).category == ReminderCategory.GENERIC, "unknown category generic");
    try {
      ReminderSnapshotFormat.decode(Arrays.copyOf(encoded, encoded.length - 1));
      throw new AssertionError("truncated snapshot");
    } catch (IOException expected) { checks++; }
    try {
      ReminderSnapshotFormat.decode(Arrays.copyOf(encoded, encoded.length + 1));
      throw new AssertionError("trailing data");
    } catch (IOException expected) { checks++; }
    encoded[3] = 99;
    try {
      ReminderSnapshotFormat.decode(encoded);
      throw new AssertionError("unknown version");
    } catch (IOException expected) { checks++; }
    System.out.println("Reminder categories and snapshots: " + checks + " checks passed.");
  }

  private static void usingCategories() {
    check(ReminderCategory.fromKind("daily") == ReminderCategory.DAILY, "daily kind");
    check(ReminderCategory.fromKind("transition") == ReminderCategory.TRANSITION, "transition kind");
    check(ReminderCategory.fromKind("plan") == ReminderCategory.PLAN, "plan kind");
    check(ReminderCategory.fromKind("private label") == ReminderCategory.GENERIC, "unknown kind");
    check(ReminderCategory.forClaimed(List.of()) == ReminderCategory.GENERIC, "empty group");
    check(ReminderCategory.forClaimed(List.of(ReminderCategory.DAILY, ReminderCategory.DAILY)) == ReminderCategory.DAILY,
        "daily group");
    check(ReminderCategory.forClaimed(List.of(ReminderCategory.TRANSITION, ReminderCategory.TRANSITION)) ==
        ReminderCategory.TRANSITION, "transition group");
    check(ReminderCategory.forClaimed(List.of(ReminderCategory.PLAN)) == ReminderCategory.PLAN, "plan group");
    check(ReminderCategory.forClaimed(List.of(ReminderCategory.DAILY, ReminderCategory.TRANSITION)) ==
        ReminderCategory.GENERIC, "mixed group");
    check(ReminderCategory.forClaimed(List.of(ReminderCategory.TRANSITION, ReminderCategory.PLAN)) ==
        ReminderCategory.GENERIC, "mixed plan group");
    check(ReminderCategory.forClaimed(List.of(ReminderCategory.DAILY, ReminderCategory.GENERIC)) ==
        ReminderCategory.GENERIC, "unknown member");
    // groupCandidates supplies only latest, allowed, unclaimed members. Older
    // or paused plan slots must not change the title of a selected daily group.
    long latest = ReminderGroup.latest(100, 110);
    check(ReminderGroup.skip(100, latest, false) && !ReminderGroup.skip(110, latest, false), "older group filtered");
    check(ReminderCategory.forClaimed(List.of(ReminderCategory.DAILY)) == ReminderCategory.DAILY,
        "selected group excludes filtered members");
    check(ReminderGroup.skip(110, latest, true), "already claimed group suppressed");
  }
}
