package dev.mend.reminders;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.DataInputStream;
import java.io.DataOutputStream;
import java.io.IOException;

/** Versioned plaintext format, used only inside the authenticated encrypted store. */
final class ReminderSnapshotFormat {
  private ReminderSnapshotFormat() {}

  static final class Snapshot {
    final String token;
    final String state;
    final long triggerMillis;
    final long expiresMillis;
    final String zoneId;
    final long wallMillis;
    final long elapsedMillis;
    final long[] consumedTriggers;
    final String group;
    final boolean opened;
    final int bootCount;
    final long originalWallMillis;
    final long originalElapsedMillis;
    final ReminderCategory category;

    Snapshot(String token, String state, long triggerMillis, long expiresMillis,
        String zoneId, long wallMillis, long elapsedMillis, long[] consumedTriggers, int bootCount,
        ReminderCategory category) {
      this(token, state, triggerMillis, expiresMillis, zoneId, wallMillis, elapsedMillis,
          consumedTriggers, null, false, bootCount, wallMillis, elapsedMillis, category);
    }

    Snapshot(String token, String state, long triggerMillis, long expiresMillis,
        String zoneId, long wallMillis, long elapsedMillis, long[] consumedTriggers,
        String group, boolean opened, int bootCount, long originalWallMillis, long originalElapsedMillis,
        ReminderCategory category) {
      this.token = token;
      this.state = state;
      this.triggerMillis = triggerMillis;
      this.expiresMillis = expiresMillis;
      this.zoneId = zoneId;
      this.wallMillis = wallMillis;
      this.elapsedMillis = elapsedMillis;
      this.consumedTriggers = consumedTriggers.clone();
      this.group = group;
      this.opened = opened;
      this.bootCount = bootCount;
      this.originalWallMillis = originalWallMillis;
      this.originalElapsedMillis = originalElapsedMillis;
      this.category = category == null ? ReminderCategory.GENERIC : category;
    }

    Snapshot withState(String newState) {
      return new Snapshot(token, newState, triggerMillis, expiresMillis, zoneId, wallMillis, elapsedMillis,
          consumedTriggers, group, opened, bootCount, originalWallMillis, originalElapsedMillis, category);
    }

    Snapshot withCategory(ReminderCategory newCategory) {
      return new Snapshot(token, state, triggerMillis, expiresMillis, zoneId, wallMillis, elapsedMillis,
          consumedTriggers, group, opened, bootCount, originalWallMillis, originalElapsedMillis, newCategory);
    }

    boolean consumed(long trigger) {
      return ReminderHistory.contains(consumedTriggers, trigger);
    }

    Snapshot consume(String newState) {
      long[] next = ReminderHistory.consume(consumedTriggers, triggerMillis);
      return new Snapshot(token, newState, triggerMillis, expiresMillis, zoneId, wallMillis, elapsedMillis,
          next, group, opened, bootCount, originalWallMillis, originalElapsedMillis, category);
    }

    Snapshot claimGroup(String generation) {
      if (!ReminderGroup.valid(generation)) throw new IllegalArgumentException("Invalid group");
      long[] next = ReminderHistory.consume(consumedTriggers, triggerMillis);
      return new Snapshot(token, "CLAIMED", triggerMillis, expiresMillis, zoneId, wallMillis, elapsedMillis,
          next, generation, false, bootCount, originalWallMillis, originalElapsedMillis, category);
    }

    Snapshot markOpened() {
      return new Snapshot(token, state, triggerMillis, expiresMillis, zoneId, wallMillis, elapsedMillis,
          consumedTriggers, group, true, bootCount, originalWallMillis, originalElapsedMillis, category);
    }

    Snapshot rebase(long wall, long elapsed, int boot) {
      return new Snapshot(token, state, triggerMillis, expiresMillis, zoneId, wall, elapsed,
          consumedTriggers, group, opened, boot, originalWallMillis, originalElapsedMillis, category);
    }
  }

  static byte[] encode(Snapshot snapshot) throws IOException {
    ByteArrayOutputStream bytes = new ByteArrayOutputStream();
    try (DataOutputStream out = new DataOutputStream(bytes)) {
      out.writeInt(5);
      out.writeUTF(snapshot.token);
      out.writeUTF(snapshot.state);
      out.writeLong(snapshot.triggerMillis);
      out.writeLong(snapshot.expiresMillis);
      out.writeUTF(snapshot.zoneId);
      out.writeLong(snapshot.wallMillis);
      out.writeLong(snapshot.elapsedMillis);
      out.writeInt(snapshot.consumedTriggers.length);
      for (long trigger : snapshot.consumedTriggers) out.writeLong(trigger);
      out.writeBoolean(snapshot.group != null);
      if (snapshot.group != null) {
        if (!ReminderGroup.valid(snapshot.group)) throw new IOException("Invalid reminder group");
        out.writeUTF(snapshot.group);
        out.writeBoolean(snapshot.opened);
      }
      out.writeInt(snapshot.bootCount);
      out.writeLong(snapshot.originalWallMillis);
      out.writeLong(snapshot.originalElapsedMillis);
      out.writeByte(snapshot.category.code);
    }
    return bytes.toByteArray();
  }

  static Snapshot decode(byte[] plaintext) throws IOException {
    try (DataInputStream in = new DataInputStream(new ByteArrayInputStream(plaintext))) {
      int version = in.readInt();
      if (version != 2 && version != 3 && version != 4 && version != 5) throw new IOException("Unknown snapshot version");
      String token = in.readUTF(), state = in.readUTF();
      long trigger = in.readLong(), expires = in.readLong();
      String zone = in.readUTF();
      long wall = in.readLong(), elapsed = in.readLong();
      int count = in.readInt();
      if (count < 0 || count > ReminderHistory.MAX_CONSUMED) throw new IOException("Invalid reminder history");
      long[] consumed = new long[count];
      for (int i = 0; i < count; i++) {
        consumed[i] = in.readLong();
        if (consumed[i] < 0) throw new IOException("Invalid consumed trigger");
      }
      String group = null;
      boolean opened = false;
      if (version >= 3 && in.readBoolean()) {
        group = in.readUTF();
        if (!ReminderGroup.valid(group)) throw new IOException("Invalid reminder group");
        opened = in.readBoolean();
      }
      int boot = version >= 4 ? in.readInt() : -1;
      long originalWall = version >= 4 ? in.readLong() : wall;
      long originalElapsed = version >= 4 ? in.readLong() : elapsed;
      ReminderCategory category = version >= 5 ? ReminderCategory.fromCode(in.readUnsignedByte()) : ReminderCategory.GENERIC;
      Snapshot snapshot = new Snapshot(token, state, trigger, expires, zone, wall, elapsed, consumed,
          group, opened, boot, originalWall, originalElapsed, category);
      if (in.read() != -1) throw new IOException("Trailing snapshot data");
      return snapshot;
    }
  }

}
