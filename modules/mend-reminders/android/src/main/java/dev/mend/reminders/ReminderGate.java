package dev.mend.reminders;

import java.util.Arrays;
import java.util.Calendar;
import java.util.HashSet;
import java.util.Set;
import java.util.TimeZone;

/** Pure delivery checks. A clock change or uncertain time context fails closed. */
public final class ReminderGate {
  public enum Decision { ALLOW, EARLY, EXPIRED, ZONE_CHANGED, CLOCK_CHANGED, QUIET, INVALID }

  private static final long MAX_CLOCK_SKEW_MILLIS = 2_000L;
  private static final Set<String> ZONE_IDS = new HashSet<>(Arrays.asList(TimeZone.getAvailableIDs()));

  private ReminderGate() {}

  /** A stale, missing or already consumed token can never claim a delivery. */
  public static boolean canClaim(String storedToken, String receivedToken, String state) {
    return storedToken != null && !storedToken.isEmpty() &&
        storedToken.equals(receivedToken) && "ARMED".equals(state);
  }

  public static Decision evaluate(
      long triggerMillis, long validUntilMillis, String zoneId,
      int quietStartMinute, int quietEndMinute, long scheduledWallMillis,
      long scheduledElapsedMillis, long nowMillis, long nowElapsedMillis,
      String actualZoneId) {
    if (triggerMillis < 0 || validUntilMillis <= triggerMillis ||
        scheduledWallMillis < 0 || scheduledElapsedMillis < 0 ||
        nowMillis < 0 || nowElapsedMillis < 0 ||
        quietStartMinute < 0 || quietStartMinute >= 1440 ||
        quietEndMinute < 0 || quietEndMinute >= 1440 ||
        quietStartMinute == quietEndMinute || zoneId == null || actualZoneId == null) {
      return Decision.INVALID;
    }
    if (!ZONE_IDS.contains(zoneId) || !ZONE_IDS.contains(actualZoneId)) return Decision.INVALID;
    if (!zoneId.equals(actualZoneId)) return Decision.ZONE_CHANGED;
    final TimeZone zone = TimeZone.getTimeZone(zoneId);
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
    if (isQuiet(triggerMillis, zone, quietStartMinute, quietEndMinute) ||
        isQuiet(nowMillis, zone, quietStartMinute, quietEndMinute) ||
        isQuiet(projected, zone, quietStartMinute, quietEndMinute)) {
      return Decision.QUIET;
    }
    return Decision.ALLOW;
  }

  private static boolean isQuiet(long millis, TimeZone zone, int start, int end) {
    Calendar local = Calendar.getInstance(zone);
    local.setTimeInMillis(millis);
    int minute = local.get(Calendar.HOUR_OF_DAY) * 60 + local.get(Calendar.MINUTE);
    return start < end ? minute >= start && minute < end : minute >= start || minute < end;
  }
}
