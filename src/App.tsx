import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  LayoutDashboard,
  CalendarDays,
  PlusCircle,
  BarChart3,
  Inbox,
  Wallet,
  Settings,
  Eye,
  EyeOff,
  Wifi,
  WifiOff,
  Trash2,
  Pencil,
  ArrowDownLeft,
  ArrowUpRight,
  ArrowLeftRight,
} from 'lucide-react';
import type { Transaction } from './types/finance';
import {
  computeAccountBalances,
  db,
  deleteTransaction,
  seedInitialData,
} from './db/database';
import {
  formatJalaliDateTime,
  formatToman,
  getCurrentJalaliMonthRange,
  toPersianDigits,
} from './utils/format';
import { getStoredFamilyId, syncWithSupabase } from './services/syncEngine';
import { getSupabaseClient } from './services/supabaseClient';
import { initAndroidSmsBridge } from './services/androidSmsBridge';
import AccountsView from './components/AccountsView';
import TransactionForm from './components/TransactionForm';
import InboxView from './components/InboxView';
import AnalyticsDashboard from './components/AnalyticsDashboard';
import SettingsView from './components/SettingsView';
import CalendarTransactionsView from './components/CalendarTransactionsView';
import ReportsView from './components/ReportsView';

type TabId = 'dashboard' | 'calendar' | 'add' | 'reports' | 'inbox' | 'accounts' | 'settings';

const PRIVACY_MODE_KEY = 'hesabyar_privacy_mode';

