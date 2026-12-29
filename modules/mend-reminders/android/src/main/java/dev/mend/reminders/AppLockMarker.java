package dev.mend.reminders;
import android.content.Context;
import android.content.SharedPreferences;
import android.util.AtomicFile;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
final class AppLockMarker {
  private final File base;
  private final AtomicFile file;
  private final SharedPreferences legacy;
  private static final String KEY = "mend.app-lock.enabled";
  AppLockMarker(Context context) {
    base = new File(context.getNoBackupFilesDir(), "mend-app-lock-required.v1");
    file = new AtomicFile(base); legacy = context.getSharedPreferences("SecureStore", Context.MODE_PRIVATE);
  }
  private boolean hasFile() { return base.exists() || new File(base + ".bak").exists() || new File(base + ".new").exists(); }
  boolean required() { return hasFile() || legacy.contains("key_v1-" + KEY) || legacy.contains(KEY); }
  void set() throws IOException {
    FileOutputStream output = null;
    try {
      output = file.startWrite(); output.write(1); output.getFD().sync(); file.finishWrite(output); output = null;
    } finally { if (output != null) file.failWrite(output); }
    try (FileInputStream input = file.openRead()) {
      if (input.read() != 1 || input.read() != -1) throw new IOException("Lock marker write failed");
    }
  }
  void clear() throws IOException {
    if (!legacy.edit().remove("key_v1-" + KEY).remove(KEY).commit()) throw new IOException("Lock preference removal failed");
    file.delete(); if (required()) throw new IOException("Lock marker removal failed");
  }
}
