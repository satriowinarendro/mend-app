package dev.mend.reminders;

import android.Manifest;
import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.SystemClock;
import android.provider.Settings;
import java.util.TimeZone;
import java.util.UUID;

/** Exact, individually cancellable slots. The app and receiver share one process and lock. */
public final class ReminderDelivery {
  static final String ACTION = "dev.mend.reminders.WAKE";
  static final String TOKEN = "token";
  private static final String CHANNEL = "mend-reminders";
  private static final int ALARM_REQUEST = 7101;
  private static final int NOTIFICATION_ID = 7102;
  private static final int OPEN_REQUEST = 7103;
  private static final long MAX_VALIDITY = 60 * 60 * 1000L;
  private static final String NOTIFICATION_TAG = "mend-reminder-time:";
  static final Object LOCK = new Object();
  private static final int MAX_REPAIR_SLOTS = 128;

  private ReminderDelivery() {}

  private static int bootCount(Context context) {
    try {
      return Settings.Global.getInt(context.getContentResolver(), Settings.Global.BOOT_COUNT, -1);
    } catch (RuntimeException exception) {
      return -1;
    }
  }

  private static void checkDeadline(long deadline) {
    if (SystemClock.elapsedRealtime() >= deadline) {
      throw new IllegalStateException("Reminder work expired");
    }
  }

  public static boolean canScheduleExact(Context context) {
    try {
      AlarmManager alarms = context.getSystemService(AlarmManager.class);
      return alarms != null && (Build.VERSION.SDK_INT < 31 || alarms.canScheduleExactAlarms());
    } catch (RuntimeException exception) {
      return false;
    }
  }

  public static boolean createChannel(Context context) {
    try {
      NotificationManager manager = context.getSystemService(NotificationManager.class);
      if (manager == null) return false;
      if (Build.VERSION.SDK_INT >= 26 && manager.getNotificationChannel(CHANNEL) == null) {
        manager.createNotificationChannel(new NotificationChannel(
            CHANNEL, "Reminders", NotificationManager.IMPORTANCE_DEFAULT));
      }
      return true;
    } catch (RuntimeException exception) {
      return false;
    }
  }

  public static String notificationState(Context context) {
    try {
      if (Build.VERSION.SDK_INT >= 33 &&
          context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
        return "permission_required";
      }
      NotificationManager manager = context.getSystemService(NotificationManager.class);
      if (manager == null) return "unavailable";
      if (!manager.areNotificationsEnabled()) return "app_blocked";
      if (Build.VERSION.SDK_INT >= 26) {
        NotificationChannel channel = manager.getNotificationChannel(CHANNEL);
        if (channel == null) return "channel_missing";
        if (channel.getImportance() == NotificationManager.IMPORTANCE_NONE) return "channel_blocked";
      }
      return "available";
    } catch (RuntimeException exception) {
      return "unavailable";
    }
  }

  private static Intent wakeIntent(Context context, String slot) {
    return new Intent(context, ReminderReceiver.class)
        .setAction(ACTION).setData(Uri.parse(ReminderSlot.uri(slot)));
  }

  private static void cancelPlatform(Context context, String slot) {
    AlarmManager alarms = context.getSystemService(AlarmManager.class);
    PendingIntent pending = PendingIntent.getBroadcast(context, ALARM_REQUEST, wakeIntent(context, slot),
        PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE);
    if (pending != null) {
      if (alarms == null) throw new IllegalStateException("Alarm service unavailable");
      alarms.cancel(pending);
      pending.cancel();
    }
  }

  private static void armPlatform(Context context, String slot, String token, long when) {
    AlarmManager alarms = context.getSystemService(AlarmManager.class);
    if (alarms == null) throw new IllegalStateException("Alarm service unavailable");
    PendingIntent pending = PendingIntent.getBroadcast(context, ALARM_REQUEST,
        wakeIntent(context, slot).putExtra(TOKEN, token),
        PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    if (pending == null) throw new IllegalStateException("Pending intent unavailable");
    // No inexact fallback or battery exemption. Android may throttle nearby idle alarms.
    alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, when, pending);
  }

