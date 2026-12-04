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

  if (!isNative) {
    return null;
  }

  const handleRequestPermissions = async () => {
    const status = await requestAndroidSmsPermissions();
    setPermissions(status);
    if (status?.sms === 'granted') {
      setMessage('دسترسی دریافت خودکار پیامک بانکی فعال شد.');
    } else {
      setMessage('لطفاً دسترسی پیامک و اعلان را در تنظیمات گوشی تایید کنید.');
    }
  };

  const handleTestNotification = async () => {
    await triggerTestBankNotification(SAMPLE_BANK_SMS);
    setMessage('اعلان آزمایشی با گزینه‌های «ثبت سریع» و «بعداً مشخص می‌کنم» ارسال شد.');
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
          <h3 className="font-bold text-base text-slate-800">دریافت خودکار پیامک بانکی</h3>
          <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
            با فعال کردن این دسترسی، هنگام دریافت پیامک بانکی یک اعلان فوری برای ثبت سریع یا ذخیره
            در معلق‌ها نمایش داده می‌شود.
          </p>
        </div>
      </div>

      {message && (
        <div className="text-xs px-4 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800">
          {message}
        </div>
      )}

      <div className="space-y-3 bg-slate-50 rounded-xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="flex items-center gap-1.5 font-medium text-slate-700">
            {allGranted ? (
              <>
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>دسترسی پیامک و اعلان فعال است</span>
              </>
            ) : (
              <>
                <ShieldAlert className="w-4 h-4 text-amber-600" />
                <span>برای خواندن خودکار پیامک بانکی، مجوزها را فعال کنید</span>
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
                فعال‌سازی دسترسی
              </button>
            )}

            <button
              type="button"
              onClick={handleTestNotification}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-medium cursor-pointer"
            >
              <BellRing className="w-3.5 h-3.5" />
              <span>تست اعلان</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
