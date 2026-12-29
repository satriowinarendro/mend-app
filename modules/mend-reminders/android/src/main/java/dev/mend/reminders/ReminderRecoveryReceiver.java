package dev.mend.reminders;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Credential-protected storage only. No database access or notification posting. */
public final class ReminderRecoveryReceiver extends BroadcastReceiver {
  @Override
  public void onReceive(Context context, Intent intent) {
    if (intent == null) return;
    String action = intent.getAction();
    boolean boot = Intent.ACTION_BOOT_COMPLETED.equals(action);
    if (!boot && !Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)) return;
    Context application = context.getApplicationContext();
    ReminderWorker.submit(goAsync(), deadline -> ReminderDelivery.repairFuture(application, boot, deadline));
  }
}
