package dev.mend.reminders;

import android.content.Context;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.AtomicFile;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.DataInputStream;
import java.io.DataOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.security.GeneralSecurityException;
import java.security.KeyStore;
import java.util.Arrays;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/** App-private per-slot delivery state. Never contains plan or journal data. */
final class ReminderSnapshotStore {
  private static final String ALIAS_PREFIX = "mend.reminders.slot.v2.";
  private static final String FILE_PREFIX = "mend-reminder-slot-";
  private static final String FILE_SUFFIX = ".v2";
  private static final byte[] AAD = new byte[] { 'M', 'R', 'S', 1 };
  private static final int MAX_BYTES = 4096;
  private static final int IV_BYTES = 12;
  private final AtomicFile file;
  private final String alias;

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

    Snapshot(String token, String state, long triggerMillis, long expiresMillis,
        String zoneId, long wallMillis, long elapsedMillis, long[] consumedTriggers) {
      this(token, state, triggerMillis, expiresMillis, zoneId, wallMillis, elapsedMillis,
          consumedTriggers, null, false, -1, wallMillis, elapsedMillis);
    }

    Snapshot(String token, String state, long triggerMillis, long expiresMillis,
        String zoneId, long wallMillis, long elapsedMillis, long[] consumedTriggers, int bootCount) {
      this(token, state, triggerMillis, expiresMillis, zoneId, wallMillis, elapsedMillis,
          consumedTriggers, null, false, bootCount, wallMillis, elapsedMillis);
    }

    Snapshot(String token, String state, long triggerMillis, long expiresMillis,
        String zoneId, long wallMillis, long elapsedMillis, long[] consumedTriggers,
        String group, boolean opened, int bootCount, long originalWallMillis, long originalElapsedMillis) {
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
    }

    Snapshot withState(String newState) {
      return new Snapshot(token, newState, triggerMillis, expiresMillis, zoneId, wallMillis, elapsedMillis,
          consumedTriggers, group, opened, bootCount, originalWallMillis, originalElapsedMillis);
    }

    boolean consumed(long trigger) {
      return ReminderHistory.contains(consumedTriggers, trigger);
    }

    Snapshot consume(String newState) {
      long[] next = ReminderHistory.consume(consumedTriggers, triggerMillis);
      return new Snapshot(token, newState, triggerMillis, expiresMillis, zoneId, wallMillis, elapsedMillis,
          next, group, opened, bootCount, originalWallMillis, originalElapsedMillis);
    }

    Snapshot claimGroup(String generation) {
      if (!ReminderGroup.valid(generation)) throw new IllegalArgumentException("Invalid group");
      long[] next = ReminderHistory.consume(consumedTriggers, triggerMillis);
      return new Snapshot(token, "CLAIMED", triggerMillis, expiresMillis, zoneId, wallMillis, elapsedMillis,
          next, generation, false, bootCount, originalWallMillis, originalElapsedMillis);
    }

    Snapshot markOpened() {
      return new Snapshot(token, state, triggerMillis, expiresMillis, zoneId, wallMillis, elapsedMillis,
          consumedTriggers, group, true, bootCount, originalWallMillis, originalElapsedMillis);
    }

