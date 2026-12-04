import { useEffect, useState } from 'react';
import { Cloud, Eye, EyeOff, ShieldCheck, SlidersHorizontal, Tag } from 'lucide-react';
import type { Account, Category, Transaction } from '../types/finance';
import {
  getStoredCalendarMode,
  setStoredCalendarMode,
  type CalendarMode,
} from '../utils/jalali';
import CategoriesView from './CategoriesView';
import BackupSection from './BackupSection';
import CloudSyncSection from './CloudSyncSection';
import AndroidSmsSection from './AndroidSmsSection';

export type SettingsTab = 'categories' | 'general' | 'backup' | 'sync';

interface SettingsViewProps {
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  privacyMode: boolean;
  onTogglePrivacyMode: () => void;
  isOnline: boolean;
  pendingLocalChanges: number;
  initialSubTab?: SettingsTab;
  initialInviteCode?: string;
  onClearInitialInviteCode?: () => void;
}

const DEFAULT_CURRENCY_KEY = 'hesabyar_default_currency';

const SETTINGS_TABS: { id: SettingsTab; label: string; icon: typeof Tag }[] = [
  { id: 'categories', label: 'دسته‌بندی‌ها و بودجه', icon: Tag },
  { id: 'general', label: 'تنظیمات عمومی', icon: SlidersHorizontal },
  { id: 'backup', label: 'پشتیبان‌گیری و اکسل', icon: ShieldCheck },
  { id: 'sync', label: 'همگام‌سازی و خانواده', icon: Cloud },
];

export default function SettingsView({
  accounts,
  categories,
  transactions,
  privacyMode,
  onTogglePrivacyMode,
  isOnline,
  pendingLocalChanges,
  initialSubTab,
  initialInviteCode,
  onClearInitialInviteCode,
}: SettingsViewProps) {
  const [activeSubTab, setActiveSubTab] = useState<SettingsTab>(initialSubTab ?? 'categories');
  const [defaultCurrency, setDefaultCurrency] = useState<'toman' | 'rial'>(() =>
    localStorage.getItem(DEFAULT_CURRENCY_KEY) === 'rial' ? 'rial' : 'toman'
  );
  const [defaultCalendar, setDefaultCalendar] = useState<CalendarMode>(() =>
    getStoredCalendarMode()
  );

  useEffect(() => {
    if (initialSubTab) {
      setActiveSubTab(initialSubTab);
    }
  }, [initialSubTab]);

  const handleCurrencyChange = (next: 'toman' | 'rial') => {
    setDefaultCurrency(next);
    localStorage.setItem(DEFAULT_CURRENCY_KEY, next);
  };

  const handleCalendarChange = (next: CalendarMode) => {
    setDefaultCalendar(next);
    setStoredCalendarMode(next);
  };

  return (
    <div className="space-y-5">
      {/* نوار تب‌های تنظیمات */}
      <div className="flex flex-wrap gap-2 bg-white p-1.5 rounded-2xl border border-slate-200 shadow-xs">
        {SETTINGS_TABS.map(({ id, label, icon: Icon }) => {
          const active = activeSubTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveSubTab(id)}
              className={`flex-1 min-w-[130px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                active
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {activeSubTab === 'categories' && (
        <CategoriesView categories={categories} privacyMode={privacyMode} />
      )}

      {activeSubTab === 'general' && (
        <div className="space-y-5">
          <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-5">
            <div>
              <h3 className="font-bold text-base text-slate-800">ترجیحات کاربری</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                تنظیمات دلخواه نمایش و ثبت تراکنش‌ها روی این دستگاه ذخیره می‌شود.
              </p>
            </div>

            {/* تقویم پیش‌فرض */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
              <div>
                <p className="text-sm font-medium text-slate-800">تقویم پیش‌فرض</p>
                <p className="text-xs text-slate-500 mt-0.5">
                  تقویم اولیه در فرم ثبت تراکنش و صفحه تقویم؛ در هر صفحه نیز قابل تغییر سریع است.
                </p>
              </div>
              <div className="inline-flex rounded-xl bg-slate-100 p-1 text-xs">
                <button
                  type="button"
                  onClick={() => handleCalendarChange('jalali')}
                  className={`px-3.5 py-1.5 rounded-lg font-medium cursor-pointer ${
                    defaultCalendar === 'jalali'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  شمسی
                </button>
                <button
                  type="button"
                  onClick={() => handleCalendarChange('gregorian')}
                  className={`px-3.5 py-1.5 rounded-lg font-medium cursor-pointer ${
                    defaultCalendar === 'gregorian'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  میلادی
                </button>
              </div>
            </div>

            {/* واحد پول پیش‌فرض */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
              <div>
                <p className="text-sm font-medium text-slate-800">واحد پول پیش‌فرض در فرم ثبت</p>
                <p className="text-xs text-slate-500 mt-0.5">
                  مبالغ به‌صورت داخلی بر حسب تومان ذخیره می‌شوند؛ این گزینه فقط حالت اولیه ورودی را
                  تعیین می‌کند.
                </p>
              </div>
              <div className="inline-flex rounded-xl bg-slate-100 p-1 text-xs">
                <button
                  type="button"
                  onClick={() => handleCurrencyChange('toman')}
                  className={`px-3.5 py-1.5 rounded-lg font-medium cursor-pointer ${
                    defaultCurrency === 'toman'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  تومان
                </button>
                <button
                  type="button"
                  onClick={() => handleCurrencyChange('rial')}
                  className={`px-3.5 py-1.5 rounded-lg font-medium cursor-pointer ${
                    defaultCurrency === 'rial'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  ریال
                </button>
              </div>
            </div>

            {/* حالت محرمانه */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
              <div>
                <p className="text-sm font-medium text-slate-800">حالت محرمانه (مخفی کردن مبالغ)</p>
                <p className="text-xs text-slate-500 mt-0.5">
                  مبالغ موجودی و گزارش‌ها را تار می‌کند تا در مکان‌های عمومی قابل مشاهده نباشد.
                </p>
              </div>
              <button
                type="button"
                onClick={onTogglePrivacyMode}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                  privacyMode
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {privacyMode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                <span>{privacyMode ? 'فعال است' : 'غیرفعال'}</span>
              </button>
            </div>
          </section>

          {/* فقط در اپلیکیشن بومی اندروید نمایش داده می‌شود */}
          <AndroidSmsSection />
        </div>
      )}

      {activeSubTab === 'backup' && (
        <BackupSection
          accounts={accounts}
          categories={categories}
          transactions={transactions}
        />
      )}

      {activeSubTab === 'sync' && (
        <CloudSyncSection
          isOnline={isOnline}
          pendingLocalChanges={pendingLocalChanges}
          initialInviteCode={initialInviteCode}
          onClearInitialInviteCode={onClearInitialInviteCode}
        />
      )}
    </div>
  );
}