  private static boolean openable(ReminderSnapshotFormat.Snapshot s) {
    return s != null && ReminderIndex.openable(s.state);
  }
  // Candidate enumeration only. Authenticated snapshots remain authoritative.
  private static java.util.Set<String> activeSlots(Context context, long deadline) throws Exception {
    ReminderSlotIndex index = new ReminderSlotIndex(context);
    java.util.Set<String> slots = index.readIfPresent();
    if (slots != null) return slots;
    slots = new java.util.LinkedHashSet<>();
    long now = System.currentTimeMillis();
    for (String slot : ReminderSnapshotStore.slots(context)) {
      checkDeadline(deadline);
      ReminderSnapshotStore store = new ReminderSnapshotStore(context, slot);
      ReminderSnapshotFormat.Snapshot snapshot = store.readIfPresent();
      if (!openable(snapshot)) continue;
      if (!ReminderIndex.candidate(snapshot.state, snapshot.expiresMillis, now)) {
        if ("ARMED".equals(snapshot.state)) {
          store.writeExisting(snapshot.consume("SUPPRESSED"));
          cancelPlatform(context, slot);
        }
        continue;
      }
      ReminderIndex.add(slots, slot);
    }
    checkDeadline(deadline);
    index.write(slots);
    return slots;
  }
  private static void pruneSlots(Context context, java.util.Set<String> slots, long deadline) throws Exception {
    long now = System.currentTimeMillis();
    java.util.Set<String> remaining = new java.util.LinkedHashSet<>(slots);
    for (String slot : slots) {
      checkDeadline(deadline);
      ReminderSnapshotStore store = new ReminderSnapshotStore(context, slot);
      ReminderSnapshotFormat.Snapshot snapshot = store.readIfPresent();
      if (openable(snapshot) && snapshot.expiresMillis > now) continue;
      if (snapshot != null && "ARMED".equals(snapshot.state)) store.writeExisting(snapshot.consume("SUPPRESSED"));
      cancelPlatform(context, slot);
      remaining.remove(slot);
    }
    if (!remaining.equals(slots)) {
      new ReminderSlotIndex(context).write(remaining);
      slots.clear();
      slots.addAll(remaining);
    }
  }
  private static void indexSlot(Context context, java.util.Set<String> slots, String slot) throws Exception {
    if (slots.contains(slot)) return;
    if (slots.size() >= ReminderIndex.MAX_SLOTS) pruneSlots(context, slots, Long.MAX_VALUE);
    ReminderIndex.add(slots, slot);
    new ReminderSlotIndex(context).write(slots);
  }
  private static void unindexSlot(Context context, String slot) throws Exception {
    java.util.Set<String> slots = activeSlots(context, Long.MAX_VALUE);
    if (slots.remove(slot)) new ReminderSlotIndex(context).write(slots);
  }

  // Invalidate the snapshot before canceling the platform alarm. A queued old
  // broadcast cannot claim a canceled or replacement generation's token.
  private static boolean cancelSlot(Context context, String slot) {
    boolean cleared = true;
    ReminderSnapshotStore store = new ReminderSnapshotStore(context, slot);
    try {
      ReminderSnapshotFormat.Snapshot previous = store.readIfPresent();
      if (previous != null && previous.consumedTriggers.length > 0) {
        if (!"CANCELLED".equals(previous.state)) store.write(previous.withState("CANCELLED"));
      } else {
        store.clear();
      }
    } catch (Exception exception) {
      cleared = false;
      // Preserve replay history and block index access until recovery.
      try { new ReminderSlotIndex(context).invalidate(); } catch (Exception ignored) {}
    }
    try {
      cancelPlatform(context, slot);
    } catch (RuntimeException exception) {
      cleared = false;
    }
    return cleared;
  }

  private static String cancelWithResult(Context context, String slot, String result) {
    return cancelSlot(context, slot) ? result : "failed";
  }

  private static void dismissGroup(Context context, long trigger) {
    try {
      NotificationManager manager = context.getSystemService(NotificationManager.class);
      if (manager != null) manager.cancel(NOTIFICATION_TAG + trigger, NOTIFICATION_ID);
    } catch (RuntimeException ignored) {}
  }

  private static void dismissGroupIfAlone(Context context, long trigger, String excluded) {
    try {
      for (String slot : activeSlots(context, Long.MAX_VALUE)) {
        if (slot.equals(excluded)) continue;
        ReminderSnapshotFormat.Snapshot other = new ReminderSnapshotStore(context, slot).readIfPresent();
        if (other != null && ReminderGate.sameLiveGroup(other.triggerMillis, other.state, trigger)) return;
      }
      dismissGroup(context, trigger);
    } catch (Exception ignored) {
      // Leave a generic alert visible if another slot cannot be inspected safely.
    }
  }

