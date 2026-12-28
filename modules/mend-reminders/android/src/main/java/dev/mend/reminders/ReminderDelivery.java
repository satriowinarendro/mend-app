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
  private static final Object LOCK = new Object();

  private ReminderDelivery() {}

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

  // Invalidate the snapshot before canceling the platform alarm. A queued old
  // broadcast cannot claim a canceled or replacement generation's token.
  private static boolean cancelSlot(Context context, String slot) {
    boolean cleared = true;
    ReminderSnapshotStore store = new ReminderSnapshotStore(context, slot);
    try {
      ReminderSnapshotStore.Snapshot previous = store.readIfPresent();
      if (previous != null && previous.consumedTriggers.length > 0) {
        if (!"CANCELLED".equals(previous.state)) store.write(previous.withState("CANCELLED"));
      } else {
        store.clear();
      }
    } catch (Exception exception) {
      cleared = false;
      // If writing an invalidation failed, erase the key to suppress queued delivery.
      try { store.clear(); } catch (Exception ignored) {}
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
      for (String slot : ReminderSnapshotStore.slots(context)) {
        if (slot.equals(excluded)) continue;
        ReminderSnapshotStore.Snapshot other = new ReminderSnapshotStore(context, slot).readIfPresent();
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

  private static void attachLauncher(Context context, Notification.Builder builder) {
    try {
      Intent launch = context.getPackageManager().getLaunchIntentForPackage(context.getPackageName());
      if (launch == null) return;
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
      ReminderSnapshotStore.Snapshot previous;
      try {
        previous = new ReminderSnapshotStore(context, slot).readIfPresent();
      } catch (Exception exception) {
        previous = null;
      }
      boolean cleared = cancelSlot(context, slot);
      if (cleared && previous != null) dismissGroupIfAlone(context, previous.triggerMillis, slot);
      return cleared;
    }
  }

  public static boolean cancelAll(Context context) {
    synchronized (LOCK) {
      boolean cleared = true;
      try {
        for (String slot : ReminderSnapshotStore.slots(context)) {
          if (!cancelSlot(context, slot)) cleared = false;
        }
      } catch (Exception exception) {
        cleared = false;
      }
      dismissAllGroups(context);
      return cleared;
    }
  }

  public static String schedule(Context context, String reference, long triggerMillis, long expiresMillis) {
    String slot = ReminderSlot.fromReference(reference);
    if (slot == null) return "invalid";
    synchronized (LOCK) {
      ReminderSnapshotStore store = new ReminderSnapshotStore(context, slot);
      ReminderSnapshotStore.Snapshot previous;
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
          armPlatform(context, slot, previous.token, triggerMillis);
          return "scheduled";
        } catch (RuntimeException exception) {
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
      if (ReminderHistory.contains(consumed, triggerMillis)) return "consumed";
      if (consumed.length >= ReminderHistory.MAX_CONSUMED) return "failed";
      long wall = System.currentTimeMillis();
      long elapsed = SystemClock.elapsedRealtime();
      String zone = TimeZone.getDefault().getID();
      if (triggerMillis <= wall || expiresMillis <= triggerMillis ||
          expiresMillis - triggerMillis > MAX_VALIDITY) return "invalid";
      if (!canScheduleExact(context)) return "exact_alarm_required";
      if (!"available".equals(notificationState(context))) return "notifications_required";
      String token = UUID.randomUUID().toString();
      ReminderSnapshotStore.Snapshot snapshot = new ReminderSnapshotStore.Snapshot(
          token, "ARMED", triggerMillis, expiresMillis, zone, wall, elapsed, consumed);
      try {
        store.write(snapshot);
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

  private static ReminderGate.Decision evaluate(ReminderSnapshotStore.Snapshot snapshot) {
    return ReminderGate.evaluate(snapshot.triggerMillis, snapshot.expiresMillis, snapshot.zoneId,
        snapshot.wallMillis, snapshot.elapsedMillis, System.currentTimeMillis(),
        SystemClock.elapsedRealtime(), TimeZone.getDefault().getID());
  }

  private static void retryEarly(Context context, String slot, ReminderSnapshotStore store,
      ReminderSnapshotStore.Snapshot snapshot) throws Exception {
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

  static void receive(Context context, String slot, String token) {
    if (!ReminderSlot.validId(slot)) return;
    synchronized (LOCK) {
      ReminderSnapshotStore store = new ReminderSnapshotStore(context, slot);
      try {
        ReminderSnapshotStore.Snapshot snapshot = store.read();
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
        // Persist the claim before calling the notification service.
        ReminderSnapshotStore.Snapshot claimed = snapshot.consume("CLAIMED");
        store.write(claimed);
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        if (manager == null) return;
        Notification.Builder builder = Build.VERSION.SDK_INT >= 26
            ? new Notification.Builder(context, CHANNEL) : new Notification.Builder(context);
        builder
            .setSmallIcon(R.drawable.mend_reminder_icon)
            .setContentTitle("Mend")
            .setContentText("You have a reminder.")
            .setCategory(Notification.CATEGORY_REMINDER)
            .setVisibility(Notification.VISIBILITY_PRIVATE)
            .setLocalOnly(true)
            .setOnlyAlertOnce(true)
            .setAutoCancel(true);
        attachLauncher(context, builder);
        Notification notification = builder.build();
        // Storage and platform calls may take time. Recheck expiry and permissions.
        if (evaluate(snapshot) != ReminderGate.Decision.ALLOW || !canScheduleExact(context) ||
            !"available".equals(notificationState(context))) {
          store.write(claimed.withState("SUPPRESSED"));
          return;
        }
        manager.notify(NOTIFICATION_TAG + snapshot.triggerMillis, NOTIFICATION_ID, notification);
        store.write(claimed.withState("POSTED"));
      } catch (Exception exception) {
        // Missing keys, corrupt state and platform failures never authorize a post.
      }
    }
  }
}
