# معماری فنی پروژه حساب‌یار (ARCHITECTURE)

این سند ساختار فنی، پشته نرم‌افزاری، مدل داده و نقشه دقیق فایل‌های ریپازیتوری `contrarianist/budget-management` را برای **نسخه ۲.۱ (ساده، آفلاین، یکپارچه و قابل آپدیت مداوم)** تشریح می‌کند.

---

## ۱. پشته فناوری (Tech Stack)
| لایه | فناوری | توضیح |
| :--- | :--- | :--- |
| رابط کاربری | React 19 + TypeScript 5.7 | کامپوننت‌های تابعی، تایپ‌سیف (`strict: true`) |
| استایل‌دهی | Tailwind CSS 4 (`@tailwindcss/vite`) | راست‌چین (RTL)، فونت `Vazirmatn` |
| باندلر و PWA | Vite 6 + `vite-plugin-pwa` | کارکرد ۱۰۰٪ آفلاین روی وب و ویندوز |
| دیتابیس محلی | Dexie.js 4 + `dexie-react-hooks` | ذخیره پایدار در IndexedDB با نام `HesabYarDB` |
| نمودارها | Recharts | نمودارهای واکنش‌گرا با فرمت فشرده ارقام بزرگ |
| آیکون‌ها | Lucide React | آیکون‌های خوانا در کنار برچسب فارسی |
| اندروید بومی | Capacitor 6 + Java (`native/android/`) | خروجی APK + پل دریافت پیامک بانکی اندروید |
| CI/CD | GitHub Actions (`.github/workflows/build-android-apk.yml`) | بیلد خودکار APK امضاشده برای آپدیت مستقیم |

---

## ۲. نقشه فایل‌های فعال در نسخه ۲.۱

### الف) هسته و تنظیمات
- `src/types/finance.ts` — مدل داده شامل دو حساب ثابت (`current` / `savings`)، دو نوع تراکنش (`expense` / `income`)، فیلدهای اختیاری مقدار/واحد (`quantity`, `unit`, `unitPrice`) و موجودی اولیه مهاجرت‌شده (`AccountOpeningBalance`).
- `src/db/database.ts` — دیتابیس `HesabYarDB` با `version(1)` و `version(2)` (مهاجرت خودکار بدون از دست رفتن دیتا)، تاریخچه ساجست اقلام (`ItemHistory`) و لیست واحدهای پیشنهادی (`DEFAULT_UNITS`, `getSuggestedUnits`).
- `src/utils/format.ts` — فرمت اعداد فارسی، واحد پول سراسری (`CurrencyMode`: `'toman' | 'rial'`، ذخیره در `localStorage` و تبدیل نمایشی/ورودی)، و فرمت فشرده برای ارقام تورمی (`formatCompactNumber` / `formatCompactMoney`).
- `src/utils/jalali.ts` — محاسبات تقویم شمسی و میلادی.
- `src/utils/backup.ts` — پشتیبان‌گیری JSON (`schemaVersion: 2`)، بازیابی سازگار با نسخه ۱ و ۲، و خروجی CSV با لحاظ واحد پول انتخابی و مقدار/واحد.
- `src/utils/smsParser.ts` و `src/services/androidSmsBridge.ts` — مفسر پیامک بانکی و پل اندروید.

### ب) کامپوننت‌های رابط کاربری
- `src/App.tsx` — مدیریت وضعیت سراسری (از جمله `currency` و `privacyMode`)، کارت‌های موجودی دو حساب ثابت و ناوبری اصلی.
- `src/components/ReportsView.tsx` — صفحه واحد داشبورد و گزارش‌ها: نوار فیلتر یکپارچه (بازه تاریخ، حساب، نوع، **فیلتر چنددسته‌ای با تفکیک درآمد/هزینه**، جستجو در شرح)، **نوار چسبان فیلترهای فعال**، کارت‌های خلاصه، نمودار دسته‌بندی، **نمودار تفکیک بر اساس شرح‌ها**، نمودار روند ماهانه و لیست فشرده ۲خطی تراکنش‌ها با سطر جمع انتهایی.
- `src/components/CalendarTransactionsView.tsx` — تقویم ماهانه با ارقام فشرده در خانه‌های روز + پنل روز انتخاب‌شده با ردیف ورود سریع اکسلی (هم‌رتبه و هم‌ترتیب با فرم ثبت، شامل مقدار و واحد اختیاری) و لیست فشرده ۲خطی همان روز.
- `src/components/TransactionForm.tsx` — فرم ثبت/ویرایش با ترتیب یکسان با تقویم (نوع ← حساب ← دسته‌بندی ← شرح ← مبلغ ← مقدار و واحد اختیاری ← تاریخ).
- `src/components/DateOnlyPicker.tsx` — انتخابگر تاریخ شمسی/میلادی (بدون ساعت).
- `src/components/CategoriesView.tsx` — مدیریت دسته‌بندی‌ها و بودجه ماهانه (سازگار با واحد پول سراسری).
- `src/components/SettingsView.tsx`، `src/components/BackupSection.tsx`، `src/components/AndroidSmsSection.tsx`، `src/components/InboxView.tsx`.

---

## ۳. مدل داده (`src/types/finance.ts`)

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
  amount: number;              // ذخیره داخلی همیشه بر حسب تومان
  date: string;                // فقط تاریخ به فرمت 'YYYY-MM-DD' (بدون ساعت)
  accountId: FixedAccountId;   // فقط 'current' یا 'savings'
  categoryId?: string;
  description: string;         // شرح کوتاه (مثلاً: نانوایی، قبض برق)
  quantity?: number;           // مقدار اختیاری (مثلاً: 2)
  unit?: string;               // واحد اختیاری (مثلاً: کیلوگرم، عدد)
  unitPrice?: number;          // قیمت واحد محاسبه‌شده بر حسب تومان (اختیاری)
  rawSms?: string;             // فقط برای تراکنش‌های ورودی از پیامک
  createdAt: string;           // ISO timestamp برای ترتیب ثبت در یک روز
  updatedAt: string;           // ISO timestamp
}
```

### سیاست واحد پول سراسری
- ذخیره داخلی در `HesabYarDB` و بکاپ JSON همیشه بر حسب **تومان** است تا تغییر تنظیمات هرگز باعث خراب شدن یا تغییر ارقام ذخیره‌شده نشود.
- در حالت نمایش **ریال** (`currency === 'rial'`)، تمام مبالغ نمایشی در کل اپ (کارت‌ها، جدول‌ها، سطر جمع، نمودارها، تقویم، بودجه و CSV) در `10` ضرب شده و با برچسب «ریال» نمایش داده می‌شوند و ورودی‌های کاربر هنگام ذخیره به تومان تبدیل (`Math.round(rial / 10)`) می‌شوند.

---

## ۴. استراتژی دیتابیس محلی و مهاجرت (`src/db/database.ts`)

1. تعریف `this.version(1)` دقیقاً مطابق نسخه قبلی حفظ می‌شود.
2. `this.version(2)` جدول حساب‌های پویا را حذف و داده‌ها را به `current` / `savings`، تاریخ `YYYY-MM-DD` و جدول `accountOpeningBalances` مهاجرت می‌دهد (ضمن حفظ فیلدهای اختیاری `quantity`, `unit`, `unitPrice`).
3. از نسخه ۲ به بعد، هر تغییر در ایندکس‌ها یا جداول باید صرفاً با اضافه کردن `this.version(3)` و بالاتر انجام شود.
