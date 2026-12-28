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

/** Disposable, app-private delivery state. Never contains plan or journal data. */
final class ReminderSnapshotStore {
  private static final String ALIAS = "mend.reminders.snapshot.v1";
  private static final byte[] AAD = new byte[] { 'M', 'R', 'S', 1 };
  private static final int MAX_BYTES = 4096;
  private static final int IV_BYTES = 12;
  private final AtomicFile file;

  static final class Snapshot {
    final String token;
    final String state;
    final long triggerMillis;
    final long expiresMillis;
    final String zoneId;
    final long wallMillis;
    final long elapsedMillis;

    Snapshot(String token, String state, long triggerMillis, long expiresMillis,
        String zoneId, long wallMillis, long elapsedMillis) {
      this.token = token;
      this.state = state;
      this.triggerMillis = triggerMillis;
      this.expiresMillis = expiresMillis;
      this.zoneId = zoneId;
      this.wallMillis = wallMillis;
      this.elapsedMillis = elapsedMillis;
    }

    Snapshot withState(String newState) {
      return new Snapshot(token, newState, triggerMillis, expiresMillis, zoneId, wallMillis, elapsedMillis);
    }
  }

  ReminderSnapshotStore(Context context) {
    file = new AtomicFile(new File(context.getNoBackupFilesDir(), "mend-reminder-snapshot.v1"));
  }

  private static KeyStore keyStore() throws GeneralSecurityException, IOException {
    KeyStore store = KeyStore.getInstance("AndroidKeyStore");
    store.load(null);
    return store;
  }

  private static SecretKey key(boolean create) throws GeneralSecurityException, IOException {
    KeyStore store = keyStore();
    SecretKey existing = (SecretKey) store.getKey(ALIAS, null);
    if (existing != null || !create) return existing;
    KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
    generator.init(new KeyGenParameterSpec.Builder(ALIAS,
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
      out.writeInt(1);
      out.writeUTF(snapshot.token);
      out.writeUTF(snapshot.state);
      out.writeLong(snapshot.triggerMillis);
      out.writeLong(snapshot.expiresMillis);
      out.writeUTF(snapshot.zoneId);
      out.writeLong(snapshot.wallMillis);
      out.writeLong(snapshot.elapsedMillis);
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
      if (in.readInt() != 1) throw new IOException("Unknown snapshot version");
      Snapshot snapshot = new Snapshot(in.readUTF(), in.readUTF(), in.readLong(), in.readLong(),
          in.readUTF(), in.readLong(), in.readLong());
      if (in.read() != -1) throw new IOException("Trailing snapshot data");
      return snapshot;
    }
  }

  void write(Snapshot snapshot) throws GeneralSecurityException, IOException {
    byte[] plaintext = encode(snapshot);
    Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
    cipher.init(Cipher.ENCRYPT_MODE, key(true));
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
    if (store.containsAlias(ALIAS)) store.deleteEntry(ALIAS);
    if (store.containsAlias(ALIAS)) throw new IOException("Snapshot key not removed");
    file.delete();
  }
}
