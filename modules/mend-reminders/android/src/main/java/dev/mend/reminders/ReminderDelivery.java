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
import android.os.Build;
import android.os.SystemClock;
import java.util.TimeZone;
import java.util.UUID;

/**
 * Single-slot feasibility adapter. The app and receiver share one process and lock.
 * Domain scheduling and permission UI are intentionally outside this adapter.
 */
public final class ReminderDelivery {
  static final String ACTION = "dev.mend.reminders.WAKE";
  static final String TOKEN = "token";
  private static final String CHANNEL = "mend-reminders";
  private static final int ALARM_REQUEST = 7101;
  private static final int NOTIFICATION_ID = 7102;
  private static final int QUIET_START = 22 * 60;
  private static final int QUIET_END = 7 * 60;
  private static final long MAX_VALIDITY = 60 * 60 * 1000L;
  private static final Object LOCK = new Object();

  private ReminderDelivery() {}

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

  private static boolean canNotify(Context context) {
    try {
      if (Build.VERSION.SDK_INT >= 33 &&
          context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
        return false;
      }
      NotificationManager manager = context.getSystemService(NotificationManager.class);
      if (manager == null || !manager.areNotificationsEnabled()) return false;
      if (Build.VERSION.SDK_INT >= 26) {
        NotificationChannel channel = manager.getNotificationChannel(CHANNEL);
        return channel != null && channel.getImportance() != NotificationManager.IMPORTANCE_NONE;
      }
      return true;
    } catch (RuntimeException exception) {
      return false;
    }
  }

  private static Intent wakeIntent(Context context) {
    return new Intent(context, ReminderReceiver.class).setAction(ACTION);
  }

  private static void cancelPlatform(Context context) {
    AlarmManager alarms = context.getSystemService(AlarmManager.class);
    PendingIntent pending = PendingIntent.getBroadcast(context, ALARM_REQUEST, wakeIntent(context),
        PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE);
    if (pending != null) {
      if (alarms != null) alarms.cancel(pending);
      pending.cancel();
    }
    NotificationManager notifications = context.getSystemService(NotificationManager.class);
    if (notifications != null) notifications.cancel(NOTIFICATION_ID);
  }

  public static boolean cancel(Context context) {
    synchronized (LOCK) {
      boolean cleared = false;
      try {
        new ReminderSnapshotStore(context).clear();
        cleared = true;
      } catch (Exception exception) {
        // A failed clear must be surfaced even when the OS cancellation succeeds.
      } finally {
        try {
          cancelPlatform(context);
        } catch (RuntimeException exception) {
          cleared = false;
        }
      }
      return cleared;
    }
  }

  public static boolean prepare(Context context, long triggerMillis, long expiresMillis) {
    synchronized (LOCK) {
      long wall = System.currentTimeMillis();
      long elapsed = SystemClock.elapsedRealtime();
      String zone = TimeZone.getDefault().getID();
      if (triggerMillis <= wall || expiresMillis <= triggerMillis ||
          expiresMillis - triggerMillis > MAX_VALIDITY || !canNotify(context)) return false;
      if (ReminderGate.evaluate(triggerMillis, expiresMillis, zone, QUIET_START, QUIET_END,
          triggerMillis, 0, triggerMillis, 0, zone) != ReminderGate.Decision.ALLOW) return false;
      if (!cancel(context)) return false;
      ReminderSnapshotStore store = new ReminderSnapshotStore(context);
      String token = UUID.randomUUID().toString();
      ReminderSnapshotStore.Snapshot snapshot = new ReminderSnapshotStore.Snapshot(
          token, "ARMED", triggerMillis, expiresMillis, zone, wall, elapsed);
      try {
        AlarmManager alarms = context.getSystemService(AlarmManager.class);
        if (alarms == null) return false;
        store.write(snapshot);
        if (System.currentTimeMillis() >= triggerMillis) {
          cancel(context);
          return false;
        }
        PendingIntent pending = PendingIntent.getBroadcast(context, ALARM_REQUEST,
            wakeIntent(context).putExtra(TOKEN, token),
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        // Inexact and subject to Android power management. No exact alarm permission.
        alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerMillis, pending);
        return true;
      } catch (Exception exception) {
        cancel(context);
        return false;
      }
    }
  }

  private static ReminderGate.Decision evaluate(ReminderSnapshotStore.Snapshot snapshot) {
    return ReminderGate.evaluate(
        snapshot.triggerMillis, snapshot.expiresMillis, snapshot.zoneId, QUIET_START, QUIET_END,
        snapshot.wallMillis, snapshot.elapsedMillis, System.currentTimeMillis(),
        SystemClock.elapsedRealtime(), TimeZone.getDefault().getID());
  }

  static void receive(Context context, String token) {
    synchronized (LOCK) {
      ReminderSnapshotStore store = new ReminderSnapshotStore(context);
      try {
        ReminderSnapshotStore.Snapshot snapshot = store.read();
        if (!ReminderGate.canClaim(snapshot.token, token, snapshot.state)) return;
        ReminderGate.Decision decision = evaluate(snapshot);
        if (decision == ReminderGate.Decision.EARLY) return;
        if (decision != ReminderGate.Decision.ALLOW || !canNotify(context)) {
          store.write(snapshot.withState("SUPPRESSED"));
          return;
        }
        // Persist and verify the claim before calling the notification service.
        store.write(snapshot.withState("CLAIMED"));
        if (!canNotify(context)) return;
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        if (manager == null) return;
        Notification.Builder builder = Build.VERSION.SDK_INT >= 26
            ? new Notification.Builder(context, CHANNEL) : new Notification.Builder(context);
        Notification notification = builder
            .setSmallIcon(R.drawable.mend_reminder_icon)
            .setContentTitle("Mend")
            .setContentText("You have a reminder.")
            .setVisibility(Notification.VISIBILITY_PRIVATE)
            .setLocalOnly(true)
            .setAutoCancel(true)
            .build();
        // A slow storage or platform call can cross a quiet or expiry boundary.
        if (evaluate(snapshot) != ReminderGate.Decision.ALLOW || !canNotify(context)) {
          store.write(snapshot.withState("SUPPRESSED"));
          return;
        }
        manager.notify(NOTIFICATION_ID, notification);
        store.write(snapshot.withState("POSTED"));
      } catch (Exception exception) {
        // Missing keys, corrupt state and platform failures must never authorize a post.
        // A persisted claim remains consumed if posting or the final write fails.
      }
    }
  }
}
