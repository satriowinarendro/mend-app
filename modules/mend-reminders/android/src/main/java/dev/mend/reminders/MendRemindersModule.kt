package dev.mend.reminders

import android.Manifest
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import expo.modules.interfaces.permissions.PermissionsResponseListener
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class MendRemindersModule : Module() {
  private val openLock = Any()
  private var pendingOpen: String? = null

  override fun definition() = ModuleDefinition {
    Name("MendReminders")
    Events("onReminderOpen")

    OnNewIntent { intent ->
      val group = ReminderGroup.fromAction(intent.action)
      if (group != null) {
        synchronized(openLock) { pendingOpen = group }
        // The event carries no token or private data. The protected app gate
        // consumes the pending intent when it is ready.
        sendEvent("onReminderOpen", Bundle())
      }
    }

    AsyncFunction("consumeOpenGroup") {
      val context = appContext.reactContext?.applicationContext
      val activity = appContext.currentActivity
      val group = synchronized(openLock) {
        val value = pendingOpen ?: ReminderGroup.fromAction(activity?.intent?.action)
        pendingOpen = null
        value
      }
      if (activity != null && group != null) {
        activity.runOnUiThread {
          if (ReminderGroup.fromAction(activity.intent?.action) == group) {
            activity.intent?.action = Intent.ACTION_MAIN
          }
        }
      }
      if (context == null || group == null) null
      else {
        val members = ReminderDelivery.resolveGroup(context, group, true)
        // Return an empty group for a stale tap so the protected app can
        // navigate to Today without opening any obsolete destination.
        mapOf("generation" to group, "members" to members)
      }
    }

    AsyncFunction("resolveOpenGroup") { generation: String ->
      val context = appContext.reactContext?.applicationContext
      if (context == null) emptyList() else ReminderDelivery.resolveGroup(context, generation, false)
    }

    AsyncFunction("getCapabilities") {
      val context = appContext.reactContext?.applicationContext
      mapOf(
        "exactAlarms" to (context != null && ReminderDelivery.canScheduleExact(context)),
        "notifications" to (context?.let { ReminderDelivery.notificationState(it) } ?: "unavailable")
      )
    }

    AsyncFunction("createChannel") {
      val context = appContext.reactContext?.applicationContext
      context != null && ReminderDelivery.createChannel(context)
    }

    // Called only after an explicit user action. Refresh capabilities after the prompt.
    AsyncFunction("requestNotifications") { promise: Promise ->
      if (Build.VERSION.SDK_INT < 33) {
        promise.resolve()
      } else {
        val permissions = appContext.permissions
        if (permissions == null) {
          promise.reject("E_NO_PERMISSIONS", "Notification permission service unavailable", null)
        } else {
          try {
            permissions.askForPermissions(
              PermissionsResponseListener { promise.resolve() },
              Manifest.permission.POST_NOTIFICATIONS
            )
          } catch (exception: Exception) {
            promise.reject("E_PERMISSION_REQUEST", "Notification permission request failed", exception)
          }
        }
      }
    }

    AsyncFunction("openExactAlarmSettings") {
      val context = appContext.reactContext?.applicationContext
      if (context == null || Build.VERSION.SDK_INT < 31) false
      else openSettings(context, Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,
        Uri.parse("package:${context.packageName}")))
    }

    AsyncFunction("openNotificationSettings") {
      val context = appContext.reactContext?.applicationContext
      if (context == null) false
      else {
        val intent = if (Build.VERSION.SDK_INT >= 26) {
          Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
            .putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
        } else {
          Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + context.packageName))
        }
        openSettings(context, intent)
      }
    }

    AsyncFunction("schedule") { reference: String, triggerMillis: Double, expiresMillis: Double, kind: String ->
      val context = appContext.reactContext?.applicationContext
      if (context == null) "failed"
      else if (!isTimestamp(triggerMillis) || !isTimestamp(expiresMillis)) "invalid"
      else ReminderDelivery.schedule(context, reference, triggerMillis.toLong(), expiresMillis.toLong(), kind)
    }

    AsyncFunction("scheduleDaily") { reference: String, triggerMillis: Double, expiresMillis: Double ->
      val context = appContext.reactContext?.applicationContext
      if (context == null) "failed"
      else if (!isTimestamp(triggerMillis) || !isTimestamp(expiresMillis)) "invalid"
      else ReminderDelivery.scheduleDaily(context, reference, triggerMillis.toLong(), expiresMillis.toLong())
    }

    AsyncFunction("cancel") { reference: String ->
      val context = appContext.reactContext?.applicationContext
      context != null && ReminderDelivery.cancel(context, reference)
    }

    AsyncFunction("cancelAll") {
      val context = appContext.reactContext?.applicationContext
      context != null && ReminderDelivery.cancelAll(context)
    }
  }

  private fun openSettings(context: Context, intent: Intent): Boolean = try {
    context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    true
  } catch (exception: RuntimeException) {
    false
  }

  private fun isTimestamp(value: Double): Boolean =
    value.isFinite() && value >= 0 && value <= 9_007_199_254_740_991.0 && value % 1.0 == 0.0
}
