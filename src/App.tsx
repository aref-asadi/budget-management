import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  CalendarDays,
  Eye,
  EyeOff,
  Inbox,
  LayoutDashboard,
  PlusCircle,
  Settings,
} from 'lucide-react';
import type { Transaction } from './types/finance';
import { FIXED_ACCOUNTS } from './types/finance';
import { computeAccountBalances, db, seedInitialData } from './db/database';
import {
  formatMoney,
  getStoredCurrency,
  setStoredCurrency,
  toPersianDigits,
  type CurrencyMode,
} from './utils/format';
import { initAndroidSmsBridge } from './services/androidSmsBridge';
import CalendarTransactionsView from './components/CalendarTransactionsView';
import InboxView from './components/InboxView';
import ReportsView from './components/ReportsView';
import SettingsView from './components/SettingsView';
import TransactionForm from './components/TransactionForm';

type TabId = 'dashboard' | 'calendar' | 'add' | 'inbox' | 'settings';
const PRIVACY_MODE_KEY = 'hesabyar_privacy_mode';

const BASE_NAV_ITEMS: { id: TabId; label: string; mobileLabel: string; icon: typeof LayoutDashboard }[] = [
  { id: 'dashboard', label: 'داشبورد و گزارش‌ها', mobileLabel: 'داشبورد', icon: LayoutDashboard },
  { id: 'calendar', label: 'تقویم و ثبت روزانه', mobileLabel: 'تقویم', icon: CalendarDays },
  { id: 'add', label: 'ثبت سریع', mobileLabel: 'ثبت', icon: PlusCircle },
  { id: 'settings', label: 'تنظیمات', mobileLabel: 'تنظیمات', icon: Settings },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('dashboard');
  const [privacyMode, setPrivacyMode] = useState(
    () => localStorage.getItem(PRIVACY_MODE_KEY) === 'true'
  );
  const [currency, setCurrency] = useState<CurrencyMode>(() => getStoredCurrency());
  const [dbReady, setDbReady] = useState(false);
  const [dbError, setDbError] = useState('');
  const [incomingSms, setIncomingSms] = useState<string>();
  const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null);
  const [returnTab, setReturnTab] = useState<TabId>('dashboard');

  const allCategories = useLiveQuery(() => db.categories.toArray(), [], []);
  const allTransactions = useLiveQuery(() => db.transactions.toArray(), [], []);
  const openingBalances = useLiveQuery(() => db.accountOpeningBalances.toArray(), [], []);
  const categories = allCategories ?? [];
  const transactions = allTransactions ?? [];
  const completedTransactions = useMemo(
    () => transactions.filter((transaction) => transaction.status === 'completed'),
    [transactions]
  );
  const balances = useMemo(
    () => computeAccountBalances(openingBalances ?? [], completedTransactions),
    [openingBalances, completedTransactions]
  );
  const pendingCount = useMemo(
    () => transactions.filter((transaction) => transaction.status === 'pending').length,
    [transactions]
  );
  const navigation = useMemo(
    () =>
      pendingCount > 0
        ? [
            ...BASE_NAV_ITEMS.slice(0, 3),
            { id: 'inbox' as const, label: 'معلق‌ها', mobileLabel: 'معلق‌ها', icon: Inbox },
            ...BASE_NAV_ITEMS.slice(3),
          ]
        : BASE_NAV_ITEMS,
    [pendingCount]
  );

  const togglePrivacyMode = () => {
    setPrivacyMode((previous) => {
      const next = !previous;
      localStorage.setItem(PRIVACY_MODE_KEY, String(next));
      return next;
    });
  };

  const handleChangeCurrency = (next: CurrencyMode) => {
    setCurrency(next);
    setStoredCurrency(next);
  };

  const openTab = (tab: TabId) => {
    if (tab !== 'add') {
      setEditingTransaction(null);
    }
    setActiveTab(tab);
  };

  const editTransaction = (transaction: Transaction, fromTab: TabId) => {
    setEditingTransaction(transaction);
    setReturnTab(fromTab);
    setActiveTab('add');
  };

  useEffect(() => {
    seedInitialData()
      .then(() => setDbReady(true))
      .catch((error: unknown) => {
        setDbError(error instanceof Error ? error.message : 'آماده‌سازی پایگاه داده ناموفق بود.');
      });
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const sharedSms = params.get('sms') || params.get('text') || params.get('title');
    if (!sharedSms?.trim()) return;
    setIncomingSms(sharedSms.trim());
    setActiveTab('add');
    window.history.replaceState({}, document.title, window.location.pathname);
  }, []);

  useEffect(() => {
    if (!dbReady) return;
    return initAndroidSmsBridge({
      onQuickAddSms: (body) => {
        setIncomingSms(body);
        setActiveTab('add');
      },
      onPendingSaved: () => undefined,
    });
  }, [dbReady]);

  useEffect(() => {
    if (pendingCount === 0 && activeTab === 'inbox') setActiveTab('dashboard');
  }, [pendingCount, activeTab]);

  const currentNavItem = navigation.find((item) => item.id === activeTab) ?? BASE_NAV_ITEMS[0];

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900 md:flex-row">
      <aside className="hidden w-60 shrink-0 flex-col bg-slate-900 p-4 text-slate-100 md:flex">
        <div className="mb-5 flex items-center gap-3 border-b border-slate-700 px-2 py-3">
          <img src="/icon.svg" alt="حساب‌یار" className="h-9 w-9 rounded-xl" />
          <div>
            <h1 className="text-base font-bold">حساب‌یار</h1>
            <p className="text-xs text-slate-300">مدیریت مالی شخصی</p>
          </div>
        </div>
        <nav className="flex-1 space-y-1.5">
          {navigation.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => openTab(id)}
              className={`min-h-11 w-full rounded-xl px-3 text-right text-sm font-medium cursor-pointer transition-colors ${
                activeTab === id ? 'bg-emerald-700 text-white' : 'text-slate-200 hover:bg-slate-800'
              }`}
            >
              <span className="flex items-center justify-between gap-2.5">
                <span className="inline-flex items-center gap-2.5">
                  <Icon className="h-4 w-4" />
                  {label}
                </span>
                {id === 'inbox' && (
                  <span className="rounded-full bg-amber-300 px-2 py-0.5 text-xs font-bold text-slate-900">
                    {toPersianDigits(pendingCount)}
                  </span>
                )}
              </span>
            </button>
          ))}
        </nav>
        <p className="border-t border-slate-700 px-2 pt-3 text-xs text-slate-400">
          نسخه ۲.۱ · ذخیره‌سازی محلی
        </p>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col pb-18 md:pb-0">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur">
          <div className="flex items-center gap-2.5">
            <img src="/icon.svg" alt="" className="h-7 w-7 rounded-lg md:hidden" />
            <h2 className="text-base font-bold text-slate-900">
              {activeTab === 'add' && editingTransaction ? 'ویرایش تراکنش' : currentNavItem.label}
            </h2>
          </div>
          <button
            type="button"
            onClick={togglePrivacyMode}
            title={privacyMode ? 'نمایش مبلغ‌ها' : 'حالت محرمانه'}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-300 px-3 text-xs font-medium text-slate-800 hover:bg-slate-50 cursor-pointer"
          >
            {privacyMode ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            <span className="hidden sm:inline">{privacyMode ? 'نمایش مبلغ‌ها' : 'حالت محرمانه'}</span>
          </button>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 space-y-4 p-3 sm:p-4 md:p-5">
          {dbError ? (
            <div role="alert" className="rounded-2xl border border-rose-300 bg-rose-50 p-4 text-sm text-rose-900">
              پایگاه داده محلی آماده نشد: {dbError}
            </div>
          ) : !dbReady ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-700">
              در حال آماده‌سازی اطلاعات محلی…
            </div>
          ) : activeTab === 'dashboard' ? (
            <>
              <section className="grid grid-cols-2 gap-2.5">
                {(['current', 'savings'] as const).map((accountId) => (
                  <article
                    key={accountId}
                    className="rounded-2xl border border-slate-200 bg-white px-3.5 py-3 shadow-xs"
                  >
                    <h3 className="text-xs font-medium text-slate-600">
                      {FIXED_ACCOUNTS[accountId].label}
                    </h3>
                    <p
                      className={`mt-1 text-base sm:text-xl font-bold text-slate-900 truncate ${
                        privacyMode ? 'blur-md select-none' : ''
                      }`}
                    >
                      {formatMoney(balances[accountId], currency)}
                    </p>
                  </article>
                ))}
              </section>
              {pendingCount > 0 && (
                <section className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-300 bg-amber-50 px-3.5 py-2.5">
                  <p className="text-sm font-medium text-amber-950">
                    {toPersianDigits(pendingCount)} تراکنش در انتظار بررسی است.
                  </p>
                  <button
                    type="button"
                    onClick={() => openTab('inbox')}
                    className="rounded-xl bg-amber-700 px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                  >
                    بررسی معلق‌ها
                  </button>
                </section>
              )}
              <ReportsView
                transactions={transactions}
                categories={categories}
                privacyMode={privacyMode}
                currency={currency}
                onEditTransaction={(transaction) => editTransaction(transaction, 'dashboard')}
              />
            </>
          ) : activeTab === 'calendar' ? (
            <CalendarTransactionsView
              transactions={transactions}
              categories={categories}
              privacyMode={privacyMode}
              currency={currency}
              onEditTransaction={(transaction) => editTransaction(transaction, 'calendar')}
            />
          ) : activeTab === 'add' ? (
            <TransactionForm
              categories={categories}
              currency={currency}
              initialSmsText={incomingSms}
              editingTransaction={editingTransaction}
              onClearInitialSms={() => setIncomingSms(undefined)}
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
              categories={categories}
              privacyMode={privacyMode}
              currency={currency}
            />
          ) : (
            <SettingsView
              categories={categories}
              transactions={transactions}
              privacyMode={privacyMode}
              currency={currency}
              onChangeCurrency={handleChangeCurrency}
              onTogglePrivacyMode={togglePrivacyMode}
            />
          )}
        </main>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-20 flex items-center justify-around border-t border-slate-200 bg-white px-1 py-1 md:hidden">
        {navigation.map(({ id, mobileLabel, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => openTab(id)}
            className={`relative flex min-h-12 min-w-14 flex-col items-center justify-center gap-0.5 rounded-xl px-2 text-xs font-medium cursor-pointer ${
              activeTab === id ? 'text-emerald-700 font-bold' : 'text-slate-600'
            }`}
          >
            <Icon className="h-5 w-5" />
            <span>{mobileLabel}</span>
            {id === 'inbox' && pendingCount > 0 && (
              <span className="absolute top-0.5 right-1 min-w-4 rounded-full bg-amber-400 px-1 text-[10px] font-bold text-slate-900">
                {toPersianDigits(pendingCount)}
              </span>
            )}
          </button>
        ))}
      </nav>
    </div>
  );
}
