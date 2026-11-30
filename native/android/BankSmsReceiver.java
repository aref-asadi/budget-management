package ir.hesabyar.budget;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.provider.Telephony;
import android.telephony.SmsMessage;

import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;

public class BankSmsReceiver extends BroadcastReceiver {
    public static final String CHANNEL_ID = "hesabyar_bank_sms_channel";
    private static final String[] BANK_KEYWORDS = new String[]{
        "برداشت", "واریز", "واريز", "مانده", "موجودی", "موجودي",
        "ریال", "ريال", "تومان", "بانک", "بانك", "کارت", "كارت",
        "خرید", "خريد", "انتقال", "بلو", "ویپاد"
    };

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null || !Telephony.Sms.Intents.SMS_RECEIVED_ACTION.equals(intent.getAction())) {
            return;
        }

        SmsMessage[] messages = Telephony.Sms.Intents.getMessagesFromIntent(intent);
        if (messages == null || messages.length == 0) {
            return;
        }

        StringBuilder fullBody = new StringBuilder();
        String sender = messages[0].getDisplayOriginatingAddress();
        for (SmsMessage msg : messages) {
            if (msg.getMessageBody() != null) {
                fullBody.append(msg.getMessageBody());
            }
        }

        String body = fullBody.toString().trim();
        if (!isLikelyBankSms(body)) {
            return;
        }

        showBankNotification(context, body, sender);
    }

    private boolean isLikelyBankSms(String body) {
        if (body == null || body.isEmpty()) return false;
        int matchCount = 0;
        for (String kw : BANK_KEYWORDS) {
            if (body.contains(kw)) {
                matchCount++;
                if (matchCount >= 2) return true;
            }
        }
        return false;
    }

    public static void showBankNotification(Context context, String body, String sender) {
        ensureNotificationChannel(context);

        int notificationId = (int) (System.currentTimeMillis() & 0x7fffffff);

        // دکمه ۱: ثبت سریع (باز کردن مستقیم فرم ثبت با متن پیامک)
        Intent quickAddIntent = new Intent(context, MainActivity.class);
        quickAddIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        quickAddIntent.putExtra(BankSmsPlugin.EXTRA_SMS_BODY, body);
        quickAddIntent.putExtra(BankSmsPlugin.EXTRA_SMS_SENDER, sender);
        quickAddIntent.putExtra(BankSmsPlugin.EXTRA_SMS_ACTION, "quick_add");

        PendingIntent quickAddPendingIntent = PendingIntent.getActivity(
            context,
            notificationId,
            quickAddIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        // دکمه ۲: بعداً مشخص می‌کنم (ذخیره بی‌صدا در صندوق معلق‌ها)
        Intent deferIntent = new Intent(context, PendingSmsActionReceiver.class);
        deferIntent.setAction(PendingSmsActionReceiver.ACTION_SAVE_PENDING);
        deferIntent.putExtra(BankSmsPlugin.EXTRA_SMS_BODY, body);
        deferIntent.putExtra(BankSmsPlugin.EXTRA_SMS_SENDER, sender);
        deferIntent.putExtra(PendingSmsActionReceiver.EXTRA_NOTIFICATION_ID, notificationId);

        PendingIntent deferPendingIntent = PendingIntent.getBroadcast(
            context,
            notificationId + 1,
            deferIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        String preview = body.length() > 140 ? body.substring(0, 140) + "..." : body;

        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(context.getApplicationInfo().icon)
            .setContentTitle("تراکنش بانکی جدید در حساب‌یار")
            .setContentText(preview)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .setContentIntent(quickAddPendingIntent)
            .addAction(0, "ثبت سریع", quickAddPendingIntent)
            .addAction(0, "بعداً مشخص می‌کنم", deferPendingIntent);

        try {
            NotificationManagerCompat.from(context).notify(notificationId, builder.build());
        } catch (SecurityException ignored) {
            // کاربر هنوز دسترسی نوتیفیکیشن را نداده است
        }
    }

    private static void ensureNotificationChannel(Context context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID,
                "تراکنش‌های بانکی",
                NotificationManager.IMPORTANCE_HIGH
            );
            channel.setDescription("اعلان هوشمند هنگام دریافت پیامک‌های بانکی برای ثبت سریع یا ذخیره در معلق‌ها");
            NotificationManager manager = context.getSystemService(NotificationManager.class);
            if (manager != null) {
                manager.createNotificationChannel(channel);
            }
        }
    }
}
