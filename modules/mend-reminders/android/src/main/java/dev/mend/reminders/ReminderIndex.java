package dev.mend.reminders;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.DataInputStream;
import java.io.DataOutputStream;
import java.io.IOException;
import java.util.LinkedHashSet;
import java.util.Set;
import java.util.TreeSet;

/** Bounded candidate enumeration. The per-slot authenticated snapshot remains authoritative. */
public final class ReminderIndex {
  public static final int MAX_SLOTS = 256;
  private static final int VERSION = 1;
  private ReminderIndex() {}
  public static boolean openable(String state) {
    return "ARMED".equals(state) || "CLAIMED".equals(state) ||
        "POSTED".equals(state) || "SUPPRESSED".equals(state);
  }
  public static boolean candidate(String state, long expires, long now) {
    return openable(state) && expires > now;
  }
  public static void add(Set<String> slots, String slot) throws IOException {
    if (!ReminderSlot.validId(slot)) throw new IOException("Invalid reminder index");
    if (!slots.contains(slot) && slots.size() >= MAX_SLOTS) throw new IOException("Reminder index full");
    slots.add(slot);
  }
  public static byte[] encode(Set<String> slots) throws IOException {
    if (slots.size() > MAX_SLOTS) throw new IOException("Invalid reminder index");
    ByteArrayOutputStream bytes = new ByteArrayOutputStream();
    try (DataOutputStream out = new DataOutputStream(bytes)) {
      out.writeInt(VERSION);
      out.writeInt(slots.size());
      for (String slot : new TreeSet<>(slots)) {
        if (!ReminderSlot.validId(slot)) throw new IOException("Invalid reminder index");
        out.writeUTF(slot);
      }
    }
    return bytes.toByteArray();
  }
  public static Set<String> decode(byte[] bytes) throws IOException {
    if (bytes.length > 20_000) throw new IOException("Invalid reminder index");
    try (DataInputStream in = new DataInputStream(new ByteArrayInputStream(bytes))) {
      if (in.readInt() != VERSION) throw new IOException("Invalid reminder index");
      int count = in.readInt();
      if (count < 0 || count > MAX_SLOTS) throw new IOException("Invalid reminder index");
      Set<String> slots = new LinkedHashSet<>();
      for (int i = 0; i < count; i++) {
        String slot = in.readUTF();
        if (!ReminderSlot.validId(slot) || !slots.add(slot)) throw new IOException("Invalid reminder index");
      }
      if (in.read() != -1) throw new IOException("Invalid reminder index");
      return slots;
    }
  }
}
