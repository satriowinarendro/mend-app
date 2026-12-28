import dev.mend.reminders.ReminderGate;
import dev.mend.reminders.ReminderGate.Decision;
import dev.mend.reminders.ReminderSlot;
import dev.mend.reminders.ReminderHistory;
import java.time.Instant;

public final class ReminderGateTest {
  private static final String ZONE = "UTC";
  private static final long ELAPSED = 40_000L;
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
    return ReminderGate.evaluate(trigger, end, ZONE, trigger, ELAPSED,
        now, ELAPSED + now - trigger, ZONE);
  }

  public static void main(String[] args) {
    long trigger = time("21:55:00");
    long end = time("23:00:00");
    expect(Decision.ALLOW, evaluate(trigger, end, trigger), "positive control");
    expect(Decision.ALLOW, evaluate(trigger, end, time("22:10:00")), "no internal quiet hours");
    expect(Decision.ALLOW, evaluate(time("23:30:00"), time("23:45:00"), time("23:30:00")),
        "late explicitly requested reminder");
    expect(Decision.EXPIRED, evaluate(trigger, end, end), "expiry exclusive");
    expect(Decision.EARLY, ReminderGate.evaluate(trigger, end, ZONE,
        trigger - 1_000, ELAPSED, trigger - 1, ELAPSED + 999, ZONE), "early delivery");
    expect(Decision.ZONE_CHANGED, ReminderGate.evaluate(trigger, end, ZONE,
        trigger, ELAPSED, trigger, ELAPSED, "Europe/Paris"), "zone changed");
    expect(Decision.CLOCK_CHANGED, ReminderGate.evaluate(trigger, end, ZONE,
        trigger, ELAPSED, trigger + 2_001, ELAPSED, ZONE), "wall clock changed");
    expect(Decision.CLOCK_CHANGED, ReminderGate.evaluate(trigger, end, ZONE,
        trigger, ELAPSED, trigger, ELAPSED - 1, ZONE), "elapsed clock reset");
    expect(Decision.INVALID, ReminderGate.evaluate(trigger, end, "invalid/zone",
        trigger, ELAPSED, trigger, ELAPSED, ZONE), "unavailable zone");
    expect(Decision.INVALID, ReminderGate.evaluate(trigger, trigger, ZONE,
        trigger, ELAPSED, trigger, ELAPSED, ZONE), "empty validity interval");
    expect(Decision.INVALID, ReminderGate.evaluate(trigger, end, ZONE,
        Long.MAX_VALUE, 0, trigger, 1, ZONE), "projected clock overflow");
    check(ReminderGate.canClaim("token", "token", "ARMED"), "armed matching token");
    check(!ReminderGate.canClaim("token", "token", "CLAIMED"), "replay");
    check(!ReminderGate.canClaim("new", "old", "ARMED"), "stale generation");
    check(!ReminderGate.canClaim(null, "token", "ARMED"), "unavailable snapshot");
    check(!ReminderGate.canClaim("", "", "ARMED"), "empty token");
    check(!ReminderGate.canClaim("token", "token", "SUPPRESSED"), "suppressed snapshot");
    check(ReminderGate.sameLiveGroup(trigger, "ARMED", trigger), "same-time armed group");
    check(ReminderGate.sameLiveGroup(trigger, "POSTED", trigger), "same-time posted group");
    check(!ReminderGate.sameLiveGroup(trigger, "CANCELLED", trigger), "cancelled group member");
    check(!ReminderGate.sameLiveGroup(trigger + 1, "POSTED", trigger), "distinct instant stays separate");
    check(ReminderGate.compatibleArmed("ARMED", trigger, end, trigger, end, false), "reuse same generation");
    check(!ReminderGate.compatibleArmed("ARMED", trigger, end, trigger, end + 1, false), "changed expiry");
    check(!ReminderGate.compatibleArmed("ARMED", trigger, end, trigger, end, true), "consumed generation");
    check(!ReminderGate.compatibleArmed("CANCELLED", trigger, end, trigger, end, false), "cancelled generation");

    String reference = "12345678-1234-4234-8234-123456789abc~2026-12-27";
    String id = ReminderSlot.fromReference(reference);
    check(ReminderSlot.validId(id) && id.length() == 64, "opaque slot ID");
    check(!ReminderSlot.uri(id).contains(reference), "reference not in alarm URI");
    check(id.equals(ReminderSlot.fromUri(ReminderSlot.uri(id))), "slot URI round trip");
    check(ReminderSlot.fromReference(reference + "0") == null, "invalid reference rejected");
    check(ReminderSlot.fromReference("private title") == null, "free text rejected");
    check(ReminderSlot.fromReference(null) == null, "null reference rejected");
    check(ReminderSlot.fromReference("12345678-1234-4234-8234-123456789abc~later") != null,
        "moved undated plan reference");
    check(!id.equals(ReminderSlot.fromReference(
        "12345678-1234-4234-8234-123456789abc~2026-12-28")), "independent slots");
    check(ReminderSlot.fromUri(ReminderSlot.uri(id) + "?extra") == null, "unexpected URI rejected");
    check(ReminderSlot.fromUri("https://slot/" + id) == null, "wrong scheme rejected");
    long[] consumed = ReminderHistory.consume(new long[0], trigger);
    consumed = ReminderHistory.consume(consumed, end);
    check(ReminderHistory.contains(consumed, trigger), "old trigger retained after rescheduling");
    check(ReminderHistory.consume(consumed, trigger).length == 2, "repeated claim is idempotent");
    for (int i = 2; i < ReminderHistory.MAX_CONSUMED; i++) consumed = ReminderHistory.consume(consumed, i);
    check(consumed.length == ReminderHistory.MAX_CONSUMED, "history bound");
    try {
      ReminderHistory.consume(consumed, Long.MAX_VALUE);
      throw new AssertionError("history must not evict a consumed trigger");
    } catch (IllegalStateException expected) {
      checks++;
    }
    System.out.println("Reminder gate and slot: " + checks + " checks passed.");
  }
}
