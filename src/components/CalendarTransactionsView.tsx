import { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  List,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import type { Account, Category, Transaction, TransactionType } from '../types/finance';
import { deleteTransaction } from '../db/database';
import {
  formatNumber,
  formatToman,
  normalizePersianText,
  toPersianDigits,
} from '../utils/format';
import {
  buildMonthGrid,
  formatReadableDate,
  formatTimeHHMM,
  getDateParts,
  getLocalDateKey,
  getMonthLabel,
  getStoredCalendarMode,
  PERSIAN_WEEKDAYS_SHORT,
  shiftMonth,
  type CalendarMode,
} from '../utils/jalali';

interface CalendarTransactionsViewProps {
  transactions: Transaction[];
  accounts: Account[];
  categories: Category[];
  privacyMode: boolean;
  onAddForDate: (date: Date) => void;
  onEditTransaction: (tx: Transaction) => void;
}

type ViewSubTab = 'calendar' | 'list';

export default function CalendarTransactionsView({
  transactions,
  accounts,
  categories,
  privacyMode,
  onAddForDate,
  onEditTransaction,
}: CalendarTransactionsViewProps) {
  const [subTab, setSubTab] = useState<ViewSubTab>('calendar');
  const [calendarMode, setCalendarMode] = useState<CalendarMode>(() => getStoredCalendarMode());

  const today = useMemo(() => new Date(), []);
  const todayKey = getLocalDateKey(today);

  const initialParts = getDateParts(today, calendarMode);
  const [viewYear, setViewYear] = useState(initialParts.year);
  const [viewMonth, setViewMonth] = useState(initialParts.month);
  const [selectedDate, setSelectedDate] = useState<Date>(() => new Date());

  // فیلترهای نمای «همه تراکنش‌ها»
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | TransactionType>('all');
  const [accountFilter, setAccountFilter] = useState<string>('all');

  // تاییدیه حذف
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const accountMap = useMemo(
    () => Object.fromEntries(accounts.map((a) => [a.id, a])),
    [accounts]
  );

  const categoryMap = useMemo(
    () => Object.fromEntries(categories.map((c) => [c.id, c])),
    [categories]
  );

  // گروه‌بندی تراکنش‌ها بر اساس روز محلی
  const dayBuckets = useMemo(() => {
    const map = new Map<
      string,
      { income: number; expense: number; transfer: number; items: Transaction[] }
    >();

    for (const tx of transactions) {
      const d = new Date(tx.date);
      if (Number.isNaN(d.getTime())) continue;
      const key = getLocalDateKey(d);
      const existing = map.get(key) ?? { income: 0, expense: 0, transfer: 0, items: [] };
      if (tx.type === 'income') existing.income += tx.amount;
      else if (tx.type === 'expense') existing.expense += tx.amount;
      else existing.transfer += tx.amount;
      existing.items.push(tx);
      map.set(key, existing);
    }

    for (const bucket of map.values()) {
      bucket.items.sort((a, b) => b.date.localeCompare(a.date));
    }

    return map;
  }, [transactions]);

  const gridCells = useMemo(
    () => buildMonthGrid(viewYear, viewMonth, calendarMode),
    [viewYear, viewMonth, calendarMode]
  );

  // خلاصه مالی ماه نمایش‌داده‌شده در تقویم
  const viewedMonthSummary = useMemo(() => {
    let income = 0;
    let expense = 0;
    let count = 0;
    for (const cell of gridCells) {
      if (!cell.inCurrentMonth) continue;
      const bucket = dayBuckets.get(cell.dateKey);
      if (bucket) {
        income += bucket.income;
        expense += bucket.expense;
        count += bucket.items.length;
      }
    }
    return { income, expense, net: income - expense, count };
  }, [gridCells, dayBuckets]);

  const selectedDateKey = getLocalDateKey(selectedDate);
  const selectedDayBucket = dayBuckets.get(selectedDateKey);

  const handleSwitchCalendarMode = (nextMode: CalendarMode) => {
    setCalendarMode(nextMode);
    const parts = getDateParts(selectedDate, nextMode);
    setViewYear(parts.year);
    setViewMonth(parts.month);
  };

  const handleJumpToday = () => {
    const now = new Date();
    setSelectedDate(now);
    const parts = getDateParts(now, calendarMode);
    setViewYear(parts.year);
    setViewMonth(parts.month);
  };

  // لیست فیلترشده در نمای همه تراکنش‌ها
  const filteredTransactions = useMemo(() => {
    const q = normalizePersianText(searchQuery);
    return [...transactions]
      .filter((tx) => {
        if (typeFilter !== 'all' && tx.type !== typeFilter) return false;
        if (
          accountFilter !== 'all' &&
          tx.accountId !== accountFilter &&
          tx.toAccountId !== accountFilter
        ) {
          return false;
        }
        if (q) {
          const catName = tx.categoryId ? categoryMap[tx.categoryId]?.name ?? '' : '';
          const accName = accountMap[tx.accountId]?.name ?? '';
          const haystack = normalizePersianText(
            `${tx.description} ${tx.note ?? ''} ${catName} ${accName}`
          );
          if (!haystack.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [transactions, typeFilter, accountFilter, searchQuery, categoryMap, accountMap]);

  const renderTransactionRow = (tx: Transaction, showFullDate: boolean) => {
    const acc = accountMap[tx.accountId];
    const cat = tx.categoryId ? categoryMap[tx.categoryId] : undefined;
    const isConfirming = confirmDeleteId === tx.id;
    const txDate = new Date(tx.date);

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
                <p className="text-sm font-medium text-slate-800 truncate">{tx.description}</p>
                {tx.status === 'pending' && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-medium">
                    معلق
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500 truncate">
                {cat ? `${cat.name} • ` : ''}
                {acc?.name ?? ''}
                {tx.quantity ? ` • ${toPersianDigits(tx.quantity)} ${tx.unit ?? ''}` : ''}
                {' • '}
                {showFullDate
                  ? `${formatReadableDate(txDate, calendarMode)}، ${toPersianDigits(formatTimeHHMM(txDate))}`
                  : `ساعت ${toPersianDigits(formatTimeHHMM(txDate))}`}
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
              onClick={() => onEditTransaction(tx)}
              title="ویرایش تراکنش"
              className="p-1.5 rounded-lg text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 cursor-pointer"
            >
              <Pencil className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setConfirmDeleteId(isConfirming ? null : tx.id)}
              title="حذف تراکنش"
              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {isConfirming && (
          <div className="flex flex-wrap items-center justify-between gap-2 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2 text-xs text-rose-900">
            <span>تراکنش «{tx.description}» حذف شود؟</span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setConfirmDeleteId(null)}
                className="px-2.5 py-1 rounded-lg bg-white border border-rose-200 text-slate-700 cursor-pointer"
              >
                انصراف
              </button>
              <button
                type="button"
                onClick={async () => {
                  await deleteTransaction(tx.id);
                  setConfirmDeleteId(null);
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
  };

  return (
    <div className="space-y-5">
      {/* نوار بالای صفحه: سوییچ نمای تقویم / همه تراکنش‌ها + شمسی/میلادی */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl bg-white border border-slate-200 p-1 shadow-xs">
          <button
            type="button"
            onClick={() => setSubTab('calendar')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
              subTab === 'calendar'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <CalendarIcon className="w-4 h-4" />
            <span>نمای تقویم</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('list')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
              subTab === 'list'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <List className="w-4 h-4" />
            <span>همه تراکنش‌ها ({toPersianDigits(transactions.length)})</span>
          </button>
        </div>

        <div className="inline-flex rounded-xl bg-slate-200/70 p-1 text-xs">
          <button
            type="button"
            onClick={() => handleSwitchCalendarMode('jalali')}
            className={`px-3 py-1 rounded-lg font-medium cursor-pointer ${
              calendarMode === 'jalali' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            شمسی
          </button>
          <button
            type="button"
            onClick={() => handleSwitchCalendarMode('gregorian')}
            className={`px-3 py-1 rounded-lg font-medium cursor-pointer ${
              calendarMode === 'gregorian' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            میلادی
          </button>
        </div>
      </div>

      {subTab === 'calendar' ? (
        <div className="space-y-5">
          {/* خلاصه ماه نمایش‌داده‌شده */}
          <div className="grid grid-cols-3 gap-3">
            <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-xs">
              <p className="text-[11px] text-slate-500">درآمد این ماه</p>
              <p
                className={`text-sm sm:text-base font-bold text-emerald-600 mt-0.5 ${
                  privacyMode ? 'blur-md select-none' : ''
                }`}
              >
                {formatToman(viewedMonthSummary.income)}
              </p>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-xs">
              <p className="text-[11px] text-slate-500">هزینه این ماه</p>
              <p
                className={`text-sm sm:text-base font-bold text-rose-600 mt-0.5 ${
                  privacyMode ? 'blur-md select-none' : ''
                }`}
              >
                {formatToman(viewedMonthSummary.expense)}
              </p>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-xs">
              <p className="text-[11px] text-slate-500">تراز ماه</p>
              <p
                className={`text-sm sm:text-base font-bold mt-0.5 ${
                  viewedMonthSummary.net >= 0 ? 'text-slate-900' : 'text-rose-600'
                } ${privacyMode ? 'blur-md select-none' : ''}`}
              >
                {formatToman(viewedMonthSummary.net)}
              </p>
            </div>
          </div>

          {/* شبکه تقویم ماهانه */}
          <section className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    const prev = shiftMonth(viewYear, viewMonth, -1);
                    setViewYear(prev.year);
                    setViewMonth(prev.month);
                  }}
                  className="p-2 rounded-xl hover:bg-slate-100 text-slate-600 cursor-pointer"
                  title="ماه قبل"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const next = shiftMonth(viewYear, viewMonth, 1);
                    setViewYear(next.year);
                    setViewMonth(next.month);
                  }}
                  className="p-2 rounded-xl hover:bg-slate-100 text-slate-600 cursor-pointer"
                  title="ماه بعد"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
              </div>

              <h3 className="font-bold text-sm sm:text-base text-slate-800">
                {getMonthLabel(viewYear, viewMonth, calendarMode)}
              </h3>

              <button
                type="button"
                onClick={handleJumpToday}
                className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-emerald-50 hover:text-emerald-700 text-xs font-medium text-slate-700 cursor-pointer"
              >
                امروز
              </button>
            </div>

            <div className="grid grid-cols-7 gap-1.5 text-center text-xs font-medium text-slate-400">
              {PERSIAN_WEEKDAYS_SHORT.map((wd) => (
                <div key={wd} className="py-1">
                  {wd}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1.5">
              {gridCells.map((cell) => {
                const bucket = dayBuckets.get(cell.dateKey);
                const isSelected = cell.dateKey === selectedDateKey;
                const isToday = cell.dateKey === todayKey;

                return (
                  <button
                    key={cell.dateKey}
                    type="button"
                    onClick={() => setSelectedDate(cell.date)}
                    className={`min-h-[60px] sm:min-h-[72px] p-1.5 rounded-xl border text-right flex flex-col justify-between transition-all cursor-pointer ${
                      isSelected
                        ? 'border-emerald-600 bg-emerald-50/70 ring-1 ring-emerald-500'
                        : isToday
                          ? 'border-emerald-300 bg-emerald-50/30'
                          : cell.inCurrentMonth
                            ? 'border-slate-100 bg-white hover:border-slate-300'
                            : 'border-transparent bg-slate-50/50 opacity-50'
                    }`}
                  >
                    <div className="flex items-center justify-between w-full">
                      <span
                        className={`text-xs font-bold ${
                          isSelected
                            ? 'text-emerald-700'
                            : isToday
                              ? 'text-emerald-600'
                              : 'text-slate-700'
                        }`}
                      >
                        {calendarMode === 'jalali'
                          ? toPersianDigits(cell.dayNumber)
                          : cell.dayNumber}
                      </span>
                      {bucket && bucket.items.length > 0 && (
                        <span className="text-[10px] px-1.5 rounded-full bg-slate-100 text-slate-600 font-medium">
                          {toPersianDigits(bucket.items.length)}
                        </span>
                      )}
                    </div>

                    {bucket && (
                      <div className="space-y-0.5 w-full">
                        {bucket.income > 0 && (
                          <div className="flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                            <span
                              className={`hidden sm:inline text-[10px] text-emerald-700 truncate ${
                                privacyMode ? 'blur-xs select-none' : ''
                              }`}
                            >
                              +{formatNumber(bucket.income)}
                            </span>
                          </div>
                        )}
                        {bucket.expense > 0 && (
                          <div className="flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0" />
                            <span
                              className={`hidden sm:inline text-[10px] text-rose-700 truncate ${
                                privacyMode ? 'blur-xs select-none' : ''
                              }`}
                            >
                              −{formatNumber(bucket.expense)}
                            </span>
                          </div>
                        )}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </section>

          {/* پنل جزئیات روز انتخاب‌شده */}
          <section className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="px-4 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 className="font-bold text-sm text-slate-800">
                  تراکنش‌های {formatReadableDate(selectedDate, calendarMode)}
                </h4>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  {calendarMode === 'jalali'
                    ? `میلادی: ${formatReadableDate(selectedDate, 'gregorian')}`
                    : `شمسی: ${formatReadableDate(selectedDate, 'jalali')}`}
                </p>
              </div>

              <button
                type="button"
                onClick={() => onAddForDate(selectedDate)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>ثبت تراکنش در این روز</span>
              </button>
            </div>

            {!selectedDayBucket || selectedDayBucket.items.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400 space-y-2">
                <p>در این تاریخ تراکنشی ثبت نشده است.</p>
                <p className="text-[11px]">
                  با زدن دکمه «ثبت تراکنش در این روز»، تاریخ به‌صورت خودکار روی همین روز تنظیم
                  می‌شود.
                </p>
              </div>
            ) : (
              <>
                <div className="px-4 py-2 bg-slate-50 border-b border-slate-100 flex flex-wrap items-center gap-4 text-xs">
                  {selectedDayBucket.income > 0 && (
                    <span className="text-emerald-700">
                      درآمد:{' '}
                      <strong className={privacyMode ? 'blur-sm select-none' : ''}>
                        {formatToman(selectedDayBucket.income)}
                      </strong>
                    </span>
                  )}
                  {selectedDayBucket.expense > 0 && (
                    <span className="text-rose-700">
                      هزینه:{' '}
                      <strong className={privacyMode ? 'blur-sm select-none' : ''}>
                        {formatToman(selectedDayBucket.expense)}
                      </strong>
                    </span>
                  )}
                </div>
                <div className="divide-y divide-slate-100">
                  {selectedDayBucket.items.map((tx) => renderTransactionRow(tx, false))}
                </div>
              </>
            )}
          </section>
        </div>
      ) : (
        /* نمای همه تراکنش‌ها با جستجو و فیلتر */
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="relative sm:col-span-2">
                <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="جستجو در شرح، یادداشت، دسته‌بندی یا حساب..."
                  className="w-full rounded-xl border border-slate-300 pr-9 pl-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <select
                value={accountFilter}
                onChange={(e) => setAccountFilter(e.target.value)}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                <option value="all">همه حساب‌ها</option>
                {accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex rounded-xl bg-slate-100 p-0.5 text-xs">
                {(
                  [
                    { id: 'all', label: 'همه' },
                    { id: 'expense', label: 'هزینه' },
                    { id: 'income', label: 'درآمد' },
                    { id: 'transfer', label: 'انتقال' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setTypeFilter(opt.id)}
                    className={`px-3 py-1 rounded-lg font-medium cursor-pointer ${
                      typeFilter === opt.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <span className="text-[11px] text-slate-500">
                {toPersianDigits(filteredTransactions.length)} تراکنش یافت شد
              </span>
            </div>
          </div>

          <section className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            {filteredTransactions.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">
                تراکنشی با این فیلترها پیدا نشد.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {filteredTransactions.map((tx) => renderTransactionRow(tx, true))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
