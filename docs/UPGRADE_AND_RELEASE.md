# راهنمای زیرساخت آپدیت ایمن و انتشار (UPGRADE_AND_RELEASE)

هدف این سند تضمین این است که **پس از اولین نصب، هرگز نیاز به حذف (Uninstall) و نصب مجدد اپلیکیشن نباشد** و تمام آپدیت‌های بعدی به‌صورت مستقیم روی نسخه قبلی نصب شوند و داده‌های محلی کاربر ۱۰۰٪ حفظ شوند.

---

## ۱. چرا در وضعیت قبلی آپدیت APK با خطا مواجه می‌شد؟
در ورک‌فلوی قبلی `.github/workflows/build-android-apk.yml`:
1. دستور `./gradlew assembleDebug` اجرا می‌شد که روی هر رانر جدید GitHub Actions یک **`debug.keystore` تصادفی جدید** می‌ساخت. اندروید نصب نسخه جدید با امضای متفاوت را رد می‌کند و کاربر مجبور به حذف اپ (و از دست رفتن دیتابیس محلی) می‌شود.
2. دستور `npx cap add android` هر بار `versionCode` را روی `1` و `versionName` را روی `1.0` ریست می‌کرد.

---

## ۲. راه‌حل دائمی برای آپدیت بدون حذف در اندروید

### گام ۱: ساخت یک‌باره Release Keystore (فقط یک بار برای همیشه)
روی سیستم شخصی خودتان (با نصب بودن JDK / `keytool`) این دستور را یک بار اجرا کنید:
```bash
keytool -genkey -v \
  -keystore hesabyar-release.keystore \
  -alias hesabyar \
  -keyalg RSA -keysize 2048 -validity 10000
```
- فایل `hesabyar-release.keystore` و رمزهای آن را در جای امن نگهداری کنید (**هرگز در گیت کامیت نکنید**).
- سپس فایل keystore را به Base64 تبدیل کنید:
  - در لینوکس/مک: `base64 -w 0 hesabyar-release.keystore`
  - در ویندوز (PowerShell): `[Convert]::ToBase64String([IO.File]::ReadAllBytes("hesabyar-release.keystore")) | Set-Clipboard`

### گام ۲: ثبت Secrets در مخزن اصلی (`aref-asadi/budget-management`)
در مسیر **Settings → Secrets and variables → Actions → New repository secret** در ریپوی اصلی (`aref-asadi/budget-management`) این ۴ مقدار را ثبت کنید (در صورت نیاز به تست APK امضاشده روی فورک `contrarianist/budget-management`، می‌توان دقیقاً همین ۴ مقدار را در فورک نیز ثبت کرد):
| نام Secret | مقدار |
| :--- | :--- |
| `ANDROID_KEYSTORE_BASE64` | متن Base64 فایل `hesabyar-release.keystore` |
| `ANDROID_KEYSTORE_PASSWORD` | رمز فروشگاه کلید (Keystore Password) |
| `ANDROID_KEY_ALIAS` | نام Alias (مثلاً `hesabyar`) |
| `ANDROID_KEY_PASSWORD` | رمز کلید (Key Password) |

### گام ۳: تزریق خودکار `versionCode`، `versionName` و تنظیمات امضا در `setup-android.mjs`
اسکریپت `native/android/setup-android.mjs` باید هنگام آماده‌سازی پروژه اندروید، فایل `android/app/build.gradle` را طوری پچ کند که:
1. `versionName` را از `package.json` بخواند (مثلاً `2.0.0`).
2. `versionCode` را به‌صورت صعودی تنظیم کند (مثلاً از متغیر محیطی `ANDROID_VERSION_CODE` که در GitHub Actions برابر `github.run_number` + یک عدد پایه مثل `100` تنظیم می‌شود تا همیشه از نسخه قبلی بزرگ‌تر باشد).
3. بلوک `signingConfigs.release` را از متغیرهای محیطی (`ANDROID_KEYSTORE_PATH`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`) بخواند و در `buildTypes.release` اعمال کند.

### گام ۴: تغییر ورک‌فلو به `assembleRelease`
در `.github/workflows/build-android-apk.yml`:
- اگر `ANDROID_KEYSTORE_BASE64` تعریف شده باشد:
  1. فایل keystore را از Base64 دیکد کند.
  2. با `./gradlew assembleRelease` فایل امضاشده `app-release.apk` بسازد و با نامی شامل نسخه (مثلاً `hesabyar-v2.0.0-build-12.apk`) آپلود کند.
- اگر Secretها هنوز تنظیم نشده باشند، در لاگ هشدار واضح دهد و به‌عنوان fallback بیلد debug بگیرد (با تذکر اینکه نسخه debug قابل آپدیت مستقیم بین بیلدهای مختلف CI نیست).

---

## ۳. قوانین حفظ داده‌های محلی هنگام آپدیت (Web + Android)

| لایه | قانون حفظ دیتا |
| :--- | :--- |
| **Capacitor WebView** | `appId: 'ir.hesabyar.budget'` و `server.androidScheme: 'https'` **هرگز** نباید تغییر کنند. تغییر این دو مقدار باعث تغییر Origin مرورگر داخلی و غیرقابل‌دسترس شدن IndexedDB قبلی می‌شود. |
| **Dexie.js (IndexedDB)** | نام دیتابیس همیشه `HesabYarDB` باقی می‌ماند. هر تغییر ساختار جدول یا فیلدها باید با افزایش شماره نسخه (`this.version(N)`) و نوشتن تابع `.upgrade()` انجام شود. |
| **PWA (وب/ویندوز)** | `vite-plugin-pwa` با استراتژی آپدیت خودکار فایل‌های استاتیک را جایگزین می‌کند بدون آنکه IndexedDB یا `localStorage` را پاک کند. |
| **پشتیبان محلی (JSON)** | هر فایل خروجی شامل `schemaVersion` است. قبل از تغییرات بزرگ، کاربر می‌تواند با یک کلیک فایل JSON بگیرد و در هر دستگاه یا نسخه جدیدتر بازیابی کند. |

---

## ۴. چک‌لیست انتشار نسخه جدید (Release Checklist)
1. انجام تغییرات و تست محلی (`npm run build`) در فورک `contrarianist/budget-management` و مرج در `contrarianist/budget-management:main`.
2. بازبینی نهایی (Code Review) و ایجاد Pull Request از `contrarianist:main` به ریپوی اصلی `aref-asadi/budget-management:main`.
3. در صورت تغییر اسکیمای دیتابیس، اطمینان از وجود `this.version(N)` جدید + `.upgrade()` در `src/db/database.ts` و افزایش نسخه در `package.json`.
4. مرج شدن PR در `aref-asadi/budget-management:main` و اجرای ورک‌فلوی `Build Android APK` در ریپوی اصلی.
5. دانلود فایل `app-release.apk` از Artifacts و نصب مستقیم روی گوشی (آپدیت بدون نیاز به Uninstall).
