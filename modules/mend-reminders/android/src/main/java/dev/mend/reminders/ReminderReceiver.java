package dev.mend.reminders;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

public final class ReminderReceiver extends BroadcastReceiver {
  @Override
  public void onReceive(Context context, Intent intent) {
    if (intent == null || !ReminderDelivery.ACTION.equals(intent.getAction())) return;
    String slot = ReminderSlot.fromUri(intent.getDataString());
    if (slot == null) return;
    String token = intent.getStringExtra(ReminderDelivery.TOKEN);
    Context application = context.getApplicationContext();
    ReminderWorker.submit(goAsync(), deadline -> ReminderDelivery.receive(application, slot, token, deadline));
  }
}