const NAV_ITEMS: {
  id: TabId;
  label: string;
  mobileLabel: string;
  icon: typeof LayoutDashboard;
  inMobileBar: boolean;
}[] = [
  { id: 'dashboard', label: 'داشبورد', mobileLabel: 'خانه', icon: LayoutDashboard, inMobileBar: true },
  { id: 'calendar', label: 'تقویم و تراکنش‌ها', mobileLabel: 'تقویم', icon: CalendarDays, inMobileBar: true },
  { id: 'add', label: 'ثبت سریع', mobileLabel: 'ثبت', icon: PlusCircle, inMobileBar: true },
  { id: 'reports', label: 'گزارش‌ها و تحلیل', mobileLabel: 'گزارش‌ها', icon: BarChart3, inMobileBar: true },
  { id: 'inbox', label: 'معلق‌ها', mobileLabel: 'معلق‌ها', icon: Inbox, inMobileBar: false },
  { id: 'accounts', label: 'حساب‌ها', mobileLabel: 'حساب‌ها', icon: Wallet, inMobileBar: false },
  { id: 'settings', label: 'تنظیمات', mobileLabel: 'تنظیمات', icon: Settings, inMobileBar: true },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('dashboard');
  const [privacyMode, setPrivacyMode] = useState(
    () => localStorage.getItem(PRIVACY_MODE_KEY) === 'true'
  );
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [dbReady, setDbReady] = useState(false);
  const [incomingSms, setIncomingSms] = useState<string | undefined>(undefined);
  const [prefillDate, setPrefillDate] = useState<Date | undefined>(undefined);
  const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null);
  const [returnTab, setReturnTab] = useState<TabId>('dashboard');
  const [confirmDeleteTxId, setConfirmDeleteTxId] = useState<string | null>(null);

  const togglePrivacyMode = () => {
    setPrivacyMode((prev) => {
      const next = !prev;
      localStorage.setItem(PRIVACY_MODE_KEY, String(next));
      return next;
    });
  };

  const handleOpenTab = (tab: TabId) => {
    if (tab !== 'add') {
      setEditingTransaction(null);
      setPrefillDate(undefined);
    }
    setActiveTab(tab);
  };

  const handleAddForDate = (date: Date) => {
    setEditingTransaction(null);
    setPrefillDate(date);
    setReturnTab('calendar');
    setActiveTab('add');
  };

  const handleEditTransaction = (tx: Transaction, fromTab: TabId) => {
    setPrefillDate(undefined);
    setEditingTransaction(tx);
    setReturnTab(fromTab);
    setActiveTab('add');
  };

  useEffect(() => {
    seedInitialData().then(() => setDbReady(true));
  }, []);

  // دریافت خودکار پیامک از طریق پارامتر URL (برای Web Share یا اتوماسیون)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const sharedText = params.get('sms') || params.get('text') || params.get('title');
    if (sharedText && sharedText.trim()) {
      setIncomingSms(sharedText.trim());
      setActiveTab('add');
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }, []);

  // اتصال به پل بومی پیامک بانکی در اپلیکیشن اندروید (Capacitor)
  useEffect(() => {
    if (!dbReady) return;
    return initAndroidSmsBridge({
      onQuickAddSms: (body) => {
        setIncomingSms(body);
        setActiveTab('add');
      },
      onPendingSaved: () => {
        // تراکنش به‌صورت خودکار در صندوق معلق‌ها ذخیره شد
      },
    });
  }, [dbReady]);

  // رصد آنلاین/آفلاین و همگام‌سازی خودکار پس از بازگشت اینترنت
  useEffect(() => {
    const triggerAutoSync = async () => {
      const familyId = getStoredFamilyId();
      const supabase = getSupabaseClient();
      if (!familyId || !supabase || !navigator.onLine) return;
      const { data } = await supabase.auth.getUser();
      if (data.user) {
        syncWithSupabase(familyId).catch(() => {
          // خطای همگام‌سازی پس‌زمینه بی‌صدا نادیده گرفته می‌شود
        });
      }
    };

    const handleOnline = () => {
      setIsOnline(true);
      triggerAutoSync();
    };
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const allAccounts = useLiveQuery(() => db.accounts.toArray(), [], []);
  const allCategories = useLiveQuery(() => db.categories.toArray(), [], []);
  const allTransactions = useLiveQuery(() => db.transactions.toArray(), [], []);

  const accounts = useMemo(
    () => allAccounts.filter((a) => a.syncStatus !== 'pending_delete'),
    [allAccounts]
  );
  const categories = useMemo(
    () => allCategories.filter((c) => c.syncStatus !== 'pending_delete'),
    [allCategories]
  );
  const transactions = useMemo(
    () => allTransactions.filter((t) => t.syncStatus !== 'pending_delete'),
    [allTransactions]
  );

  const pendingLocalChanges = useMemo(() => {
    const accDirty = allAccounts.filter((a) => a.syncStatus !== 'synced').length;
    const catDirty = allCategories.filter((c) => c.syncStatus !== 'synced').length;
    const txDirty = allTransactions.filter((t) => t.syncStatus !== 'synced').length;
    return accDirty + catDirty + txDirty;
  }, [allAccounts, allCategories, allTransactions]);

  const monthRange = useMemo(() => getCurrentJalaliMonthRange(), []);

  const balances = useMemo(
    () => computeAccountBalances(accounts, transactions),
    [accounts, transactions]
  );

  const accountMap = useMemo(
    () => Object.fromEntries(accounts.map((a) => [a.id, a])),
    [accounts]
  );

  const categoryMap = useMemo(
    () => Object.fromEntries(categories.map((c) => [c.id, c])),
    [categories]
  );

  const summary = useMemo(() => {
    const totalBalance = accounts
      .filter((a) => !a.isArchived)
      .reduce((sum, acc) => sum + (balances[acc.id] ?? acc.initialBalance), 0);

    let monthIncome = 0;
    let monthExpense = 0;
    let pendingCount = 0;

    for (const tx of transactions) {
      if (tx.status === 'pending') pendingCount += 1;
      if (tx.date >= monthRange.start && tx.date <= monthRange.end) {
        if (tx.type === 'income') monthIncome += tx.amount;
        if (tx.type === 'expense') monthExpense += tx.amount;
      }
    }

    return { totalBalance, monthIncome, monthExpense, pendingCount };
  }, [accounts, balances, transactions, monthRange]);

  const recentTransactions = useMemo(
    () => [...transactions].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 12),
    [transactions]
  );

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
                onClick={() => handleOpenTab(id)}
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
          <span>نسخه ۱.۳</span>
        </div>
      </aside>

      {/* Main Area */}
      <div className="flex-1 flex flex-col min-w-0 pb-20 md:pb-0">
        {/* Top Header */}
        <header className="sticky top-0 z-10 bg-white/90 backdrop-blur border-b border-slate-200 px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <img src="/icon.svg" alt="حساب‌یار" className="w-7 h-7 rounded-lg md:hidden" />
            <div>
              <h2 className="font-bold text-lg text-slate-800 leading-tight">
                {activeTab === 'add' && editingTransaction ? 'ویرایش تراکنش' : currentTab.label}
              </h2>
              {activeTab === 'dashboard' && (
                <p className="text-[11px] text-slate-500">{monthRange.label}</p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {/* دسترسی سریع حساب‌ها و معلق‌ها در موبایل */}
            <button
              type="button"
              onClick={() => handleOpenTab('accounts')}
              title="حساب‌ها"
              className={`md:hidden p-2 rounded-lg border transition-colors ${
                activeTab === 'accounts'
                  ? 'border-emerald-500 bg-emerald-50 text-emerald-700'
                  : 'border-slate-200 text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Wallet className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => handleOpenTab('inbox')}
              title="تراکنش‌های معلق"
              className={`md:hidden relative p-2 rounded-lg border transition-colors ${
                activeTab === 'inbox'
                  ? 'border-emerald-500 bg-emerald-50 text-emerald-700'
                  : 'border-slate-200 text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Inbox className="w-4 h-4" />
              {summary.pendingCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 text-[10px] leading-4 text-center rounded-full bg-amber-400 text-slate-950 font-bold">
                  {toPersianDigits(summary.pendingCount)}
                </span>
              )}
            </button>

            <button
              onClick={togglePrivacyMode}
              title={privacyMode ? 'نمایش مبالغ' : 'مخفی کردن مبالغ'}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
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
                <button
                  type="button"
                  onClick={() => handleOpenTab('accounts')}
                  className="text-right bg-white rounded-2xl border border-slate-200 hover:border-emerald-300 p-4 shadow-xs transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between mb-1">
                    <p className="text-xs text-slate-500">موجودی کل حساب‌ها</p>
                    <span className="text-[10px] text-emerald-600 font-medium">مدیریت حساب‌ها</span>
                  </div>
                  <p
                    className={`text-2xl font-bold text-slate-900 transition-all ${
                      privacyMode ? 'blur-md select-none' : ''
                    }`}
                  >
                    {formatToman(summary.totalBalance)}
                  </p>
                </button>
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

              {summary.pendingCount > 0 && (
                <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-center justify-between gap-3">
                  <p className="text-xs text-amber-900 font-medium">
                    {toPersianDigits(summary.pendingCount)} تراکنش در صندوق معلق‌ها منتظر تکمیل است.
                  </p>
                  <button
                    onClick={() => handleOpenTab('inbox')}
                    className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold cursor-pointer shrink-0"
                  >
                    مشاهده معلق‌ها
                  </button>
                </div>
              )}

              {/* بنر ورود سریع به صفحه گزارش‌های پیشرفته */}
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-bold text-sm text-slate-700">نمای کلی {monthRange.label}</h3>
                <button
                  type="button"
                  onClick={() => handleOpenTab('reports')}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600 hover:text-emerald-700 cursor-pointer"
                >
                  <BarChart3 className="w-4 h-4" />
                  <span>گزارش‌های پیشرفته، فیلترها و تفکیک شرح‌ها</span>
                </button>
              </div>

              {/* داشبورد تحلیلی و نمودارها */}
              <AnalyticsDashboard
                transactions={transactions}
                categories={categories}
                privacyMode={privacyMode}
              />

              {/* آخرین تراکنش‌ها */}
              <section className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                <div className="px-4 py-3.5 border-b border-slate-100 flex items-center justify-between gap-2">
                  <h3 className="font-bold text-sm text-slate-800">آخرین تراکنش‌ها</h3>
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => handleOpenTab('calendar')}
                      className="text-xs font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
                    >
                      مشاهده همه و تقویم
                    </button>
                    <button
                      onClick={() => handleOpenTab('add')}
                      className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 hover:text-emerald-700 cursor-pointer"
                    >
                      <PlusCircle className="w-4 h-4" />
                      <span>ثبت جدید</span>
                    </button>
                  </div>
                </div>

                {recentTransactions.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500">
                    هنوز تراکنشی ثبت نشده است. از تب «ثبت سریع» اولین تراکنش یا پیامک بانکی را وارد
                    کنید.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {recentTransactions.map((tx) => {
                      const acc = accountMap[tx.accountId];
                      const cat = tx.categoryId ? categoryMap[tx.categoryId] : undefined;
                      const isConfirmingDelete = confirmDeleteTxId === tx.id;
                      return (
                        <div key={tx.id} className="px-4 py-3 hover:bg-slate-50/70 space-y-2">
                          <div className="flex items-center justify-between gap-3">
                            <div className="flex items-center gap-3 min-w-0">
                              <span
                                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                                  tx.type === 'income'
                                    ? 'bg-emerald-50 text-emerald-600'
                                    : tx.type === 'transfer'
                                      ? 'bg-sky-50 text-sky-600'
                                      : 'bg-rose-50 text-rose-600'
                                }`}
                              >
                                {tx.type === 'income' ? (
                                  <ArrowDownLeft className="w-4 h-4" />
                                ) : tx.type === 'transfer' ? (
                                  <ArrowLeftRight className="w-4 h-4" />
                                ) : (
                                  <ArrowUpRight className="w-4 h-4" />
                                )}
                              </span>

                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <p className="text-sm font-medium text-slate-800 truncate">
                                    {tx.description}
                                  </p>
                                  {tx.status === 'pending' && (
                                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-medium">
                                      معلق
                                    </span>
                                  )}
                                </div>
                                <p className="text-[11px] text-slate-500 truncate">
                                  {cat ? `${cat.name} • ` : ''}
                                  {acc?.name ?? ''}
                                  {tx.quantity
                                    ? ` • ${toPersianDigits(tx.quantity)} ${tx.unit ?? ''}`
                                    : ''}
                                  {' • '}
                                  {formatJalaliDateTime(tx.date)}
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <div className="text-left ml-1">
                                <p
                                  className={`text-sm font-bold ${
                                    tx.type === 'income'
                                      ? 'text-emerald-600'
                                      : tx.type === 'transfer'
                                        ? 'text-sky-600'
                                        : 'text-slate-900'
                                  } ${privacyMode ? 'blur-md select-none' : ''}`}
                                >
                                  {tx.type === 'income' ? '+' : tx.type === 'expense' ? '−' : ''}{' '}
                                  {formatToman(tx.amount)}
                                </p>
                                {tx.unitPrice && tx.unit && (
                                  <p
                                    className={`text-[10px] text-slate-400 ${
                                      privacyMode ? 'blur-sm select-none' : ''
                                    }`}
                                  >
                                    هر {tx.unit} {formatToman(tx.unitPrice)}
                                  </p>
                                )}
                              </div>

                              <button
                                type="button"
                                onClick={() => handleEditTransaction(tx, 'dashboard')}
                                title="ویرایش تراکنش"
                                className="p-1.5 rounded-lg text-slate-300 hover:text-emerald-600 hover:bg-emerald-50 cursor-pointer"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>

                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmDeleteTxId(isConfirmingDelete ? null : tx.id)
                                }
                                title="حذف تراکنش"
                                className="p-1.5 rounded-lg text-slate-300 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>

                          {isConfirmingDelete && (
                            <div className="flex flex-wrap items-center justify-between gap-2 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2 text-xs text-rose-900">
                              <span>تراکنش «{tx.description}» حذف شود؟</span>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteTxId(null)}
                                  className="px-2.5 py-1 rounded-lg bg-white border border-rose-200 text-slate-700 cursor-pointer"
                                >
                                  انصراف
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await deleteTransaction(tx.id);
                                    setConfirmDeleteTxId(null);
                                  }}
                                  className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-medium cursor-pointer"
                                >
                                  بله، حذف شود
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </>
          ) : activeTab === 'calendar' ? (
            <CalendarTransactionsView
              transactions={transactions}
              accounts={accounts}
              categories={categories}
              privacyMode={privacyMode}
              onAddForDate={handleAddForDate}
              onEditTransaction={(tx) => handleEditTransaction(tx, 'calendar')}
            />
          ) : activeTab === 'reports' ? (
            <ReportsView
              transactions={transactions}
              accounts={accounts}
              categories={categories}
              privacyMode={privacyMode}
              onEditTransaction={(tx) => handleEditTransaction(tx, 'reports')}
            />
          ) : activeTab === 'add' ? (
            <TransactionForm
              accounts={accounts}
              categories={categories}
              initialSmsText={incomingSms}
              initialDate={prefillDate}
              editingTransaction={editingTransaction}
              onClearInitialSms={() => setIncomingSms(undefined)}
              onClearInitialDate={() => setPrefillDate(undefined)}
              onCancelEdit={() => {
                setEditingTransaction(null);
                setActiveTab(returnTab);
              }}
              onSaved={() => {
                if (editingTransaction) {
                  setEditingTransaction(null);
                  setActiveTab(returnTab);
                }
              }}
            />
          ) : activeTab === 'inbox' ? (
            <InboxView
              transactions={transactions}
              accounts={accounts}
              categories={categories}
              privacyMode={privacyMode}
            />
          ) : activeTab === 'accounts' ? (
            <AccountsView accounts={accounts} balances={balances} privacyMode={privacyMode} />
          ) : (
            <SettingsView
              accounts={accounts}
              categories={categories}
              transactions={transactions}
              privacyMode={privacyMode}
              onTogglePrivacyMode={togglePrivacyMode}
              isOnline={isOnline}
              pendingLocalChanges={pendingLocalChanges}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation (5 core tabs) */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 bg-white border-t border-slate-200 px-2 py-1.5 flex items-center justify-around z-20">
        {NAV_ITEMS.filter((item) => item.inMobileBar).map(({ id, mobileLabel, icon: Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              onClick={() => handleOpenTab(id)}
              className={`flex flex-col items-center gap-0.5 px-2 py-1 rounded-xl text-[10px] font-medium transition-colors ${
                active ? 'text-emerald-600' : 'text-slate-500'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span>{mobileLabel}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
