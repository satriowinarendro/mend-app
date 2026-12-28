import dev.mend.reminders.ReminderGate;
import dev.mend.reminders.ReminderGate.Decision;
import java.time.Instant;

public final class ReminderGateTest {
  private static final String ZONE = "UTC";
  private static final long ELAPSED = 40_000L;
  private static final int QUIET_START = 22 * 60;
  private static final int QUIET_END = 7 * 60;
  private static int checks;

  private static long time(String value) {
    return Instant.parse("2026-12-27T" + value + "Z").toEpochMilli();
  }

  private static void expect(Decision expected, Decision actual, String name) {
    if (expected != actual) throw new AssertionError(name + ": " + actual + " != " + expected);
    checks++;
  }

  private static void check(boolean condition, String name) {
    if (!condition) throw new AssertionError(name);
    checks++;
  }

  private static Decision evaluate(long trigger, long end, long now) {
    return ReminderGate.evaluate(trigger, end, ZONE, QUIET_START, QUIET_END,
        trigger, ELAPSED, now, ELAPSED + now - trigger, ZONE);
  }

  public static void main(String[] args) {
    long trigger = time("21:55:00");
    long end = time("23:00:00");
    expect(Decision.ALLOW, evaluate(trigger, end, trigger), "positive control");
    expect(Decision.QUIET, evaluate(trigger, end, time("22:10:00")), "delayed into quiet hours");
    expect(Decision.QUIET, evaluate(trigger, end, time("22:00:00")), "quiet start inclusive");
    expect(Decision.EXPIRED, evaluate(trigger, end, end), "expiry exclusive");
    expect(Decision.EARLY, ReminderGate.evaluate(trigger, end, ZONE, QUIET_START, QUIET_END,
        trigger - 1_000, ELAPSED, trigger - 1, ELAPSED + 999, ZONE), "early delivery");
    expect(Decision.QUIET, evaluate(time("06:59:00"), time("08:00:00"), time("07:00:00")),
        "quiet trigger remains suppressed");
    expect(Decision.ALLOW, evaluate(time("07:00:00"), time("08:00:00"), time("07:00:00")),
        "quiet end exclusive");
    expect(Decision.ZONE_CHANGED, ReminderGate.evaluate(trigger, end, ZONE, QUIET_START, QUIET_END,
        trigger, ELAPSED, trigger, ELAPSED, "Europe/Paris"), "zone changed");
    expect(Decision.CLOCK_CHANGED, ReminderGate.evaluate(trigger, end, ZONE, QUIET_START, QUIET_END,
        trigger, ELAPSED, trigger + 2_001, ELAPSED, ZONE), "wall clock changed");
    expect(Decision.CLOCK_CHANGED, ReminderGate.evaluate(trigger, end, ZONE, QUIET_START, QUIET_END,
        trigger, ELAPSED, trigger, ELAPSED - 1, ZONE), "elapsed clock reset");
    expect(Decision.INVALID, ReminderGate.evaluate(trigger, end, "invalid/zone", QUIET_START,
        QUIET_END, trigger, ELAPSED, trigger, ELAPSED, ZONE), "unavailable zone");
    expect(Decision.INVALID, ReminderGate.evaluate(trigger, trigger, ZONE, QUIET_START,
        QUIET_END, trigger, ELAPSED, trigger, ELAPSED, ZONE), "empty validity interval");
    expect(Decision.INVALID, ReminderGate.evaluate(trigger, end, ZONE, QUIET_START,
        QUIET_START, trigger, ELAPSED, trigger, ELAPSED, ZONE), "invalid quiet hours");
    check(ReminderGate.canClaim("token", "token", "ARMED"), "armed matching token");
    check(!ReminderGate.canClaim("token", "token", "CLAIMED"), "replay");
    check(!ReminderGate.canClaim("new", "old", "ARMED"), "stale generation");
    check(!ReminderGate.canClaim(null, "token", "ARMED"), "unavailable snapshot");
    check(!ReminderGate.canClaim("", "", "ARMED"), "empty token");
    check(!ReminderGate.canClaim("token", "token", "SUPPRESSED"), "suppressed snapshot");
    System.out.println("Reminder gate: " + checks + " checks passed.");
  }
}
