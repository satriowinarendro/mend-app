package dev.mend.reminders;

/** Decide whether a system lifecycle event can restore a future alarm. */
public final class ReminderRecovery {
  public enum Decision { KEEP, REBASE, REJECT }

  private ReminderRecovery() {}

  public static Decision decide(boolean boot, String state, long trigger, long expires, String zone,
      long wall, long elapsed, long originalWall, long originalElapsed, int oldBoot, int currentBoot,
      long now, long nowElapsed, String currentZone, boolean consumed) {
    if (!"ARMED".equals(state) || consumed || trigger <= now || now < wall || now < originalWall ||
        originalWall < 0 || originalElapsed < 0 || nowElapsed < 0) return Decision.REJECT;
    // Verify the time zone and interval independently of the previous boot clock.
    if (ReminderGate.evaluate(trigger, expires, zone, now, nowElapsed, now, nowElapsed, currentZone)
        != ReminderGate.Decision.EARLY) return Decision.REJECT;
    ReminderGate.Decision existing = ReminderGate.evaluate(
        trigger, expires, zone, wall, elapsed, now, nowElapsed, currentZone);
    if (!boot) {
      if (oldBoot >= 0 && currentBoot != oldBoot) return Decision.REJECT;
      return existing == ReminderGate.Decision.EARLY ? Decision.KEEP : Decision.REJECT;
    }
    if (currentBoot < 0 || (oldBoot >= 0 && currentBoot < oldBoot)) return Decision.REJECT;
    if (oldBoot == currentBoot) {
      // Android may send BOOT_COMPLETED on leaving the stopped state.
      return existing == ReminderGate.Decision.EARLY ? Decision.KEEP : Decision.REJECT;
    }
    if (oldBoot >= 0 && currentBoot > oldBoot) return Decision.REBASE;
    // Legacy snapshots lack a boot count. Rebase only when the monotonic
    // clock proves it reset. Ambiguous cases wait for foreground reconciliation.
    if (oldBoot < 0 && nowElapsed < elapsed) return Decision.REBASE;
    return existing == ReminderGate.Decision.EARLY ? Decision.KEEP : Decision.REJECT;
  }
}
