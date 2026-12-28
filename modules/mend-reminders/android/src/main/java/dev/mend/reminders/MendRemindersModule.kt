package dev.mend.reminders

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class MendRemindersModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("MendReminders")

    AsyncFunction("createChannel") {
      val context = appContext.reactContext?.applicationContext
      context != null && ReminderDelivery.createChannel(context)
    }

    AsyncFunction("prepare") { triggerMillis: Double, expiresMillis: Double ->
      val context = appContext.reactContext?.applicationContext
      if (context == null || !isTimestamp(triggerMillis) || !isTimestamp(expiresMillis)) {
        false
      } else {
        ReminderDelivery.prepare(context, triggerMillis.toLong(), expiresMillis.toLong())
      }
    }

    AsyncFunction("cancel") {
      val context = appContext.reactContext?.applicationContext
      context != null && ReminderDelivery.cancel(context)
    }
  }

  private fun isTimestamp(value: Double): Boolean =
    value.isFinite() && value >= 0 && value <= 9_007_199_254_740_991.0 && value % 1.0 == 0.0
}
