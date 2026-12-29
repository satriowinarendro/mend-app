package dev.mend.reminders;
import android.content.Context;
import android.util.AtomicFile;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import org.json.JSONObject;

final class StorageMarker {
  private final File base;
  private final AtomicFile atomic;
  StorageMarker(Context context) {
    base = new File(context.getNoBackupFilesDir(), "mend-storage-lifecycle.v1");
    atomic = new AtomicFile(base);
  }
  private boolean exists() {
    return base.exists() || new File(base + ".bak").exists() || new File(base + ".new").exists();
  }
  String read() throws IOException {
    if (!exists()) return null;
    try (FileInputStream input = atomic.openRead()) {
      ByteArrayOutputStream bytes = new ByteArrayOutputStream();
      byte[] buffer = new byte[256]; int count;
      while ((count = input.read(buffer)) != -1) {
        if (bytes.size() + count > 1024) throw new IOException("Invalid lifecycle marker");
        bytes.write(buffer, 0, count);
      }
      return new String(bytes.toByteArray(), StandardCharsets.UTF_8);
    }
  }
  void write(String value) throws IOException {
    byte[] bytes = value.getBytes(StandardCharsets.UTF_8);
    if (bytes.length > 1024 || !validPhase(value)) throw new IOException("Invalid lifecycle marker");
    FileOutputStream output = null;
    try {
      output = atomic.startWrite(); output.write(bytes); output.getFD().sync(); atomic.finishWrite(output); output = null;
    } finally { if (output != null) atomic.failWrite(output); }
    if (!value.equals(read())) throw new IOException("Lifecycle marker readback failed");
  }
  void clear() throws IOException {
    atomic.delete(); if (exists()) throw new IOException("Lifecycle marker not removed");
  }
  private static boolean validRef(JSONObject object, String name) throws Exception {
    if (object.isNull(name)) return false;
    JSONObject ref = object.getJSONObject(name);
    return ref.length() == 2 && Arrays.asList("legacy","a","b").contains(ref.getString("slot")) &&
      ref.getString("id").matches("(?i)[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}");
  }
  private static boolean validPhase(String value) {
    try {
      JSONObject object = new JSONObject(value); String phase = object.getString("phase");
      if (object.length() != 3 || !object.has("phase") || !object.has("active") || !object.has("candidate") ||
        !Arrays.asList("active","preparing","preview","committing","verifying","cleanup","deleting").contains(phase)) return false;
      boolean active = validRef(object,"active"), candidate = validRef(object,"candidate");
      if (!active && !object.isNull("active") || !candidate && !object.isNull("candidate")) return false;
      if (active && candidate) {
        JSONObject a = object.getJSONObject("active"), b = object.getJSONObject("candidate");
        if (a.getString("slot").equals(b.getString("slot")) || a.getString("id").equals(b.getString("id"))) return false;
      }
      if (phase.equals("active") || phase.equals("deleting")) return active && !candidate;
      if (!candidate || !active && !phase.equals("preparing")) return false;
      String next = object.getJSONObject("candidate").getString("slot");
      String current = active ? object.getJSONObject("active").getString("slot") : null;
      if (phase.equals("cleanup")) {
        if ("legacy".equals(current)) return "a".equals(next);
        if ("a".equals(current)) return "legacy".equals(next) || "b".equals(next);
        return "b".equals(current) && "a".equals(next);
      }
      String expected = current == null || "legacy".equals(current) || "b".equals(current) ? "a" : "b";
      return expected.equals(next);
    } catch (Exception ignored) { return false; }
  }
  boolean allowsDelivery() {
    try {
      String value = read(); if (value == null || !validPhase(value)) return false;
      JSONObject m = new JSONObject(value); String phase = m.getString("phase");
      return phase.equals("active") || phase.equals("preparing") && !m.isNull("active") || phase.equals("preview");
    } catch (Exception ignored) { return false; }
  }
}
