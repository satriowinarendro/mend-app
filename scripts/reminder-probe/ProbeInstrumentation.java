package dev.mend.reminderprobe;

import android.app.Activity;
import android.app.AlarmManager;
import android.app.Instrumentation;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import java.lang.reflect.Constructor;
import java.lang.reflect.Field;
import java.lang.reflect.Method;

/** Installed separately for manual verification only. Never included in the app APK. */
public final class ProbeInstrumentation extends Instrumentation {
  private Bundle arguments;

  @Override public void onCreate(Bundle arguments) {
    super.onCreate(arguments);
    this.arguments = arguments == null ? new Bundle() : arguments;
    start();
  }

  private Class<?> targetClass(String name) throws ClassNotFoundException {
    return Class.forName("dev.mend.reminders." + name, true, getTargetContext().getClassLoader());
  }

  private Object delivery(String method, Class<?>[] types, Object... values) throws Exception {
    Method function = targetClass("ReminderDelivery").getDeclaredMethod(method, types);
    return function.invoke(null, values);
  }

  private String state(Context context) throws Exception {
    Class<?> storeClass = targetClass("ReminderSnapshotStore");
    Constructor<?> constructor = storeClass.getDeclaredConstructor(Context.class);
    constructor.setAccessible(true);
    Object store = constructor.newInstance(context);
    Method read = storeClass.getDeclaredMethod("read");
    read.setAccessible(true);
    Object snapshot = read.invoke(store);
    Field state = snapshot.getClass().getDeclaredField("state");
    state.setAccessible(true);
    return (String) state.get(snapshot);
  }

  private String prepare(Context context) throws Exception {
    long trigger = Long.parseLong(arguments.getString("trigger", ""));
    long expiry = Long.parseLong(arguments.getString("expiry", ""));
    long deliveryTime = Long.parseLong(arguments.getString("deliver", Long.toString(trigger)));
    if (deliveryTime < trigger || deliveryTime >= expiry) throw new IllegalArgumentException();
    if (!Boolean.TRUE.equals(delivery("createChannel", new Class<?>[] {Context.class}, context))) {
      throw new IllegalStateException();
    }
    if (!Boolean.TRUE.equals(delivery("prepare", new Class<?>[] {Context.class, long.class, long.class},
        context, trigger, expiry))) throw new IllegalStateException();
    if (deliveryTime != trigger) {
      // Replace the same inexact alarm with a deliberately delayed delivery.
      Intent intent = new Intent().setClassName(context, "dev.mend.reminders.ReminderReceiver")
          .setAction("dev.mend.reminders.WAKE");
      PendingIntent pending = PendingIntent.getBroadcast(context, 7101, intent,
          PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE);
      AlarmManager alarms = context.getSystemService(AlarmManager.class);
      if (pending == null || alarms == null) {
        delivery("cancel", new Class<?>[] {Context.class}, context);
        throw new IllegalStateException();
      }
      try {
        alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, deliveryTime, pending);
      } catch (RuntimeException exception) {
        delivery("cancel", new Class<?>[] {Context.class}, context);
        throw exception;
      }
    }
    return "ARMED";
  }

  @Override public void onStart() {
    Bundle result = new Bundle();
    try {
      Context context = getTargetContext().getApplicationContext();
      String mode = arguments.getString("mode", "status");
      String value;
      switch (mode) {
        case "prepare": value = prepare(context); break;
        case "status": value = state(context); break;
        case "cancel":
          value = Boolean.TRUE.equals(delivery("cancel", new Class<?>[] {Context.class}, context))
              ? "CLEARED" : "UNAVAILABLE";
          break;
        default: throw new IllegalArgumentException();
      }
      result.putString("stream", "STATE=" + value + "\n");
      finish(Activity.RESULT_OK, result);
    } catch (Exception exception) {
      result.putString("stream", "STATE=UNAVAILABLE (" + exception.getClass().getSimpleName() + ")\n");
      finish(Activity.RESULT_CANCELED, result);
    }
  }
}
