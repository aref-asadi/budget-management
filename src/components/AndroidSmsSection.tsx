import { useEffect, useState } from 'react';
import { BellRing, CheckCircle2, Smartphone, ShieldAlert } from 'lucide-react';
import {
  checkAndroidSmsPermissions,
  isAndroidNativeApp,
  requestAndroidSmsPermissions,
  triggerTestBankNotification,
  type BankSmsPermissionStatus,
} from '../services/androidSmsBridge';
import { SAMPLE_BANK_SMS } from '../utils/smsParser';

export default function AndroidSmsSection() {
  const isNative = isAndroidNativeApp();
  const [permissions, setPermissions] = useState<BankSmsPermissionStatus | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (isNative) {
      checkAndroidSmsPermissions().then(setPermissions);
    }
  }, [isNative]);

  const handleRequestPermissions = async () => {
    const status = await requestAndroidSmsPermissions();
    setPermissions(status);
    if (status?.sms === 'granted') {
      setMessage('دسترسی دریافت خودکار پیامک بانکی فعال شد.');
    } else {
      setMessage('لطفاً دسترسی پیامک و اعلان را در تنظیمات اندروید تایید کنید.');
    }
  };

  const handleTestNotification = async () => {
    await triggerTestBankNotification(SAMPLE_BANK_SMS);
    setMessage('نوتیفیکیشن آزمایشی با دو دکمه «ثبت سریع» و «بعداً مشخص می‌کنم» ارسال شد.');
  };

  const allGranted =
    permissions?.sms === 'granted' && permissions?.notifications === 'granted';

  return (
    <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
      <div className="flex items-start gap-3">
        <span className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
          <Smartphone className="w-5 h-5" />
        </span>
        <div>
          <h3 className="font-bold text-base text-slate-800">
            اپلیکیشن اندروید و دریافت خودکار پیامک بانکی
          </h3>
          <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
            در نسخه نصبی اندروید (APK)، به محض رسیدن پیامک بانکی یک اعلان تعاملی با دکمه‌های
            «ثبت سریع» و «بعداً مشخص می‌کنم» نمایش داده می‌شود.
          </p>
        </div>
      </div>

      {message && (
        <div className="text-xs px-4 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800">
          {message}
        </div>
      )}

      {isNative ? (
        <div className="space-y-3 bg-slate-50 rounded-xl p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="flex items-center gap-1.5 font-medium text-slate-700">
              {allGranted ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>دسترسی پیامک و نوتیفیکیشن فعال است</span>
                </>
              ) : (
                <>
                  <ShieldAlert className="w-4 h-4 text-amber-600" />
                  <span>برای خواندن خودکار پیامک بانک، مجوزها را فعال کنید</span>
                </>
              )}
            </span>

            <div className="flex flex-wrap items-center gap-2">
              {!allGranted && (
                <button
                  type="button"
                  onClick={handleRequestPermissions}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                >
                  فعال‌سازی مجوز پیامک و اعلان
                </button>
              )}

              <button
                type="button"
                onClick={handleTestNotification}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-medium cursor-pointer"
              >
                <BellRing className="w-3.5 h-3.5" />
                <span>ارسال اعلان آزمایشی</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-slate-50 rounded-xl p-4 space-y-2 text-xs text-slate-600 leading-relaxed">
          <p>
            شما در حال استفاده از نسخه وب (PWA) هستید. برای دریافت فایل نصبی اندروید (APK) بدون
            نیاز به Android Studio، به تب <strong>Actions</strong> در گیت‌هاب بروید و آخرین خروجی
            ورک‌فلوی <code className="font-mono">Build Android APK</code> را دانلود کنید.
          </p>
          <p className="text-[11px] text-slate-500">
            همچنین در نسخه وب می‌توانید از طریق MacroDroid یا Apple Shortcuts متن پیامک را به آدرس{' '}
            <code dir="ltr" className="font-mono bg-white px-1.5 py-0.5 rounded border border-slate-200">
              {window.location.origin}/?sms=TEXT
            </code>{' '}
            ارسال کنید.
          </p>
        </div>
      )}
    </section>
  );
}
