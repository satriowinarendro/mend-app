package dev.mend.reminders

import android.Manifest
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import expo.modules.interfaces.permissions.PermissionsResponseListener
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class MendRemindersModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("MendReminders")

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

    AsyncFunction("schedule") { reference: String, triggerMillis: Double, expiresMillis: Double ->
      val context = appContext.reactContext?.applicationContext
      if (context == null) "failed"
      else if (!isTimestamp(triggerMillis) || !isTimestamp(expiresMillis)) "invalid"
      else ReminderDelivery.schedule(context, reference, triggerMillis.toLong(), expiresMillis.toLong())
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
