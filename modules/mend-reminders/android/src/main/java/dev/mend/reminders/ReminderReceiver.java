package dev.mend.reminders;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

public final class ReminderReceiver extends BroadcastReceiver {
  @Override
  public void onReceive(Context context, Intent intent) {
    if (intent == null || !ReminderDelivery.ACTION.equals(intent.getAction())) return;
    ReminderDelivery.receive(context.getApplicationContext(), intent.getStringExtra(ReminderDelivery.TOKEN));
  }
}
