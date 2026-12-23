import { useState } from 'react';
import { Eye, EyeOff, ShieldCheck, SlidersHorizontal, Tag } from 'lucide-react';
import type { Category, Transaction } from '../types/finance';
import {
  getStoredCalendarMode,
  setStoredCalendarMode,
  type CalendarMode,
} from '../utils/jalali';
import CategoriesView from './CategoriesView';
import BackupSection from './BackupSection';
import AndroidSmsSection from './AndroidSmsSection';

export type SettingsTab = 'categories' | 'general' | 'backup';

interface SettingsViewProps {
  categories: Category[];
  transactions: Transaction[];
  privacyMode: boolean;
  onTogglePrivacyMode: () => void;
  initialSubTab?: SettingsTab;
}

const DEFAULT_CURRENCY_KEY = 'hesabyar_default_currency';
const SETTINGS_TABS: { id: SettingsTab; label: string; icon: typeof Tag }[] = [
  { id: 'categories', label: 'دسته‌بندی‌ها و بودجه', icon: Tag },
  { id: 'general', label: 'تنظیمات عمومی', icon: SlidersHorizontal },
  { id: 'backup', label: 'پشتیبان‌گیری و اکسل', icon: ShieldCheck },
];

export default function SettingsView({
  categories,
  transactions,
  privacyMode,
  onTogglePrivacyMode,
  initialSubTab,
}: SettingsViewProps) {
  const [activeSubTab, setActiveSubTab] = useState<SettingsTab>(
    initialSubTab ?? 'categories'
  );
  const [defaultCurrency, setDefaultCurrency] = useState<'toman' | 'rial'>(() =>
    localStorage.getItem(DEFAULT_CURRENCY_KEY) === 'rial' ? 'rial' : 'toman'
  );
  const [defaultCalendar, setDefaultCalendar] = useState<CalendarMode>(() =>
    getStoredCalendarMode()
  );

  const changeCurrency = (next: 'toman' | 'rial') => {
    setDefaultCurrency(next);
    localStorage.setItem(DEFAULT_CURRENCY_KEY, next);
  };
  const changeCalendar = (next: CalendarMode) => {
    setDefaultCalendar(next);
    setStoredCalendarMode(next);
  };

  return (
    <div className="space-y-5">
      <nav className="flex flex-wrap gap-2 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xs">
        {SETTINGS_TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setActiveSubTab(id)}
            className={`min-h-11 flex-1 min-w-[150px] inline-flex items-center justify-center gap-2 rounded-xl px-3 text-sm font-medium cursor-pointer ${
              activeSubTab === id
                ? 'bg-emerald-700 text-white'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            <Icon className="h-5 w-5" />
            {label}
          </button>
        ))}
      </nav>

      {activeSubTab === 'categories' && (
        <CategoriesView categories={categories} privacyMode={privacyMode} />
      )}

      {activeSubTab === 'general' && (
        <div className="space-y-5">
          <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div>
              <h3 className="text-lg font-bold text-slate-900">ترجیحات کاربری</h3>
              <p className="mt-1 text-sm text-slate-600">
                این تنظیمات فقط روی همین دستگاه ذخیره می‌شوند.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
              <div>
                <p className="text-base font-medium text-slate-900">تقویم پیش‌فرض</p>
                <p className="text-sm text-slate-600">شمسی یا میلادی</p>
              </div>
              <div className="inline-flex min-h-11 rounded-xl bg-slate-100 p-1">
                {(['jalali', 'gregorian'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => changeCalendar(mode)}
                    className={`rounded-lg px-4 text-sm font-medium cursor-pointer ${
                      defaultCalendar === mode ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-700'
                    }`}
                  >
                    {mode === 'jalali' ? 'شمسی' : 'میلادی'}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
              <div>
                <p className="text-base font-medium text-slate-900">واحد پول پیش‌فرض</p>
                <p className="text-sm text-slate-600">مبالغ به تومان ذخیره می‌شوند.</p>
              </div>
              <div className="inline-flex min-h-11 rounded-xl bg-slate-100 p-1">
                {(['toman', 'rial'] as const).map((currency) => (
                  <button
                    key={currency}
                    type="button"
                    onClick={() => changeCurrency(currency)}
                    className={`rounded-lg px-4 text-sm font-medium cursor-pointer ${
                      defaultCurrency === currency
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-700'
                    }`}
                  >
                    {currency === 'toman' ? 'تومان' : 'ریال'}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
              <div>
                <p className="text-base font-medium text-slate-900">حالت محرمانه</p>
                <p className="text-sm text-slate-600">مبلغ‌ها را در صفحه مخفی می‌کند.</p>
              </div>
              <button
                type="button"
                onClick={onTogglePrivacyMode}
                className={`min-h-11 inline-flex items-center gap-2 rounded-xl px-4 text-sm font-medium cursor-pointer ${
                  privacyMode ? 'bg-emerald-700 text-white' : 'bg-slate-100 text-slate-800'
                }`}
              >
                {privacyMode ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                {privacyMode ? 'فعال است' : 'غیرفعال'}
              </button>
            </div>
          </section>
          <AndroidSmsSection />
        </div>
      )}

      {activeSubTab === 'backup' && (
        <BackupSection categories={categories} transactions={transactions} />
      )}
    </div>
  );
}