    Snapshot rebase(long wall, long elapsed, int boot) {
      return new Snapshot(token, state, triggerMillis, expiresMillis, zoneId, wall, elapsed,
          consumedTriggers, group, opened, boot, originalWallMillis, originalElapsedMillis);
    }
  }

  ReminderSnapshotStore(Context context, String slot) {
    if (!ReminderSlot.validId(slot)) throw new IllegalArgumentException("Invalid reminder slot");
    alias = ALIAS_PREFIX + slot;
    file = new AtomicFile(new File(context.getNoBackupFilesDir(), FILE_PREFIX + slot + FILE_SUFFIX));
  }

  /** Include orphaned keys and backup files so a full cancellation can recover after interruption. */
  static java.util.Set<String> slots(Context context) throws GeneralSecurityException, IOException {
    java.util.Set<String> result = new java.util.HashSet<>();
    KeyStore store = keyStore();
    java.util.Enumeration<String> aliases = store.aliases();
    while (aliases.hasMoreElements()) {
      String value = aliases.nextElement();
      if (value.startsWith(ALIAS_PREFIX)) {
        String id = value.substring(ALIAS_PREFIX.length());
        if (ReminderSlot.validId(id)) result.add(id);
      }
    }
    File directory = context.getNoBackupFilesDir();
    String[] files = directory.list();
    if (files == null) throw new IOException("Reminder directory unavailable");
    for (String name : files) {
      if (!name.startsWith(FILE_PREFIX)) continue;
      String rest = name.substring(FILE_PREFIX.length());
      if (rest.endsWith(".bak") || rest.endsWith(".new")) rest = rest.substring(0, rest.length() - 4);
      if (!rest.endsWith(FILE_SUFFIX)) continue;
      String id = rest.substring(0, rest.length() - FILE_SUFFIX.length());
      if (ReminderSlot.validId(id)) result.add(id);
    }
    return result;
  }

  private static KeyStore keyStore() throws GeneralSecurityException, IOException {
    KeyStore store = KeyStore.getInstance("AndroidKeyStore");
    store.load(null);
    return store;
  }

  private SecretKey key(boolean create) throws GeneralSecurityException, IOException {
    KeyStore store = keyStore();
    SecretKey existing = (SecretKey) store.getKey(alias, null);
    if (existing != null || !create) return existing;
    KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
    generator.init(new KeyGenParameterSpec.Builder(alias,
        KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
        .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
        .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
        .setKeySize(256)
        .build());
    return generator.generateKey();
  }

  private static byte[] encode(Snapshot snapshot) throws IOException {
    ByteArrayOutputStream bytes = new ByteArrayOutputStream();
    try (DataOutputStream out = new DataOutputStream(bytes)) {
      out.writeInt(4);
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
    }
    return bytes.toByteArray();
  }

  Snapshot read() throws GeneralSecurityException, IOException {
    SecretKey key = key(false);
    if (key == null) throw new IOException("Snapshot key unavailable");
    byte[] encrypted;
    try (java.io.InputStream input = file.openRead()) {
      ByteArrayOutputStream bytes = new ByteArrayOutputStream();
      byte[] buffer = new byte[512];
      int size;
      while ((size = input.read(buffer)) != -1) {
        if (bytes.size() + size > MAX_BYTES) throw new IOException("Snapshot too large");
        bytes.write(buffer, 0, size);
      }
      encrypted = bytes.toByteArray();
    }
    if (encrypted.length < IV_BYTES + 16) throw new IOException("Invalid snapshot");
    Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
    cipher.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(128, encrypted, 0, IV_BYTES));
    cipher.updateAAD(AAD);
    byte[] plaintext = cipher.doFinal(encrypted, IV_BYTES, encrypted.length - IV_BYTES);
    try (DataInputStream in = new DataInputStream(new ByteArrayInputStream(plaintext))) {
      int version = in.readInt();
      if (version != 2 && version != 3 && version != 4) throw new IOException("Unknown snapshot version");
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
      Snapshot snapshot = new Snapshot(token, state, trigger, expires, zone, wall, elapsed, consumed,
          group, opened, boot, originalWall, originalElapsed);
      if (in.read() != -1) throw new IOException("Trailing snapshot data");
      return snapshot;
    }
  }

  Snapshot readIfPresent() throws GeneralSecurityException, IOException {
    File base = file.getBaseFile();
    if (!base.exists() && !new File(base.getPath() + ".bak").exists()) return null;
    return read();
  }

  void write(Snapshot snapshot) throws GeneralSecurityException, IOException {
    write(snapshot, true);
  }

  void writeExisting(Snapshot snapshot) throws GeneralSecurityException, IOException {
    write(snapshot, false);
  }

  private void write(Snapshot snapshot, boolean createKey) throws GeneralSecurityException, IOException {
    byte[] plaintext = encode(snapshot);
    Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
    SecretKey secret = key(createKey);
    if (secret == null) throw new IOException("Snapshot key unavailable");
    cipher.init(Cipher.ENCRYPT_MODE, secret);
    cipher.updateAAD(AAD);
    byte[] iv = cipher.getIV();
    if (iv == null || iv.length != IV_BYTES) throw new IOException("Unexpected IV");
    byte[] ciphertext = cipher.doFinal(plaintext);
    FileOutputStream output = null;
    try {
      output = file.startWrite();
      output.write(iv);
      output.write(ciphertext);
      output.getFD().sync();
      file.finishWrite(output);
      output = null;
    } finally {
      if (output != null) file.failWrite(output);
    }
    // AtomicFile.finishWrite can report failures through logging. Verify the committed file.
    if (!Arrays.equals(plaintext, encode(read()))) throw new IOException("Snapshot readback failed");
  }

  void clear() throws GeneralSecurityException, IOException {
    // Delete the key first so a leftover file cannot authorize delivery.
    KeyStore store = keyStore();
    if (store.containsAlias(alias)) store.deleteEntry(alias);
    if (store.containsAlias(alias)) throw new IOException("Snapshot key not removed");
    file.delete();
    if (file.getBaseFile().exists()) throw new IOException("Snapshot file not removed");
  }
}
