package ir.hesabyar.budget;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

import androidx.core.app.NotificationManagerCompat;

public class PendingSmsActionReceiver extends BroadcastReceiver {
    public static final String ACTION_SAVE_PENDING = "ir.hesabyar.budget.ACTION_SAVE_PENDING";
    public static final String EXTRA_NOTIFICATION_ID = "hesabyar_notification_id";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null || !ACTION_SAVE_PENDING.equals(intent.getAction())) {
            return;
        }

        int notificationId = intent.getIntExtra(EXTRA_NOTIFICATION_ID, -1);
        if (notificationId != -1) {
            NotificationManagerCompat.from(context).cancel(notificationId);
        }

        String body = intent.getStringExtra(BankSmsPlugin.EXTRA_SMS_BODY);
        String sender = intent.getStringExtra(BankSmsPlugin.EXTRA_SMS_SENDER);

        if (body != null && !body.trim().isEmpty()) {
            BankSmsPlugin.dispatchFromNative(context, body, sender, "pending");
        }
    }
}
