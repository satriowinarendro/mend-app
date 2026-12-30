import dev.mend.reminders.ReminderGate;
import dev.mend.reminders.ReminderGate.Decision;
import dev.mend.reminders.ReminderSlot;
import dev.mend.reminders.ReminderHistory;
import dev.mend.reminders.ReminderGroup;
import dev.mend.reminders.ReminderRecovery;
import dev.mend.reminders.ReminderIndex;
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

  private static void checkIndex() throws Exception {
    check(ReminderIndex.candidate("ARMED", 101, 100), "legacy armed candidate retained");
    check(ReminderIndex.candidate("POSTED", 101, 100), "legacy posted candidate retained");
    check(ReminderIndex.candidate("CLAIMED", 101, 100), "legacy claimed candidate retained");
    check(ReminderIndex.candidate("SUPPRESSED", 101, 100), "legacy suppressed candidate retained");
    check(!ReminderIndex.candidate("ARMED", 100, 100), "expired armed candidate retired");
    check(!ReminderIndex.candidate("CANCELLED", 101, 100), "cancelled candidate excluded");
    check(!ReminderIndex.candidate(null, 101, 100), "unknown candidate excluded");
    java.util.Set<String> slots = new java.util.LinkedHashSet<>();
    for (int i = 0; i < ReminderIndex.MAX_SLOTS; i++)
      ReminderIndex.add(slots, String.format(java.util.Locale.ROOT, "%064x", i));
    check(ReminderIndex.decode(ReminderIndex.encode(slots)).equals(slots), "index round trip");
    try {
      ReminderIndex.add(slots, String.format(java.util.Locale.ROOT, "%064x", 999));
      throw new AssertionError("index capacity");
    } catch (java.io.IOException expected) { checks++; }
    try {
      ReminderIndex.decode(new byte[] {0, 0, 0, 2, 0, 0, 0, 0});
      throw new AssertionError("unknown index version");
    } catch (java.io.IOException expected) { checks++; }
    try {
      ReminderIndex.add(slots, "not a slot");
      throw new AssertionError("invalid index slot");
    } catch (java.io.IOException expected) { checks++; }
    check(ReminderIndex.decode(ReminderIndex.encode(new java.util.HashSet<>())).isEmpty(),
        "empty index");
    for (int i = 0; i < 1000; i++) {
      java.util.Set<String> current = new java.util.HashSet<>();
      ReminderIndex.add(current, String.format(java.util.Locale.ROOT, "%064x", i));
      check(ReminderIndex.decode(ReminderIndex.encode(current)).size() == 1,
          "historical slots do not count toward active index");
    }
  }
  public static void main(String[] args) throws Exception {
    checkIndex();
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
    String group = ReminderGroup.create();
    String other = ReminderGroup.create();
    check(ReminderGroup.valid(group) && !group.equals(other), "random group generation");
    check(group.equals(ReminderGroup.fromAction(ReminderGroup.action(group))), "tap action round trip");
    check(ReminderGroup.fromAction(ReminderGroup.action(group) + "?extra") == null, "invalid action rejected");
    check(ReminderGroup.fromAction("android.intent.action.MAIN") == null, "launcher action rejected");
    check(!ReminderGroup.valid(reference) && !ReminderGroup.valid(null), "record references rejected");
    check(ReminderGroup.matches(group, group, "CLAIMED", false, false), "claim may open");
    check(ReminderGroup.matches(group, group, "POSTED", true, true), "opened post may resolve");
    check(!ReminderGroup.matches(group, other, "POSTED", true, true), "stale generation rejected");
    check(!ReminderGroup.matches(group, group, "CANCELLED", true, true), "cancelled member rejected");
    check(!ReminderGroup.matches(group, group, "POSTED", true, false), "duplicate open rejected");
    check(!ReminderGroup.matches(group, group, "ARMED", false, false), "unclaimed member rejected");
    long latest = ReminderGroup.latest(ReminderGroup.latest(-1, trigger), end);
    check(latest == end && ReminderGroup.latest(latest, trigger) == end, "latest eligible time wins");
    check(ReminderGroup.skip(trigger, latest, false), "older delayed group skipped");
    check(!ReminderGroup.skip(end, latest, false), "latest group retained");
    check(ReminderGroup.skip(end, latest, true), "previously claimed latest group never replayed");
    long wall = trigger - 10_000;
    long now = wall + 5_000;
    ReminderRecovery.Decision keep = ReminderRecovery.Decision.KEEP;
    ReminderRecovery.Decision rebase = ReminderRecovery.Decision.REBASE;
    ReminderRecovery.Decision reject = ReminderRecovery.Decision.REJECT;
    check(ReminderRecovery.decide(false, "ARMED", trigger, end, ZONE, wall, ELAPSED, wall, ELAPSED,
        1, 1, now, ELAPSED + 5_000, ZONE, false) == keep, "package replacement preserves clock");
    check(ReminderRecovery.decide(true, "ARMED", trigger, end, ZONE, wall, ELAPSED, wall, ELAPSED,
        1, 2, now, 1_000, ZONE, false) == rebase, "trusted next boot rebases");
    check(ReminderRecovery.decide(true, "ARMED", trigger, end, ZONE, wall, ELAPSED, wall, ELAPSED,
        1, 1, now, ELAPSED + 5_000, ZONE, false) == keep, "unstopped event keeps clock");
    check(ReminderRecovery.decide(true, "ARMED", trigger, end, ZONE, wall, ELAPSED, wall, ELAPSED,
        1, 1, now - 3_000, ELAPSED + 5_000, ZONE, false) == reject, "same boot clock rollback");
    check(ReminderRecovery.decide(true, "ARMED", trigger, end, ZONE, wall, ELAPSED, wall, ELAPSED,
        2, 1, now, 1_000, ZONE, false) == reject, "boot count rollback");
    check(ReminderRecovery.decide(true, "ARMED", trigger, end, ZONE, wall, ELAPSED, wall, ELAPSED,
        1, 2, wall - 1, 1_000, ZONE, false) == reject, "wall before original arm");
    check(ReminderRecovery.decide(true, "ARMED", trigger, end, ZONE, wall, ELAPSED, wall, ELAPSED,
        1, 2, trigger, 1_000, ZONE, false) == reject, "no past replay");
    check(ReminderRecovery.decide(true, "ARMED", trigger, end, ZONE, wall, ELAPSED, wall, ELAPSED,
        1, 2, now, 1_000, "Europe/Paris", false) == reject, "zone changed");
    check(ReminderRecovery.decide(true, "ARMED", trigger, end, ZONE, wall, ELAPSED, wall, ELAPSED,
        1, 2, now, 1_000, ZONE, true) == reject, "consumed trigger");
    check(ReminderRecovery.decide(true, "POSTED", trigger, end, ZONE, wall, ELAPSED, wall, ELAPSED,
        1, 2, now, 1_000, ZONE, false) == reject, "posted state never restored");
    check(ReminderRecovery.decide(true, "ARMED", trigger, end, ZONE, wall, ELAPSED, wall, ELAPSED,
        -1, 2, now, 1_000, ZONE, false) == rebase, "legacy monotonic reset");
    check(ReminderRecovery.decide(true, "ARMED", trigger, end, ZONE, wall, ELAPSED, wall, ELAPSED,
        -1, 2, now, ELAPSED + 9_000, ZONE, false) == reject, "ambiguous legacy clock");
    check(ReminderRecovery.decide(false, "ARMED", trigger, end, ZONE, wall, ELAPSED, wall, ELAPSED,
        1, 2, now, 1_000, ZONE, false) == reject, "package event cannot rebase boot");
    long[] consumed = ReminderHistory.consume(new long[0], trigger);
    consumed = ReminderHistory.consume(consumed, end);
    check(ReminderHistory.contains(consumed, trigger), "old trigger retained after rescheduling");
    check(ReminderHistory.alreadyConsumed(consumed, end + 1, true), "daily slot cannot repeat after time edit");
    check(!ReminderHistory.alreadyConsumed(consumed, end + 1, false), "other reminders may change time");
    check(!ReminderHistory.alreadyConsumed(new long[0], trigger, true), "unclaimed daily slot may be armed");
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
