import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
const androidDir = path.join(rootDir, 'android');
const javaPackageDir = path.join(
  androidDir,
  'app',
  'src',
  'main',
  'java',
  'ir',
  'hesabyar',
  'budget'
);
const manifestPath = path.join(androidDir, 'app', 'src', 'main', 'AndroidManifest.xml');
const nativeSrcDir = path.join(rootDir, 'native', 'android');

if (!fs.existsSync(androidDir)) {
  console.error('پوشه android یافت نشد. ابتدا دستور npx cap add android را اجرا کنید.');
  process.exit(1);
}

// 1. کپی فایل‌های بومی Java به پروژه اندروید
fs.mkdirSync(javaPackageDir, { recursive: true });
for (const file of ['BankSmsPlugin.java', 'BankSmsReceiver.java', 'PendingSmsActionReceiver.java']) {
  fs.copyFileSync(path.join(nativeSrcDir, file), path.join(javaPackageDir, file));
}

// 2. به‌روزرسانی MainActivity.java برای ثبت پلاگین و دریافت Intent نوتیفیکیشن
const mainActivityPath = path.join(javaPackageDir, 'MainActivity.java');
const mainActivityCode = `package ir.hesabyar.budget;

import android.content.Intent;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(BankSmsPlugin.class);
        super.onCreate(savedInstanceState);
        BankSmsPlugin.handleLaunchIntent(this, getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        BankSmsPlugin.handleLaunchIntent(this, intent);
    }
}
`;
fs.writeFileSync(mainActivityPath, mainActivityCode, 'utf8');

// 3. افزودن دسترسی‌ها و Receiverها به AndroidManifest.xml
let manifest = fs.readFileSync(manifestPath, 'utf8');

const permissionsToAdd = [
  '<uses-permission android:name="android.permission.RECEIVE_SMS" />',
  '<uses-permission android:name="android.permission.READ_SMS" />',
  '<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />',
];

for (const perm of permissionsToAdd) {
  if (!manifest.includes(perm)) {
    manifest = manifest.replace('<application', `${perm}\n    <application`);
  }
}

const receiversBlock = `
        <receiver
            android:name=".BankSmsReceiver"
            android:enabled="true"
            android:exported="true"
            android:permission="android.permission.BROADCAST_SMS">
            <intent-filter android:priority="999">
                <action android:name="android.provider.Telephony.SMS_RECEIVED" />
            </intent-filter>
        </receiver>

        <receiver
            android:name=".PendingSmsActionReceiver"
            android:enabled="true"
            android:exported="false" />
`;

if (!manifest.includes('android:name=".BankSmsReceiver"')) {
  manifest = manifest.replace('</application>', `${receiversBlock}\n    </application>`);
}

fs.writeFileSync(manifestPath, manifest, 'utf8');
console.log('پیکربندی بومی اندروید (پلاگین پیامک و نوتیفیکیشن تعاملی) با موفقیت انجام شد.');
