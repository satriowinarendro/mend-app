package dev.mend.reminders;

import java.util.Arrays;

/** Retain consumed instants across cancellation and clock rollback. Never evict a claim. */
public final class ReminderHistory {
  public static final int MAX_CONSUMED = 64;

  private ReminderHistory() {}

  public static boolean contains(long[] consumed, long trigger) {
    for (long value : consumed) if (value == trigger) return true;
    return false;
  }

  /** A daily slot may be claimed only once even if its clock time changes. */
  public static boolean alreadyConsumed(long[] consumed, long trigger, boolean daily) {
    return (daily && consumed.length > 0) || contains(consumed, trigger);
  }

  public static long[] consume(long[] consumed, long trigger) {
    if (trigger < 0) throw new IllegalArgumentException("Invalid trigger");
    if (contains(consumed, trigger)) return consumed.clone();
    if (consumed.length >= MAX_CONSUMED) throw new IllegalStateException("Reminder history full");
    long[] next = Arrays.copyOf(consumed, consumed.length + 1);
    next[next.length - 1] = trigger;
    return next;
  }
}
