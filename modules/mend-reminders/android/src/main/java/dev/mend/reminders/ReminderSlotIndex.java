package dev.mend.reminders;

import android.content.Context;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.AtomicFile;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.security.GeneralSecurityException;
import java.security.KeyStore;
import java.util.Arrays;
import java.util.Set;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/** Authenticated no-backup index. All callers hold ReminderDelivery.LOCK. */
final class ReminderSlotIndex {
  private static final String ALIAS = "mend.reminders.index.v1";
  private static final byte[] AAD = new byte[] { 'M', 'R', 'I', 1 };
  private static final int IV_BYTES = 12;
  private static final int MAX_BYTES = 20_100;
  private final File base;
  private final AtomicFile file;
  ReminderSlotIndex(Context context) {
    base = new File(context.getNoBackupFilesDir(), "mend-reminder-index.v1");
    file = new AtomicFile(base);
  }
  private static KeyStore keyStore() throws GeneralSecurityException, IOException {
    KeyStore store = KeyStore.getInstance("AndroidKeyStore");
    store.load(null);
    return store;
  }
  private static SecretKey key(boolean create) throws GeneralSecurityException, IOException {
    KeyStore store = keyStore();
    SecretKey key = (SecretKey) store.getKey(ALIAS, null);
    if (key != null || !create) return key;
    KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
    generator.init(new KeyGenParameterSpec.Builder(ALIAS,
        KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
        .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
        .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
        .setKeySize(256).build());
    return generator.generateKey();
  }
  Set<String> readIfPresent() throws GeneralSecurityException, IOException {
    if (!base.exists() && !new File(base + ".bak").exists()) {
      File pending = new File(base + ".new");
      if (pending.exists() && !pending.delete()) throw new IOException("Reminder index unavailable");
      return null;
    }
    SecretKey key = key(false);
    if (key == null) throw new IOException("Reminder index key unavailable");
    byte[] encrypted;
    try (InputStream input = file.openRead()) {
      ByteArrayOutputStream bytes = new ByteArrayOutputStream();
      byte[] buffer = new byte[512];
      int count;
      while ((count = input.read(buffer)) != -1) {
        if (bytes.size() + count > MAX_BYTES) throw new IOException("Invalid reminder index");
        bytes.write(buffer, 0, count);
      }
      encrypted = bytes.toByteArray();
    }
    if (encrypted.length < IV_BYTES + 16) throw new IOException("Invalid reminder index");
    Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
    cipher.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(128, encrypted, 0, IV_BYTES));
    cipher.updateAAD(AAD);
    return ReminderIndex.decode(cipher.doFinal(encrypted, IV_BYTES, encrypted.length - IV_BYTES));
  }
  void write(Set<String> slots) throws GeneralSecurityException, IOException {
    byte[] plaintext = ReminderIndex.encode(slots);
    Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
    cipher.init(Cipher.ENCRYPT_MODE, key(true));
    cipher.updateAAD(AAD);
    byte[] iv = cipher.getIV();
    if (iv == null || iv.length != IV_BYTES) throw new IOException("Invalid reminder index IV");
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
    Set<String> committed = readIfPresent();
    if (committed == null || !Arrays.equals(plaintext, ReminderIndex.encode(committed)))
      throw new IOException("Reminder index readback failed");
  }
  void invalidate() throws GeneralSecurityException, IOException {
    if (!base.exists() && !new File(base + ".bak").exists()) write(java.util.Collections.emptySet());
    KeyStore store = keyStore();
    if (store.containsAlias(ALIAS)) store.deleteEntry(ALIAS);
    if (store.containsAlias(ALIAS)) throw new IOException("Reminder index key not removed");
  }
  void clear() throws GeneralSecurityException, IOException {
    KeyStore store = keyStore();
    if (store.containsAlias(ALIAS)) store.deleteEntry(ALIAS);
    if (store.containsAlias(ALIAS)) throw new IOException("Reminder index key not removed");
    file.delete();
    if (base.exists() || new File(base + ".bak").exists() || new File(base + ".new").exists())
      throw new IOException("Reminder index not removed");
  }
}
