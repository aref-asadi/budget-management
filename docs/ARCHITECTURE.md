# معماری فنی پروژه حساب‌یار (ARCHITECTURE)

این سند ساختار فنی، پشته نرم‌افزاری، مدل داده و نقشه دقیق فایل‌های ریپازیتوری `contrarianist/budget-management` را برای گذار به **نسخه ۲.۰ (ساده، آفلاین و قابل آپدیت مداوم)** تشریح می‌کند.

---

## ۱. پشته فناوری (Tech Stack)
| لایه | فناوری | توضیح |
| :--- | :--- | :--- |
| رابط کاربری | React 19 + TypeScript 5.7 | کامپوننت‌های تابعی، تایپ‌سیف (`strict: true`) |
| استایل‌دهی | Tailwind CSS 4 (`@tailwindcss/vite`) | راست‌چین (RTL)، فونت `Vazirmatn` |
| باندلر و PWA | Vite 6 + `vite-plugin-pwa` | کارکرد ۱۰۰٪ آفلاین روی وب و ویندوز |
| دیتابیس محلی | Dexie.js 4 + `dexie-react-hooks` | ذخیره پایدار در IndexedDB با نام `HesabYarDB` |
| نمودارها | Recharts | نمودارهای واکنش‌گرا در داشبورد یکپارچه |
| آیکون‌ها | Lucide React | آیکون‌های خوانا در کنار برچسب متنی فارسی |
| اندروید بومی | Capacitor 6 + Java (`native/android/`) | خروجی APK + پل دریافت پیامک بانکی اندروید |
| CI/CD | GitHub Actions (`.github/workflows/build-android-apk.yml`) | بیلد خودکار APK امضاشده برای آپدیت مستقیم |

---

## ۲. نقشه فایل‌ها: وضعیت فعلی و هدف نسخه ۲.۰

### الف) فایل‌ها و پوشه‌هایی که باید **حذف** شوند
این فایل‌ها مربوط به همگام‌سازی ابری (Supabase)، مدیریت حساب‌های متعدد و انتخاب ساعت هستند و در نسخه ۲.۰ حذف می‌شوند:
- `src/components/AccountsView.tsx` (حذف مدیریت حساب‌ها)
- `src/components/CloudSyncSection.tsx` (حذف رابط کاربری ابری و گروه خانوادگی)
- `src/components/DateTimePicker.tsx` (حذف انتخاب ساعت تراکنش)
- `src/services/supabaseClient.ts` (حذف کلاینت Supabase)
- `src/services/syncEngine.ts` (حذف موتور همگام‌سازی ابری)
- `supabase/schema.sql` و پوشه `supabase/`
- `.env.example` (دیگر نیازی به کلیدهای Supabase نیست)
- حذف پکیج `@supabase/supabase-js` از `package.json`

### ب) فایل‌های هسته‌ای که **بازطراحی / ساده‌سازی** می‌شوند
- `src/types/finance.ts` — مدل داده ساده نسخه ۲.۰ (دو حساب ثابت، دو نوع تراکنش، بدون `note`، `toAccountId` و `syncStatus`).
- `src/db/database.ts` — ارتقای `HesabYarDB` به `version(2)` با مهاجرت خودکار (`upgrade`)، حذف جدول یا CRUD حساب‌های پویا و استفاده از حساب‌های ثابت `current` / `savings`.
- `src/App.tsx` — ناوبری ساده و کم‌شلوغی (داشبورد و گزارش‌ها، تقویم و ثبت سریع، معلق‌ها در صورت وجود پیامک، تنظیمات)، حذف کامل منطق `syncEngine`، `invite` و تب `accounts`.
- `src/components/TransactionForm.tsx` — فرم کوچک، جمع‌وجور و خوانا (بدون ساعت، بدون توضیحات اضافی، بدون انتقال بین حساب‌ها، با انتخاب دکمه‌ای `درآمد/هزینه` و `جاری/پس‌انداز`).
- `src/components/CalendarTransactionsView.tsx` — بازطراحی به تقویم ماهانه شبیه گوگل کلندر + پنل روز انتخاب‌شده با **ورود سریع لیستی/اکسلی** (ثبت چند تراکنش پیاپی در یک روز).
- `src/components/ReportsView.tsx` — صفحه واحد داشبورد و تحلیل (شکسته‌شده به زیرکامپوننت‌های خوانا در صورت نیاز) شامل:
  - نوار فیلتر جامع (بازه تاریخ، حساب، نوع، دسته‌بندی، جستجو در شرح)
  - کارت‌های خلاصه و نمودارهای کاربردی و ساده
  - جدول/لیست کامل تراکنش‌های فیلترشده با **سطر جمع انتهایی پویا** (مجموع درآمد، مجموع هزینه، خالص)
- `src/components/SettingsView.tsx` — حذف تب همگام‌سازی ابری (`sync`) و ساده‌سازی به: دسته‌بندی‌ها، تنظیمات نمایش (فونت/ارز/تقویم/حالت محرمانه)، پشتیبان‌گیری و (در اندروید) تنظیمات پیامک بانکی.
- `src/utils/backup.ts` و `src/components/BackupSection.tsx` — پشتیبان‌گیری JSON (با `schemaVersion: 2`) و خروجی CSV + بازیابی سازگار با بکاپ‌های نسخه ۱ و ۲.

