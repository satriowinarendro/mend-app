package dev.mend.reminders;

import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;
import java.util.TimeZone;

/** Pure delivery checks. A clock change or uncertain time context fails closed. */
public final class ReminderGate {
  public enum Decision { ALLOW, EARLY, EXPIRED, ZONE_CHANGED, CLOCK_CHANGED, INVALID }

  private static final long MAX_CLOCK_SKEW_MILLIS = 2_000L;
  private static final Set<String> ZONE_IDS = new HashSet<>(Arrays.asList(TimeZone.getAvailableIDs()));

  private ReminderGate() {}

  /** A stale, missing or already consumed token can never claim a delivery. */
  public static boolean canClaim(String storedToken, String receivedToken, String state) {
    return storedToken != null && !storedToken.isEmpty() &&
        storedToken.equals(receivedToken) && "ARMED".equals(state);
  }

  /** Only an identical requested instant can keep a shared generic notification alive. */
  public static boolean sameLiveGroup(long storedTrigger, String state, long trigger) {
    return storedTrigger == trigger &&
        ("ARMED".equals(state) || "CLAIMED".equals(state) || "POSTED".equals(state));
  }

  public static boolean compatibleArmed(String state, long storedTrigger, long storedExpiry,
      long trigger, long expiry, boolean consumed) {
    return "ARMED".equals(state) && storedTrigger == trigger && storedExpiry == expiry && !consumed;
  }

  public static Decision evaluate(
      long triggerMillis, long validUntilMillis, String zoneId,
      long scheduledWallMillis,
      long scheduledElapsedMillis, long nowMillis, long nowElapsedMillis,
      String actualZoneId) {
    if (triggerMillis < 0 || validUntilMillis <= triggerMillis ||
        scheduledWallMillis < 0 || scheduledElapsedMillis < 0 ||
        nowMillis < 0 || nowElapsedMillis < 0 || zoneId == null || actualZoneId == null) {
      return Decision.INVALID;
    }
    if (!ZONE_IDS.contains(zoneId) || !ZONE_IDS.contains(actualZoneId)) return Decision.INVALID;
    if (!zoneId.equals(actualZoneId)) return Decision.ZONE_CHANGED;
    if (nowElapsedMillis < scheduledElapsedMillis) return Decision.CLOCK_CHANGED;

    final long projected;
    try {
      projected = Math.addExact(scheduledWallMillis, nowElapsedMillis - scheduledElapsedMillis);
    } catch (ArithmeticException exception) {
      return Decision.INVALID;
    }
    // Subtract nonnegative timestamps without overflowing.
    long skew = nowMillis >= projected ? nowMillis - projected : projected - nowMillis;
    if (skew > MAX_CLOCK_SKEW_MILLIS) return Decision.CLOCK_CHANGED;
    if (nowMillis >= validUntilMillis || projected >= validUntilMillis) return Decision.EXPIRED;
    if (nowMillis < triggerMillis || projected < triggerMillis) return Decision.EARLY;
    return Decision.ALLOW;
  }
}
