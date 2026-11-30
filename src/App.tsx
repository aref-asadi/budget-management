import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  LayoutDashboard,
  PlusCircle,
  Inbox,
  Wallet,
  Settings,
  Eye,
  EyeOff,
  Wifi,
  WifiOff,
  Database,
} from 'lucide-react';
import { computeAccountBalances, db, seedInitialData } from './db/database';
import { formatToman, getCurrentJalaliMonthRange, toPersianDigits } from './utils/format';
import AccountsView from './components/AccountsView';
import CategoriesView from './components/CategoriesView';

type TabId = 'dashboard' | 'add' | 'inbox' | 'accounts' | 'settings';

const NAV_ITEMS: { id: TabId; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'dashboard', label: 'داشبورد', icon: LayoutDashboard },
  { id: 'add', label: 'ثبت سریع', icon: PlusCircle },
  { id: 'inbox', label: 'معلق‌ها', icon: Inbox },
  { id: 'accounts', label: 'حساب‌ها', icon: Wallet },
  { id: 'settings', label: 'تنظیمات', icon: Settings },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('dashboard');
  const [privacyMode, setPrivacyMode] = useState(false);
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [dbReady, setDbReady] = useState(false);

  useEffect(() => {
    seedInitialData().then(() => setDbReady(true));
  }, []);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const accounts = useLiveQuery(() => db.accounts.toArray(), [], []);
  const categories = useLiveQuery(() => db.categories.toArray(), [], []);
  const transactions = useLiveQuery(() => db.transactions.toArray(), [], []);
  const itemHistoryCount = useLiveQuery(() => db.itemHistory.count(), [], 0);

  const monthRange = useMemo(() => getCurrentJalaliMonthRange(), []);

  const balances = useMemo(
    () => computeAccountBalances(accounts, transactions),
    [accounts, transactions]
  );

  const summary = useMemo(() => {
    const totalBalance = accounts
      .filter((a) => !a.isArchived)
      .reduce((sum, acc) => sum + (balances[acc.id] ?? acc.initialBalance), 0);

    let monthIncome = 0;
    let monthExpense = 0;
    let pendingCount = 0;

    for (const tx of transactions) {
      if (tx.syncStatus === 'pending_delete') continue;
      if (tx.status === 'pending') pendingCount += 1;
      if (tx.date >= monthRange.start && tx.date <= monthRange.end) {
        if (tx.type === 'income') monthIncome += tx.amount;
        if (tx.type === 'expense') monthExpense += tx.amount;
      }
    }

    return { totalBalance, monthIncome, monthExpense, pendingCount };
  }, [accounts, balances, transactions, monthRange]);

  const currentTab = NAV_ITEMS.find((item) => item.id === activeTab)!;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col md:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 md:flex-col bg-slate-900 text-slate-100 p-4 shrink-0">
        <div className="flex items-center gap-3 px-2 py-3 mb-6 border-b border-slate-800">
          <img src="/icon.svg" alt="حساب‌یار" className="w-9 h-9 rounded-xl" />
          <div>
            <h1 className="font-bold text-base leading-tight">حساب‌یار</h1>
            <p className="text-xs text-slate-400">مدیریت مالی شخصی و خانوادگی</p>
          </div>
        </div>

        <nav className="flex-1 space-y-1">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            const showBadge = id === 'inbox' && summary.pendingCount > 0;
            return (
              <button
                key={id}
                onClick={() => setActiveTab(id)}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-emerald-500 text-white shadow-sm'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="w-5 h-5" />
                  <span>{label}</span>
                </span>
                {showBadge && (
                  <span className="px-2 py-0.5 text-xs rounded-full bg-amber-400 text-slate-950 font-bold">
                    {toPersianDigits(summary.pendingCount)}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="pt-4 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400 px-2">
          <span className="flex items-center gap-1.5">
            {isOnline ? (
              <>
                <Wifi className="w-4 h-4 text-emerald-400" />
                آنلاین
              </>
            ) : (
              <>
                <WifiOff className="w-4 h-4 text-amber-400" />
                آفلاین (ذخیره محلی)
              </>
            )}
          </span>
          <span>فاز ۲</span>
        </div>
      </aside>

      {/* Main Area */}
      <div className="flex-1 flex flex-col min-w-0 pb-20 md:pb-0">
        {/* Top Header */}
        <header className="sticky top-0 z-10 bg-white/90 backdrop-blur border-b border-slate-200 px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <img src="/icon.svg" alt="حساب‌یار" className="w-7 h-7 rounded-lg md:hidden" />
            <div>
              <h2 className="font-bold text-lg text-slate-800 leading-tight">{currentTab.label}</h2>
              {activeTab === 'dashboard' && (
                <p className="text-[11px] text-slate-500">{monthRange.label}</p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`md:hidden inline-flex items-center gap-1 text-xs px-2 py-1 rounded-full ${
                isOnline ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
              }`}
            >
              {isOnline ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
              {isOnline ? 'آنلاین' : 'آفلاین'}
            </span>

            <button
              onClick={() => setPrivacyMode((prev) => !prev)}
              title={privacyMode ? 'نمایش مبالغ' : 'مخفی کردن مبالغ'}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              {privacyMode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              <span className="hidden sm:inline">
                {privacyMode ? 'حالت محرمانه فعال' : 'حالت محرمانه'}
              </span>
            </button>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-4 md:p-6 max-w-5xl w-full mx-auto space-y-6">
          {!dbReady ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-6 text-sm text-slate-500">
              در حال آماده‌سازی دیتابیس محلی...
            </div>
          ) : activeTab === 'dashboard' ? (
            <>
              <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
                  <p className="text-xs text-slate-500 mb-1">موجودی کل حساب‌ها</p>
                  <p
                    className={`text-2xl font-bold text-slate-900 transition-all ${
                      privacyMode ? 'blur-md select-none' : ''
                    }`}
                  >
                    {formatToman(summary.totalBalance)}
                  </p>
                </div>
                <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
                  <p className="text-xs text-slate-500 mb-1">درآمد {monthRange.label}</p>
                  <p
                    className={`text-2xl font-bold text-emerald-600 transition-all ${
                      privacyMode ? 'blur-md select-none' : ''
                    }`}
                  >
                    {formatToman(summary.monthIncome)}
                  </p>
                </div>
                <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
                  <p className="text-xs text-slate-500 mb-1">هزینه {monthRange.label}</p>
                  <p
                    className={`text-2xl font-bold text-rose-600 transition-all ${
                      privacyMode ? 'blur-md select-none' : ''
                    }`}
                  >
                    {formatToman(summary.monthExpense)}
                  </p>
                </div>
              </section>

              <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
                <div className="flex items-center gap-2 text-emerald-700">
                  <Database className="w-5 h-5" />
                  <h3 className="font-bold text-base text-slate-800">
                    وضعیت دیتابیس آفلاین (IndexedDB)
                  </h3>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                  <div className="bg-slate-50 rounded-xl p-3">
                    <p className="text-xs text-slate-500">حساب‌های فعال</p>
                    <p className="text-lg font-bold text-slate-800 mt-0.5">
                      {toPersianDigits(accounts.filter((a) => !a.isArchived).length)}
                    </p>
                  </div>
                  <div className="bg-slate-50 rounded-xl p-3">
                    <p className="text-xs text-slate-500">دسته‌بندی‌ها</p>
                    <p className="text-lg font-bold text-slate-800 mt-0.5">
                      {toPersianDigits(categories.length)}
                    </p>
                  </div>
                  <div className="bg-slate-50 rounded-xl p-3">
                    <p className="text-xs text-slate-500">تراکنش‌ها</p>
                    <p className="text-lg font-bold text-slate-800 mt-0.5">
                      {toPersianDigits(transactions.length)}
                    </p>
                  </div>
                  <div className="bg-slate-50 rounded-xl p-3">
                    <p className="text-xs text-slate-500">اقلام تاریخچه ساجست</p>
                    <p className="text-lg font-bold text-slate-800 mt-0.5">
                      {toPersianDigits(itemHistoryCount)}
                    </p>
                  </div>
                </div>
                <p className="text-xs text-slate-500">
                  از تب «حساب‌ها» می‌توانید کارت‌های بانکی خود را اضافه کنید و در تب «تنظیمات» سقف
                  بودجه هر دسته‌بندی را تعیین کنید. فرم ثبت سریع و مفسر پیامک در فاز ۳ اضافه می‌شود.
                </p>
              </section>
            </>
          ) : activeTab === 'accounts' ? (
            <AccountsView accounts={accounts} balances={balances} privacyMode={privacyMode} />
          ) : activeTab === 'settings' ? (
            <CategoriesView categories={categories} privacyMode={privacyMode} />
          ) : (
            <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-2">
              <h3 className="font-bold text-base text-slate-800">{currentTab.label}</h3>
              <p className="text-sm text-slate-600">
                این بخش در فاز ۳ (فرم ثبت سریع، ساجست هوشمند اقلام، مفسر پیامک‌های بانکی و صندوق
                تراکنش‌های معلق) پیاده‌سازی می‌شود.
              </p>
            </section>
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 bg-white border-t border-slate-200 px-2 py-1.5 flex items-center justify-around z-20">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const active = activeTab === id;
          const showBadge = id === 'inbox' && summary.pendingCount > 0;
          return (
            <button
              key={id}
              onClick={() => setActiveTab(id)}
              className={`relative flex flex-col items-center gap-1 px-2 py-1 rounded-xl text-[11px] font-medium transition-colors ${
                active ? 'text-emerald-600' : 'text-slate-500'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span>{label}</span>
              {showBadge && (
                <span className="absolute -top-0.5 right-0.5 min-w-4 h-4 px-1 text-[10px] leading-4 text-center rounded-full bg-amber-400 text-slate-950 font-bold">
                  {toPersianDigits(summary.pendingCount)}
                </span>
              )}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
