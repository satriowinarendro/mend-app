package dev.mend.reminders;

import android.content.BroadcastReceiver;
import android.os.SystemClock;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;

/** Bounded broadcast work. Rejected or expired work never posts an alert. */
final class ReminderWorker {
  private static final long BUDGET_MS = 6_000L;
  private static final ThreadPoolExecutor EXECUTOR = new ThreadPoolExecutor(
      1, 1, 30, TimeUnit.SECONDS, new ArrayBlockingQueue<>(16),
      task -> new Thread(task, "mend-reminder-worker"), new ThreadPoolExecutor.AbortPolicy());

  static {
    EXECUTOR.allowCoreThreadTimeOut(true);
  }

  interface Task {
    void run(long deadline);
  }

  private ReminderWorker() {}

  static void submit(BroadcastReceiver.PendingResult pending, Task task) {
    long deadline = SystemClock.elapsedRealtime() + BUDGET_MS;
    try {
      EXECUTOR.execute(() -> {
        try {
          if (SystemClock.elapsedRealtime() < deadline) task.run(deadline);
        } catch (RuntimeException ignored) {
          // Never log or deliver from an incomplete broadcast operation.
        } finally {
          pending.finish();
        }
      });
    } catch (RejectedExecutionException exception) {
      pending.finish();
    }
  }
}
