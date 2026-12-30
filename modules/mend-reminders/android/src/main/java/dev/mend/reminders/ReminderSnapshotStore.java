package dev.mend.reminders;

import android.content.Context;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.AtomicFile;
import java.io.ByteArrayOutputStream;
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

  ReminderSnapshotFormat.Snapshot read() throws GeneralSecurityException, IOException {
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
    return ReminderSnapshotFormat.decode(plaintext);
  }

  ReminderSnapshotFormat.Snapshot readIfPresent() throws GeneralSecurityException, IOException {
    File base = file.getBaseFile();
    if (!base.exists() && !new File(base.getPath() + ".bak").exists()) return null;
    return read();
  }

  void write(ReminderSnapshotFormat.Snapshot snapshot) throws GeneralSecurityException, IOException {
    write(snapshot, true);
  }

  void writeExisting(ReminderSnapshotFormat.Snapshot snapshot) throws GeneralSecurityException, IOException {
    write(snapshot, false);
  }

  private void write(ReminderSnapshotFormat.Snapshot snapshot, boolean createKey) throws GeneralSecurityException, IOException {
    byte[] plaintext = ReminderSnapshotFormat.encode(snapshot);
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
    if (!Arrays.equals(plaintext, ReminderSnapshotFormat.encode(read()))) throw new IOException("Snapshot readback failed");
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