### پ) فایل‌هایی که **حفظ** می‌شوند (با تطبیق جزئی با مدل داده جدید)
- `src/components/DateOnlyPicker.tsx` — انتخابگر تاریخ شمسی/میلادی (بدون ساعت).
- `src/components/CategoriesView.tsx` — مدیریت دسته‌بندی‌ها و سقف بودجه ماهانه.
- `src/components/InboxView.tsx` و `src/components/AndroidSmsSection.tsx` — صندوق تراکنش‌های معلق پیامک بانکی (حساب پیش‌فرض روی `current` تنظیم می‌شود).
- `src/services/androidSmsBridge.ts` و `src/utils/smsParser.ts` — مفسر پیامک بانکی و پل اندروید.
- `src/utils/format.ts` و `src/utils/jalali.ts` — ابزارهای فرمت فارسی، تبدیل ریال/تومان و محاسبات تقویم شمسی.
- `native/android/*` (`BankSmsPlugin.java`, `BankSmsReceiver.java`, `PendingSmsActionReceiver.java`, `setup-android.mjs`) — با ارتقای `setup-android.mjs` برای مدیریت نسخه و امضای APK.

---

## ۳. مدل داده نسخه ۲.۰ (`src/types/finance.ts`)

### حساب‌های ثابت (Fixed Accounts)
```ts
export type FixedAccountId = 'current' | 'savings';

export const FIXED_ACCOUNTS: Record<FixedAccountId, { id: FixedAccountId; label: string; color: string }> = {
  current: { id: 'current', label: 'حساب جاری', color: '#10b981' },
  savings: { id: 'savings', label: 'حساب پس‌انداز', color: '#0ea5e9' },
};
```

### تراکنش (`Transaction`)
```ts
export type TransactionType = 'expense' | 'income';
export type TransactionStatus = 'completed' | 'pending';

export interface Transaction {
  id: string;
  type: TransactionType;       // فقط هزینه یا درآمد
  status: TransactionStatus;   // تکمیل‌شده یا معلق (پیامک)
  amount: number;              // ذخیره داخلی بر حسب تومان
  date: string;                // فقط تاریخ به فرمت 'YYYY-MM-DD' (بدون ساعت)
  accountId: FixedAccountId;   // فقط 'current' یا 'savings'
  categoryId?: string;
  description: string;         // شرح کوتاه (مثلاً: نانوایی، قبض برق)
  rawSms?: string;             // فقط برای تراکنش‌های ورودی از پیامک
  createdAt: string;           // ISO timestamp برای ترتیب ثبت در یک روز
  updatedAt: string;           // ISO timestamp
}
```

### دسته‌بندی (`Category`) و تاریخچه ساجست (`ItemHistory`)
- `Category`: بدون `syncStatus`؛ شامل `id`, `name`, `type ('expense' | 'income')`, `color`, `monthlyBudget?`, `isDefault`, `createdAt`, `updatedAt`.
- `ItemHistory`: برای تکمیل خودکار سریع شرح و پیشنهاد خودکار دسته‌بندی در ورود اکسلی و فرم سریع حفظ می‌شود.

---

## ۴. استراتژی دیتابیس محلی و مهاجرت (`src/db/database.ts`)

برای اینکه داده‌های موجود در دستگاه هرگز با آپدیت از بین نروند:
1. تعریف `this.version(1)` دقیقاً مطابق نسخه قبلی حفظ می‌شود.
2. `this.version(2)` اضافه می‌شود:
   ```ts
   this.version(2)
     .stores({
       accounts: null, // حذف جدول حساب‌های قدیمی پس از مهاجرت
       categories: 'id, type, name',
       transactions: 'id, type, status, date, accountId, categoryId, createdAt',
       itemHistory: 'id, &normalizedTitle, usageCount, lastUsedAt',
       accountOpeningBalances: 'id', // موجودی اولیه دو حساب ثابت برای حفظ موجودی قدیمی
     })
     .upgrade(async (tx) => {
       // ۱. خواندن نوع حساب‌های قدیمی برای نگاشت دقیق به current / savings
       // ۲. تبدیل تاریخ‌های ISO قدیمی (YYYY-MM-DDTHH:mm:ssZ) به 'YYYY-MM-DD'
       // ۳. تبدیل انتقال‌های بین دو حساب ثابت به هزینه/درآمد متناظر؛ انتقال داخل یک حساب ادغام‌شده خنثی است
       // ۴. حذف فیلدهای منسوخ‌شده (note, syncStatus, toAccountId)
     });
   ```
   موجودی اولیه حساب‌های قدیمی در `accountOpeningBalances` نگهداری می‌شود تا پس از حذف جدول حساب‌های پویا، موجودی خالص حساب‌های جاری و پس‌انداز حفظ شود.
3. از نسخه ۲ به بعد، هر تغییر در اسکیما باید صرفاً با اضافه کردن `this.version(3)` و بالاتر انجام شود.

---

## ۵. جریان داده (Data Flow)
```
User UI (ReportsView / CalendarTransactionsView / TransactionForm)
        │
        ▼
  src/db/database.ts (Dexie CRUD + Queries)
        │
        ▼
  IndexedDB ("HesabYarDB") ◄──► src/utils/backup.ts (JSON/CSV Export & Import)
        ▲
        │ (فقط در اندروید)
  native/android/BankSmsReceiver ──► androidSmsBridge.ts ──► InboxView
```
- واکنش‌گرایی UI از طریق `useLiveQuery` (`dexie-react-hooks`) انجام می‌شود؛ بنابراین هر ثبت یا ویرایش در تقویم، بلافاصله در داشبورد، نمودارها و سطر جمع انتهایی منعکس می‌شود.
