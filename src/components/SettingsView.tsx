import { useState } from 'react';
import { Eye, EyeOff, ShieldCheck, SlidersHorizontal, Tag } from 'lucide-react';
import type { Category, Transaction } from '../types/finance';
import type { CurrencyMode } from '../utils/format';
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
  currency: CurrencyMode;
  onChangeCurrency: (next: CurrencyMode) => void;
  onTogglePrivacyMode: () => void;
  initialSubTab?: SettingsTab;
}

const SETTINGS_TABS: { id: SettingsTab; label: string; icon: typeof Tag }[] = [
  { id: 'categories', label: 'دسته‌بندی‌ها و بودجه', icon: Tag },
  { id: 'general', label: 'تنظیمات عمومی', icon: SlidersHorizontal },
  { id: 'backup', label: 'پشتیبان‌گیری و اکسل', icon: ShieldCheck },
];

export default function SettingsView({
  categories,
  transactions,
  privacyMode,
  currency,
  onChangeCurrency,
  onTogglePrivacyMode,
  initialSubTab,
}: SettingsViewProps) {
  const [activeSubTab, setActiveSubTab] = useState<SettingsTab>(initialSubTab ?? 'categories');
  const [defaultCalendar, setDefaultCalendar] = useState<CalendarMode>(() =>
    getStoredCalendarMode()
  );

  const changeCalendar = (next: CalendarMode) => {
    setDefaultCalendar(next);
    setStoredCalendarMode(next);
  };

  return (
    <div className="space-y-4">
      <nav className="flex flex-wrap gap-1.5 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xs">
        {SETTINGS_TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setActiveSubTab(id)}
            className={`min-h-10 flex-1 min-w-[120px] inline-flex items-center justify-center gap-1.5 rounded-xl px-3 text-xs sm:text-sm font-medium cursor-pointer ${
              activeSubTab === id
                ? 'bg-emerald-700 text-white'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            <Icon className="h-4 w-4" />
            {label}
          </button>
        ))}
      </nav>

      {activeSubTab === 'categories' && (
        <CategoriesView categories={categories} privacyMode={privacyMode} currency={currency} />
      )}

      {activeSubTab === 'general' && (
        <div className="space-y-4">
          <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div>
              <h3 className="text-base font-bold text-slate-900">ترجیحات کاربری</h3>
              <p className="mt-0.5 text-xs text-slate-600">
                این تنظیمات به‌صورت سراسری روی کل برنامه و همین دستگاه اعمال می‌شوند.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
              <div>
                <p className="text-sm font-medium text-slate-900">تقویم پیش‌فرض</p>
                <p className="text-xs text-slate-500">شمسی یا میلادی</p>
              </div>
              <div className="inline-flex rounded-xl bg-slate-100 p-1">
                {(['jalali', 'gregorian'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => changeCalendar(mode)}
                    className={`rounded-lg px-3.5 py-1.5 text-xs font-medium cursor-pointer ${
                      defaultCalendar === mode ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    {mode === 'jalali' ? 'شمسی' : 'میلادی'}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
              <div>
                <p className="text-sm font-medium text-slate-900">واحد پول کل برنامه</p>
                <p className="text-xs text-slate-500">
                  در تمام داشبورد، نمودارها، تقویم و فرم‌ها به‌صورت خودکار اعمال می‌شود.
                </p>
              </div>
              <div className="inline-flex rounded-xl bg-slate-100 p-1">
                {(['toman', 'rial'] as const).map((unit) => (
                  <button
                    key={unit}
                    type="button"
                    onClick={() => onChangeCurrency(unit)}
                    className={`rounded-lg px-3.5 py-1.5 text-xs font-medium cursor-pointer ${
                      currency === unit
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    {unit === 'toman' ? 'تومان' : 'ریال'}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
              <div>
                <p className="text-sm font-medium text-slate-900">حالت محرمانه</p>
                <p className="text-xs text-slate-500">مبلغ‌ها را در صفحه تار و مخفی می‌کند.</p>
              </div>
              <button
                type="button"
                onClick={onTogglePrivacyMode}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium cursor-pointer ${
                  privacyMode ? 'bg-emerald-700 text-white' : 'bg-slate-100 text-slate-800'
                }`}
              >
                {privacyMode ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                {privacyMode ? 'فعال است' : 'غیرفعال'}
              </button>
            </div>
          </section>
          <AndroidSmsSection />
        </div>
      )}

      {activeSubTab === 'backup' && (
        <BackupSection categories={categories} transactions={transactions} currency={currency} />
      )}
    </div>
  );
}