  private static void dismissAllGroups(Context context) {
    try {
      NotificationManager manager = context.getSystemService(NotificationManager.class);
      if (manager == null) return;
      for (android.service.notification.StatusBarNotification active : manager.getActiveNotifications()) {
        String tag = active.getTag();
        if (active.getId() == NOTIFICATION_ID && tag != null && tag.startsWith(NOTIFICATION_TAG)) {
          manager.cancel(tag, NOTIFICATION_ID);
        }
      }
    } catch (RuntimeException ignored) {}
  }

  private static void attachLauncher(Context context, Notification.Builder builder, String group) {
    try {
      Intent launch = context.getPackageManager().getLaunchIntentForPackage(context.getPackageName());
      if (launch == null) return;
      // PendingIntent identity includes the action. No URL, record reference,
      // time or notification content is carried into the activity.
      launch.setAction(ReminderGroup.action(group)).setData(null);
      PendingIntent open = PendingIntent.getActivity(context, OPEN_REQUEST, launch,
          PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
      if (open != null) builder.setContentIntent(open);
    } catch (RuntimeException ignored) {
      // A missing launcher must not expose data or prevent a generic notification.
    }
  }

  public static boolean cancel(Context context, String reference) {
    String slot = ReminderSlot.fromReference(reference);
    if (slot == null) return false;
    synchronized (LOCK) {
      ReminderSnapshotFormat.Snapshot previous;
      try {
        previous = new ReminderSnapshotStore(context, slot).readIfPresent();
      } catch (Exception exception) {
        previous = null;
      }
      boolean cleared = cancelSlot(context, slot);
      if (cleared) {
        try { unindexSlot(context, slot); } catch (Exception exception) { cleared = false; }
      }
      if (cleared && previous != null) dismissGroupIfAlone(context, previous.triggerMillis, slot);
      return cleared;
    }
  }

  public static boolean cancelAll(Context context) {
    synchronized (LOCK) {
      boolean cleared = true;
      try {
        java.util.Set<String> slots;
        try { slots = activeSlots(context, Long.MAX_VALUE); }
        catch (Exception exception) { slots = ReminderSnapshotStore.slots(context); }
        for (String slot : slots) if (!cancelSlot(context, slot)) cleared = false;
        if (cleared) new ReminderSlotIndex(context).write(java.util.Collections.emptySet());
      } catch (Exception exception) { cleared = false; }
      dismissAllGroups(context);
      return cleared;
    }
  }
  /** Lifecycle cleanup discards history and keys as well as OS registrations. */
  static boolean resetForLifecycle(Context context) {
    synchronized (LOCK) {
      boolean cleared = true;
      java.util.Set<String> slots = new java.util.LinkedHashSet<>();
      try {
        java.util.Set<String> indexed = new ReminderSlotIndex(context).readIfPresent();
        if (indexed != null) slots.addAll(indexed);
      } catch (Exception exception) { /* Full authoritative inventory follows. */ }
      try { slots.addAll(ReminderSnapshotStore.slots(context)); }
      catch (Exception exception) { cleared = false; }
      for (String slot : slots) {
        try {
          cancelPlatform(context, slot);
          new ReminderSnapshotStore(context, slot).clear();
        } catch (Exception exception) { cleared = false; }
      }
      try {
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        if (manager == null) return false;
        for (android.service.notification.StatusBarNotification active : manager.getActiveNotifications()) {
          String tag = active.getTag();
          if (active.getId() == NOTIFICATION_ID && tag != null && tag.startsWith(NOTIFICATION_TAG))
            manager.cancel(tag, NOTIFICATION_ID);
        }
        for (android.service.notification.StatusBarNotification active : manager.getActiveNotifications()) {
          String tag = active.getTag();
          if (active.getId() == NOTIFICATION_ID && tag != null && tag.startsWith(NOTIFICATION_TAG)) cleared = false;
        }
      } catch (RuntimeException exception) { cleared = false; }
      try {
        if (!ReminderSnapshotStore.slots(context).isEmpty()) cleared = false;
        if (cleared) new ReminderSlotIndex(context).clear();
      } catch (Exception exception) { cleared = false; }
      return cleared;
    }
  }

  public static String schedule(Context context, String reference, long triggerMillis, long expiresMillis, String kind) {
    // Daily slots have separate replay rules and must use scheduleDaily.
    ReminderCategory category = ReminderCategory.fromKind(kind);
    if (category == ReminderCategory.DAILY) category = ReminderCategory.GENERIC;
    return schedule(context, reference, triggerMillis, expiresMillis, false, category);
  }

  /** Daily slots retain their claim across changes to the requested clock time. */
  public static String scheduleDaily(Context context, String reference, long triggerMillis, long expiresMillis) {
    return schedule(context, reference, triggerMillis, expiresMillis, true, ReminderCategory.DAILY);
  }

  private static String schedule(Context context, String reference, long triggerMillis, long expiresMillis,
      boolean daily, ReminderCategory category) {
    String slot = ReminderSlot.fromReference(reference);
    if (slot == null) return "invalid";
    synchronized (LOCK) {
      java.util.Set<String> slots;
      try {
        if (!new StorageMarker(context).allowsDelivery()) return "failed";
        slots = activeSlots(context, Long.MAX_VALUE);
        if (!slots.contains(slot) && slots.size() >= ReminderIndex.MAX_SLOTS) {
          pruneSlots(context, slots, Long.MAX_VALUE);
          if (slots.size() >= ReminderIndex.MAX_SLOTS) return "failed";
        }
      } catch (Exception exception) { return "failed"; }
      ReminderSnapshotStore store = new ReminderSnapshotStore(context, slot);
      ReminderSnapshotFormat.Snapshot previous;
      try {
        previous = store.readIfPresent();
      } catch (Exception exception) {
        cancelSlot(context, slot);
        return "failed";
      }
      // A foreground reconciliation may need to restore the OS registration after
      // force-stop. Preserve a compatible generation so a queued callback remains valid.
      if (previous != null && ReminderGate.compatibleArmed(previous.state, previous.triggerMillis,
          previous.expiresMillis, triggerMillis, expiresMillis, previous.consumed(triggerMillis))) {
        ReminderGate.Decision decision = evaluate(previous);
        if (decision != ReminderGate.Decision.ALLOW && decision != ReminderGate.Decision.EARLY) {
          return cancelWithResult(context, slot, "invalid");
        }
        if (!canScheduleExact(context)) {
          return cancelWithResult(context, slot, "exact_alarm_required");
        }
        if (!"available".equals(notificationState(context))) {
          return cancelWithResult(context, slot, "notifications_required");
        }
        try {
          // Upgrade a compatible legacy ARMED snapshot in place. Its token,
          // history and platform identity must remain unchanged. Posted groups
          // are never rewritten by reconciliation.
          if (previous.category != category) store.writeExisting(previous.withCategory(category));
          indexSlot(context, slots, slot);
          armPlatform(context, slot, previous.token, triggerMillis);
          return "scheduled";
        } catch (Exception exception) {
          return cancelWithResult(context, slot, canScheduleExact(context) ? "failed" : "exact_alarm_required");
        }
      }
      // A changed or invalid schedule must never leave the old alarm armed.
      if (!cancelSlot(context, slot)) return "failed";
      try {
        previous = store.readIfPresent();
      } catch (Exception exception) {
        return "failed";
      }
      long[] consumed = previous == null ? new long[0] : previous.consumedTriggers;
      if (ReminderHistory.alreadyConsumed(consumed, triggerMillis, daily)) return "consumed";
      if (consumed.length >= ReminderHistory.MAX_CONSUMED) return "failed";
      if (!new StorageMarker(context).allowsDelivery()) return "failed";
      long wall = System.currentTimeMillis();
      long elapsed = SystemClock.elapsedRealtime();
      String zone = TimeZone.getDefault().getID();
      if (triggerMillis <= wall || expiresMillis <= triggerMillis ||
          expiresMillis - triggerMillis > MAX_VALIDITY) return "invalid";
      if (!canScheduleExact(context)) return "exact_alarm_required";
      if (!"available".equals(notificationState(context))) return "notifications_required";
      String token = UUID.randomUUID().toString();
      ReminderSnapshotFormat.Snapshot snapshot = new ReminderSnapshotFormat.Snapshot(
          token, "ARMED", triggerMillis, expiresMillis, zone, wall, elapsed, consumed, bootCount(context), category);
      try {
        store.write(snapshot);
        indexSlot(context, slots, slot);
        if (System.currentTimeMillis() >= triggerMillis) {
          return cancelWithResult(context, slot, "invalid");
        }
        if (!canScheduleExact(context)) {
          return cancelWithResult(context, slot, "exact_alarm_required");
        }
        armPlatform(context, slot, token, triggerMillis);
        return "scheduled";
      } catch (Exception exception) {
        cancelSlot(context, slot);
        return canScheduleExact(context) ? "failed" : "exact_alarm_required";
      }
    }
  }

  /** Restore only future, already-authorized snapshots after a system lifecycle event. */
  static void repairFuture(Context context, boolean boot, long deadline) {
    synchronized (LOCK) {
      if (!new StorageMarker(context).allowsDelivery()) return;
      if (!canScheduleExact(context) || !"available".equals(notificationState(context))) return;
      int currentBoot = bootCount(context);
      try {
        checkDeadline(deadline);
        java.util.Set<String> slots = activeSlots(context, deadline);
        if (slots.size() > MAX_REPAIR_SLOTS) {
          pruneSlots(context, slots, deadline);
          if (slots.size() > MAX_REPAIR_SLOTS) return;
        }
        for (String id : slots) {
          checkDeadline(deadline);
          ReminderSnapshotStore store = new ReminderSnapshotStore(context, id);
          try {
            ReminderSnapshotFormat.Snapshot snapshot = store.readIfPresent();
            if (snapshot == null || !"ARMED".equals(snapshot.state)) continue;
            long wall = System.currentTimeMillis();
            long elapsed = SystemClock.elapsedRealtime();
            ReminderRecovery.Decision decision = ReminderRecovery.decide(boot, snapshot.state,
                snapshot.triggerMillis, snapshot.expiresMillis, snapshot.zoneId, snapshot.wallMillis,
                snapshot.elapsedMillis, snapshot.originalWallMillis, snapshot.originalElapsedMillis,
                snapshot.bootCount, currentBoot, wall, elapsed, TimeZone.getDefault().getID(),
                snapshot.consumed(snapshot.triggerMillis));
            if (decision == ReminderRecovery.Decision.REJECT) {
              store.writeExisting(snapshot.withState("CANCELLED"));
              cancelPlatform(context, id);
              continue;
            }
            if (decision == ReminderRecovery.Decision.REBASE) {
              snapshot = snapshot.rebase(wall, elapsed, currentBoot);
              store.writeExisting(snapshot);
            }
            // A slow keystore operation must never turn repair into a past alert.
            if (System.currentTimeMillis() >= snapshot.triggerMillis ||
                evaluate(snapshot) != ReminderGate.Decision.EARLY ||
                !canScheduleExact(context) || !"available".equals(notificationState(context))) {
              store.writeExisting(snapshot.withState("CANCELLED"));
              cancelPlatform(context, id);
              continue;
            }
            armPlatform(context, id, snapshot.token, snapshot.triggerMillis);
          } catch (Exception exception) {
            // Never create a key or post here. Foreground reconciliation can retry.
            try { cancelPlatform(context, id); } catch (RuntimeException ignored) {}
          }
        }
      } catch (Exception ignored) {
        // Inaccessible storage remains closed until foreground reconciliation.
      }
    }
  }

  private static ReminderGate.Decision evaluate(ReminderSnapshotFormat.Snapshot snapshot) {
    return ReminderGate.evaluate(snapshot.triggerMillis, snapshot.expiresMillis, snapshot.zoneId,
        snapshot.wallMillis, snapshot.elapsedMillis, System.currentTimeMillis(),
        SystemClock.elapsedRealtime(), TimeZone.getDefault().getID());
  }

  private static void retryEarly(Context context, String slot, ReminderSnapshotStore store,
      ReminderSnapshotFormat.Snapshot snapshot) throws Exception {
    try {
      if (!canScheduleExact(context) || !"available".equals(notificationState(context))) {
        throw new IllegalStateException("Reminder permission unavailable");
      }
      long now = System.currentTimeMillis();
      long elapsed = SystemClock.elapsedRealtime();
      if (elapsed < snapshot.elapsedMillis) throw new IllegalStateException("Elapsed clock reset");
      long projected = Math.addExact(snapshot.wallMillis, elapsed - snapshot.elapsedMillis);
      long remaining = Math.max(snapshot.triggerMillis - now, snapshot.triggerMillis - projected);
      long retry = Math.addExact(now, Math.max(1L, remaining));
      if (retry >= snapshot.expiresMillis) throw new IllegalStateException("Reminder expired");
      armPlatform(context, slot, snapshot.token, retry);
    } catch (RuntimeException exception) {
      store.write(snapshot.consume("SUPPRESSED"));
    }
  }

  private static final class Member {
    final ReminderSnapshotStore store;
    final ReminderSnapshotFormat.Snapshot snapshot;

    Member(ReminderSnapshotStore store, ReminderSnapshotFormat.Snapshot snapshot) {
      this.store = store;
      this.snapshot = snapshot;
    }
  }

  /** Read all slots under LOCK using one clock sample. Corrupt state fails closed. */
  private static java.util.List<Member> groupCandidates(Context context, long deadline) throws Exception {
    java.util.List<Member> eligible = new java.util.ArrayList<>();
    long now = System.currentTimeMillis();
    long elapsed = SystemClock.elapsedRealtime();
    String zone = TimeZone.getDefault().getID();
    long latest = -1;
    checkDeadline(deadline);
    java.util.Set<String> slots = activeSlots(context, deadline);
    for (String id : slots) {
      checkDeadline(deadline);
      ReminderSnapshotStore store = new ReminderSnapshotStore(context, id);
      ReminderSnapshotFormat.Snapshot snapshot = store.readIfPresent();
      if (snapshot == null) continue;
      if (!("ARMED".equals(snapshot.state) || "CLAIMED".equals(snapshot.state) ||
          "POSTED".equals(snapshot.state) || "SUPPRESSED".equals(snapshot.state))) continue;
      if (ReminderGate.evaluate(snapshot.triggerMillis, snapshot.expiresMillis, snapshot.zoneId,
          snapshot.wallMillis, snapshot.elapsedMillis, now, elapsed, zone) == ReminderGate.Decision.ALLOW) {
        eligible.add(new Member(store, snapshot));
        latest = ReminderGroup.latest(latest, snapshot.triggerMillis);
      }
    }
    java.util.List<Member> members = new java.util.ArrayList<>();
    boolean alreadyClaimed = false;
    for (Member member : eligible) {
      checkDeadline(deadline);
      ReminderSnapshotFormat.Snapshot snapshot = member.snapshot;
      if (snapshot.triggerMillis == latest && snapshot.consumed(latest)) alreadyClaimed = true;
    }
    for (Member member : eligible) {
      checkDeadline(deadline);
      ReminderSnapshotFormat.Snapshot snapshot = member.snapshot;
      if (!"ARMED".equals(snapshot.state)) continue;
      // Persist skipped older slots before posting the latest group. If a
      // write fails, no notification is posted by this callback.
      if (ReminderGroup.skip(snapshot.triggerMillis, latest, alreadyClaimed)) {
        member.store.write(snapshot.consume("SUPPRESSED"));
      } else {
        members.add(member);
      }
    }
    return members;
  }

  /**
   * Resolve an opaque tap only against current, unexpired native snapshots.
   * The app must separately check its protected database before navigation.
   */
  public static java.util.List<java.util.Map<String, Object>> resolveGroup(
      Context context, String group, boolean opening) {
    java.util.List<java.util.Map<String, Object>> result = new java.util.ArrayList<>();
    if (!ReminderGroup.valid(group)) return result;
    long deadline = SystemClock.elapsedRealtime() + 6_000L;
    synchronized (LOCK) {
      try {
        if (!new StorageMarker(context).allowsDelivery()) return result;
        checkDeadline(deadline);
        if (!canScheduleExact(context) || !"available".equals(notificationState(context))) return result;
        java.util.List<Member> members = new java.util.ArrayList<>();
        java.util.Set<String> slots = activeSlots(context, deadline);
        for (String id : slots) {
          checkDeadline(deadline);
          ReminderSnapshotStore store = new ReminderSnapshotStore(context, id);
          ReminderSnapshotFormat.Snapshot snapshot = store.readIfPresent();
          if (snapshot == null || !group.equals(snapshot.group)) continue;
          // A partial open must never be returned as a successful open.
          if (opening && snapshot.opened) return new java.util.ArrayList<>();
          if (!ReminderGroup.matches(group, snapshot.group, snapshot.state, snapshot.opened, !opening) ||
              evaluate(snapshot) != ReminderGate.Decision.ALLOW) continue;
          members.add(new Member(store, snapshot));
          java.util.Map<String, Object> member = new java.util.HashMap<>();
          member.put("slot", id);
          member.put("trigger", (double) snapshot.triggerMillis);
          result.add(member);
        }
        if (opening) {
          // Persist the one-shot marker before returning anything to JavaScript.
          for (Member member : members) {
            checkDeadline(deadline);
            member.store.write(member.snapshot.markOpened());
          }
        }
        return result;
      } catch (Exception exception) {
        return new java.util.ArrayList<>();
      }
    }
  }

  static void receive(Context context, String slot, String token, long deadline) {
    if (!ReminderSlot.validId(slot)) return;
    synchronized (LOCK) {
      ReminderSnapshotStore store = new ReminderSnapshotStore(context, slot);
      try {
        if (!new StorageMarker(context).allowsDelivery()) return;
        checkDeadline(deadline);
        if (!activeSlots(context, deadline).contains(slot)) return;
        ReminderSnapshotFormat.Snapshot snapshot = store.read();
        if (!ReminderGate.canClaim(snapshot.token, token, snapshot.state)) return;
        ReminderGate.Decision decision = evaluate(snapshot);
        if (decision == ReminderGate.Decision.EARLY) {
          retryEarly(context, slot, store, snapshot);
          return;
        }
        if (decision != ReminderGate.Decision.ALLOW || !canScheduleExact(context) ||
            !"available".equals(notificationState(context))) {
          store.write(snapshot.consume("SUPPRESSED"));
          return;
        }
        // Claim every eligible member before a single generic notification.
        // A failed write leaves the claimed instant consumed and no alert posted.
        java.util.List<Member> members = groupCandidates(context, deadline);
        if (members.isEmpty()) return;
        long trigger = members.get(0).snapshot.triggerMillis;
        String group = ReminderGroup.create();
        java.util.List<ReminderCategory> claimedCategories = new java.util.ArrayList<>();
        for (Member member : members) {
          checkDeadline(deadline);
          member.store.write(member.snapshot.claimGroup(group));
          claimedCategories.add(member.snapshot.category);
        }
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        if (manager == null) return;
        Notification.Builder builder = Build.VERSION.SDK_INT >= 26
            ? new Notification.Builder(context, CHANNEL) : new Notification.Builder(context);
        int title;
        switch (ReminderCategory.forClaimed(claimedCategories)) {
          case DAILY: title = R.string.mend_reminder_title_practice; break;
          case TRANSITION: title = R.string.mend_reminder_title_capacity; break;
          default: title = R.string.mend_reminder_title_generic; break;
        }
        builder
            .setSmallIcon(R.drawable.mend_reminder_icon)
            .setContentTitle(context.getString(title))
            .setContentText(context.getString(R.string.mend_reminder_body))
            .setCategory(Notification.CATEGORY_REMINDER)
            .setVisibility(Notification.VISIBILITY_PRIVATE)
            .setLocalOnly(true)
            .setOnlyAlertOnce(true)
            .setAutoCancel(true);
        attachLauncher(context, builder, group);
        Notification notification = builder.build();
        // Storage and platform calls may take time. Recheck expiry and permissions.
        boolean valid = true;
        for (Member member : members) {
          checkDeadline(deadline);
          if (evaluate(member.snapshot) != ReminderGate.Decision.ALLOW) valid = false;
        }
        if (!valid || !canScheduleExact(context) ||
            !"available".equals(notificationState(context))) {
          for (Member member : members) {
            ReminderSnapshotFormat.Snapshot current = member.store.read();
            member.store.write(current.withState("SUPPRESSED"));
          }
          return;
        }
        checkDeadline(deadline);
        manager.notify(NOTIFICATION_TAG + trigger, NOTIFICATION_ID, notification);
        for (Member member : members) {
          ReminderSnapshotFormat.Snapshot current = member.store.read();
          member.store.write(current.withState("POSTED"));
        }
      } catch (Exception exception) {
        // Missing keys, corrupt state and platform failures never authorize a post.
      }
    }
  }
}
