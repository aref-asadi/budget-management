package ir.hesabyar.budget;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

@CapacitorPlugin(
    name = "BankSms",
    permissions = {
        @Permission(
            alias = "sms",
            strings = {
                Manifest.permission.RECEIVE_SMS,
                Manifest.permission.READ_SMS
            }
        ),
        @Permission(
            alias = "notifications",
            strings = {
                Manifest.permission.POST_NOTIFICATIONS
            }
        )
    }
)
public class BankSmsPlugin extends Plugin {
    public static final String PREFS_NAME = "hesabyar_bank_sms_prefs";
    public static final String KEY_QUEUE = "sms_queue";
    public static final String EXTRA_SMS_BODY = "hesabyar_sms_body";
    public static final String EXTRA_SMS_SENDER = "hesabyar_sms_sender";
    public static final String EXTRA_SMS_ACTION = "hesabyar_sms_action";

    private static BankSmsPlugin activeInstance;

    @Override
    public void load() {
        super.load();
        activeInstance = this;
    }

    @Override
    protected void handleOnDestroy() {
        if (activeInstance == this) {
            activeInstance = null;
        }
        super.handleOnDestroy();
    }

    public static void dispatchFromNative(Context context, String body, String sender, String action) {
        long timestamp = System.currentTimeMillis();
        if (activeInstance != null) {
            JSObject payload = new JSObject();
            payload.put("body", body);
            payload.put("sender", sender != null ? sender : "");
            payload.put("action", action != null ? action : "received");
            payload.put("timestamp", timestamp);
            activeInstance.notifyListeners("bankSmsReceived", payload, true);
        } else {
            enqueueSms(context, body, sender, action, timestamp);
        }
    }

    public static void enqueueSms(Context context, String body, String sender, String action, long timestamp) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String existing = prefs.getString(KEY_QUEUE, "[]");
        try {
            JSONArray array = new JSONArray(existing);
            JSONObject item = new JSONObject();
            item.put("body", body);
            item.put("sender", sender != null ? sender : "");
            item.put("action", action != null ? action : "received");
            item.put("timestamp", timestamp);
            array.put(item);
            prefs.edit().putString(KEY_QUEUE, array.toString()).apply();
        } catch (JSONException ignored) {
            // ignore malformed JSON
        }
    }

    public static void handleLaunchIntent(Context context, Intent intent) {
        if (intent == null) return;
        String body = intent.getStringExtra(EXTRA_SMS_BODY);
        if (body == null || body.trim().isEmpty()) return;

        String sender = intent.getStringExtra(EXTRA_SMS_SENDER);
        String action = intent.getStringExtra(EXTRA_SMS_ACTION);
        intent.removeExtra(EXTRA_SMS_BODY);
        intent.removeExtra(EXTRA_SMS_SENDER);
        intent.removeExtra(EXTRA_SMS_ACTION);

        dispatchFromNative(context, body, sender, action != null ? action : "quick_add");
    }

    @PluginMethod
    public void checkPermissions(PluginCall call) {
        JSObject result = new JSObject();
        result.put("sms", getPermissionState("sms").toString());
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            result.put("notifications", getPermissionState("notifications").toString());
        } else {
            result.put("notifications", PermissionState.GRANTED.toString());
        }
        call.resolve(result);
    }

    @PluginMethod
    public void requestAllPermissions(PluginCall call) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            requestPermissionForAliases(new String[]{"sms", "notifications"}, call, "permissionsCallback");
        } else {
            requestPermissionForAlias("sms", call, "permissionsCallback");
        }
    }

    @PermissionCallback
    private void permissionsCallback(PluginCall call) {
        checkPermissions(call);
    }

    @PluginMethod
    public void consumeQueuedSms(PluginCall call) {
        SharedPreferences prefs = getContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String raw = prefs.getString(KEY_QUEUE, "[]");
        prefs.edit().putString(KEY_QUEUE, "[]").apply();

        JSObject response = new JSObject();
        try {
            response.put("items", new JSArray(raw));
        } catch (JSONException e) {
            response.put("items", new JSArray());
        }
        call.resolve(response);
    }

    @PluginMethod
    public void simulateBankSms(PluginCall call) {
        String body = call.getString("body", "");
        String sender = call.getString("sender", "BankTest");
        if (body == null || body.trim().isEmpty()) {
            call.reject("متن پیامک خالی است");
            return;
        }
        BankSmsReceiver.showBankNotification(getContext(), body, sender);
        call.resolve();
    }
}
