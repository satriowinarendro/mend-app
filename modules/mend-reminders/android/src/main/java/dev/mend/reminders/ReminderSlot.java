package dev.mend.reminders;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.regex.Pattern;

/** Converts an occurrence reference into a non-identifying alarm slot. */
public final class ReminderSlot {
  private static final Pattern REFERENCE = Pattern.compile(
      "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}~(?:[0-9]{4}-[0-9]{2}-[0-9]{2}|later)");
  private static final Pattern ID = Pattern.compile("[0-9a-f]{64}");
  private static final String URI_PREFIX = "mend-reminder://slot/";
  private static final char[] HEX = "0123456789abcdef".toCharArray();

  private ReminderSlot() {}

  public static String fromReference(String reference) {
    if (reference == null || !REFERENCE.matcher(reference).matches()) return null;
    try {
      byte[] digest = MessageDigest.getInstance("SHA-256").digest(reference.getBytes(StandardCharsets.UTF_8));
      char[] result = new char[digest.length * 2];
      for (int i = 0; i < digest.length; i++) {
        result[i * 2] = HEX[(digest[i] & 0xff) >>> 4];
        result[i * 2 + 1] = HEX[digest[i] & 0x0f];
      }
      return new String(result);
    } catch (NoSuchAlgorithmException exception) {
      throw new IllegalStateException("SHA-256 unavailable", exception);
    }
  }

  public static boolean validId(String id) {
    return id != null && ID.matcher(id).matches();
  }

  public static String uri(String id) {
    if (!validId(id)) throw new IllegalArgumentException("Invalid reminder slot");
    return URI_PREFIX + id;
  }

  public static String fromUri(String uri) {
    if (uri == null || !uri.startsWith(URI_PREFIX)) return null;
    String id = uri.substring(URI_PREFIX.length());
    return validId(id) ? id : null;
  }
}
