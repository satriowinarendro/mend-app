package dev.mend.reminders;

import java.util.UUID;
import java.util.regex.Pattern;

/** An unguessable, generation-specific identifier for a generic alert. */
public final class ReminderGroup {
  private static final String ACTION_PREFIX = "dev.mend.reminders.OPEN.";
  private static final Pattern ID = Pattern.compile(
      "[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}");

  private ReminderGroup() {}

  public static String create() {
    return UUID.randomUUID().toString();
  }

  public static boolean valid(String value) {
    return value != null && ID.matcher(value).matches();
  }

  public static String action(String generation) {
    if (!valid(generation)) throw new IllegalArgumentException("Invalid reminder group");
    return ACTION_PREFIX + generation;
  }

  public static String fromAction(String action) {
    if (action == null || !action.startsWith(ACTION_PREFIX)) return null;
    String generation = action.substring(ACTION_PREFIX.length());
    return valid(generation) ? generation : null;
  }

  public static boolean matches(String expected, String actual, String state, boolean opened,
      boolean requireOpened) {
    return valid(expected) && expected.equals(actual) &&
        ("CLAIMED".equals(state) || "POSTED".equals(state)) && opened == requireOpened;
  }

  /** Choose the latest eligible instant when delayed alarms arrive together. */
  public static long latest(long current, long candidate) {
    return Math.max(current, candidate);
  }

  public static boolean skip(long trigger, long latest, boolean latestClaimed) {
    return trigger < latest || latestClaimed;
  }
}
