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
const gradlePath = path.join(androidDir, 'app', 'build.gradle');
const nativeSrcDir = path.join(rootDir, 'native', 'android');
const packageJson = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));

const requestedVersionCode = process.env.ANDROID_VERSION_CODE ?? '200';
const versionCode = /^\d+$/.test(requestedVersionCode) && Number(requestedVersionCode) > 0
  ? Number(requestedVersionCode)
  : 200;
if (versionCode !== Number(requestedVersionCode)) {
  console.warn('ANDROID_VERSION_CODE معتبر نیست؛ مقدار پیش‌فرض 200 استفاده می‌شود.');
}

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

let gradle = fs.readFileSync(gradlePath, 'utf8');
const originalGradle = gradle;
const hasVersionName = /versionName\s+(['"])[^'"]*\1/.test(gradle);
gradle = gradle.replace(/versionCode\s+\d+/, `versionCode ${versionCode}`);
gradle = gradle.replace(/versionName\s+(['"])[^'"]*\1/, `versionName "${packageJson.version}"`);
if (!/versionCode\s+\d+/.test(gradle) || !hasVersionName || !packageJson.version) {
  throw new Error('تنظیم نسخه در android/app/build.gradle یا package.json پیدا نشد.');
}

const signingValues = [
  process.env.ANDROID_KEYSTORE_PATH,
  process.env.ANDROID_KEYSTORE_PASSWORD,
  process.env.ANDROID_KEY_ALIAS,
  process.env.ANDROID_KEY_PASSWORD,
];
if (signingValues.every(Boolean)) {
  if (!gradle.includes('signingConfigs.release')) {
    const signingConfig = `
    signingConfigs {
        release {
            storeFile file(System.getenv("ANDROID_KEYSTORE_PATH"))
            storePassword System.getenv("ANDROID_KEYSTORE_PASSWORD")
            keyAlias System.getenv("ANDROID_KEY_ALIAS")
            keyPassword System.getenv("ANDROID_KEY_PASSWORD")
        }
    }
`;
    gradle = gradle.replace(/(android\s*\{)/, `$1${signingConfig}`);
  }
  if (!/signingConfig\s+signingConfigs\.release/.test(gradle)) {
    gradle = gradle.replace(
      /(buildTypes\s*\{\s*release\s*\{)/,
      '$1\n            signingConfig signingConfigs.release'
    );
  }
  if (!/signingConfig\s+signingConfigs\.release/.test(gradle)) {
    throw new Error('بخش buildTypes.release برای پیکربندی امضای APK پیدا نشد.');
  }
} else {
  console.warn('کلید امضای انتشار تنظیم نشده است؛ فقط بیلد Debug قابل نصب روی بیلدهای دیگر نیست.');
}

if (gradle !== originalGradle) fs.writeFileSync(gradlePath, gradle, 'utf8');
console.log(`پیکربندی اندروید انجام شد (نسخه ${packageJson.version}، کد ${versionCode}).`);
