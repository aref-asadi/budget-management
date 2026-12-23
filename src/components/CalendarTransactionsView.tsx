import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Pencil, Plus, Trash2 } from 'lucide-react';
import { createTransaction, deleteTransaction, searchItemHistory } from '../db/database';
import type {
  Category,
  FixedAccountId,
  ItemHistory,
  Transaction,
  TransactionType,
} from '../types/finance';
import { FIXED_ACCOUNTS } from '../types/finance';
import {
  formatAmountInput,
  formatNumber,
  formatToman,
  parseNumericInput,
  toPersianDigits,
} from '../utils/format';
import {
  buildMonthGrid,
  formatReadableDate,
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
  categories: Category[];
  privacyMode: boolean;
  onEditTransaction: (transaction: Transaction) => void;
}

export default function CalendarTransactionsView({
  transactions,
  categories,
  privacyMode,
  onEditTransaction,
}: CalendarTransactionsViewProps) {
  const [calendarMode, setCalendarMode] = useState<CalendarMode>(() => getStoredCalendarMode());
  const [selectedDate, setSelectedDate] = useState(() => new Date());
  const [viewMonth, setViewMonth] = useState<{ year: number; month: number }>(() => {
    const { year, month } = getDateParts(new Date(), calendarMode);
    return { year, month };
  });
  const [type, setType] = useState<TransactionType>('expense');
  const [accountId, setAccountId] = useState<FixedAccountId>('current');
  const [categoryId, setCategoryId] = useState('');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [suggestions, setSuggestions] = useState<ItemHistory[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [error, setError] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const descriptionInputRef = useRef<HTMLInputElement | null>(null);

  const todayKey = getLocalDateKey(new Date());
  const selectedKey = getLocalDateKey(selectedDate);
  const gridCells = useMemo(
    () => buildMonthGrid(viewMonth.year, viewMonth.month, calendarMode),
    [viewMonth, calendarMode]
  );
  const buckets = useMemo(() => {
    const result = new Map<string, { income: number; expense: number; items: Transaction[] }>();
    for (const transaction of transactions) {
      const current = result.get(transaction.date) ?? { income: 0, expense: 0, items: [] };
      if (transaction.status === 'completed') {
        current[transaction.type] += transaction.amount;
      }
      current.items.push(transaction);
      result.set(transaction.date, current);
    }
    for (const bucket of result.values()) {
      bucket.items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }
    return result;
  }, [transactions]);
  const selectedDay = buckets.get(selectedKey) ?? { income: 0, expense: 0, items: [] };
  const categoriesForType = categories.filter((category) => category.type === type);
  const categoryMap = useMemo(
    () => Object.fromEntries(categories.map((category) => [category.id, category.name])),
    [categories]
  );

  useEffect(() => {
    let cancelled = false;
    searchItemHistory(description, 5).then((items) => {
      if (!cancelled) setSuggestions(items);
    });
    return () => {
      cancelled = true;
    };
  }, [description]);

  const changeCalendarMode = (mode: CalendarMode) => {
    setCalendarMode(mode);
    setViewMonth(getDateParts(selectedDate, mode));
  };
  const goToToday = () => {
    const today = new Date();
    setSelectedDate(today);
    setViewMonth(getDateParts(today, calendarMode));
  };

  const addTransaction = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    const parsedAmount = parseNumericInput(amount);
    if (!parsedAmount || !description.trim()) {
      setError('شرح و مبلغ را وارد کنید.');
      return;
    }
    await createTransaction({
      type,
      status: 'completed',
      amount: parsedAmount,
      date: selectedKey,
      accountId,
      categoryId: categoryId || undefined,
      description: description.trim(),
    });
    setDescription('');
    setAmount('');
    setShowSuggestions(false);
    descriptionInputRef.current?.focus();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex min-h-11 rounded-xl bg-slate-200 p-1">
          {(['jalali', 'gregorian'] as const).map((mode) => (
            <button key={mode} type="button" onClick={() => changeCalendarMode(mode)} className={`rounded-lg px-4 text-sm font-medium cursor-pointer ${calendarMode === mode ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-700'}`}>
              {mode === 'jalali' ? 'تقویم شمسی' : 'تقویم میلادی'}
            </button>
          ))}
        </div>
        <button type="button" onClick={goToToday} className="min-h-11 rounded-xl border border-emerald-700 px-4 text-base font-bold text-emerald-800 cursor-pointer">
          برو به امروز
        </button>
      </div>

      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setViewMonth(shiftMonth(viewMonth.year, viewMonth.month, -1))}
            aria-label="ماه قبل"
            className="min-h-11 min-w-11 rounded-xl border border-slate-300 text-slate-800 cursor-pointer"
          >
            <ChevronRight className="mx-auto h-5 w-5" />
          </button>
          <h3 className="text-xl font-bold text-slate-900">
            {getMonthLabel(viewMonth.year, viewMonth.month, calendarMode)}
          </h3>
          <button
            type="button"
            onClick={() => setViewMonth(shiftMonth(viewMonth.year, viewMonth.month, 1))}
            aria-label="ماه بعد"
            className="min-h-11 min-w-11 rounded-xl border border-slate-300 text-slate-800 cursor-pointer"
          >
            <ChevronLeft className="mx-auto h-5 w-5" />
          </button>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center text-sm font-bold text-slate-700">
          {PERSIAN_WEEKDAYS_SHORT.map((weekday) => <div key={weekday} className="py-2">{weekday}</div>)}
        </div>
        <div className="grid grid-cols-7 gap-1.5">
          {gridCells.map((cell) => {
            const bucket = buckets.get(cell.dateKey);
            const selected = cell.dateKey === selectedKey;
            return (
              <button
                key={cell.dateKey}
                type="button"
                onClick={() => {
                  setSelectedDate(cell.date);
                  if (!cell.inCurrentMonth) {
                    setViewMonth(getDateParts(cell.date, calendarMode));
                  }
                }}
                aria-pressed={selected}
                className={`min-h-[76px] rounded-xl border p-1.5 text-right cursor-pointer sm:min-h-24 sm:p-2 ${
                  selected
                    ? 'border-emerald-700 bg-emerald-50 ring-2 ring-emerald-600'
                    : cell.dateKey === todayKey
                      ? 'border-sky-600 bg-sky-50'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                } ${cell.inCurrentMonth ? '' : 'text-slate-400'}`}
              >
                <span className="text-base font-bold">
                  {calendarMode === 'jalali' ? toPersianDigits(cell.dayNumber) : cell.dayNumber}
                </span>
                {bucket && (
                  <span className="mt-1 block space-y-0.5 text-[11px] leading-4">
                    {bucket.income > 0 && <span className={`block truncate font-medium text-emerald-800 ${privacyMode ? 'blur-sm' : ''}`}>+{formatNumber(bucket.income)}</span>}
                    {bucket.expense > 0 && <span className={`block truncate font-medium text-rose-800 ${privacyMode ? 'blur-sm' : ''}`}>−{formatNumber(bucket.expense)}</span>}
                    {!bucket.income && !bucket.expense && <span className="block text-slate-500">{toPersianDigits(bucket.items.length)} مورد</span>}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </section>

      <section className="space-y-4 overflow-visible rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-lg font-bold text-slate-900">تراکنش‌های {formatReadableDate(selectedDate, calendarMode)}</h3>
            <p className="text-sm text-slate-600">تاریخ ردیف ثبت سریع روی این روز قفل است.</p>
          </div>
          <div className="flex flex-wrap gap-3 text-sm font-medium">
            <span className={`text-emerald-800 ${privacyMode ? 'blur-sm' : ''}`}>درآمد: {formatToman(selectedDay.income)}</span>
            <span className={`text-rose-800 ${privacyMode ? 'blur-sm' : ''}`}>هزینه: {formatToman(selectedDay.expense)}</span>
            <span className={`${selectedDay.income >= selectedDay.expense ? 'text-sky-800' : 'text-rose-800'} ${privacyMode ? 'blur-sm' : ''}`}>
              خالص: {formatToman(selectedDay.income - selectedDay.expense)}
            </span>
          </div>
        </div>

        <form onSubmit={addTransaction} className="grid gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 lg:grid-cols-[120px_140px_1fr_1.3fr_1fr_auto]">
          <label className="text-sm font-bold text-slate-800">
            نوع
            <select value={type} onChange={(event) => { setType(event.target.value as TransactionType); setCategoryId(''); }} className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-2">
              <option value="expense">هزینه</option><option value="income">درآمد</option>
            </select>
          </label>
          <label className="text-sm font-bold text-slate-800">
            حساب
            <select value={accountId} onChange={(event) => setAccountId(event.target.value as FixedAccountId)} className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-2">
              <option value="current">جاری</option><option value="savings">پس‌انداز</option>
            </select>
          </label>
          <label className="text-sm font-bold text-slate-800">
            دسته‌بندی
            <select value={categoryId} onChange={(event) => setCategoryId(event.target.value)} className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-2">
              <option value="">بدون دسته‌بندی</option>
              {categoriesForType.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
            </select>
          </label>
          <label className="relative text-sm font-bold text-slate-800">
            شرح
            <input ref={descriptionInputRef} value={description} onFocus={() => setShowSuggestions(true)} onBlur={() => setTimeout(() => setShowSuggestions(false), 150)} onChange={(event) => { setDescription(event.target.value); setShowSuggestions(true); }} className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3" placeholder="شرح کوتاه" />
            {showSuggestions && suggestions.length > 0 && (
              <div className="absolute inset-x-0 top-full z-20 mt-1 rounded-xl border bg-white shadow-lg">
                {suggestions.map((item) => <button key={item.id} type="button" onMouseDown={() => { setDescription(item.title); if (item.lastCategoryId) setCategoryId(item.lastCategoryId); }} className="min-h-11 w-full px-3 text-right text-sm hover:bg-emerald-50 cursor-pointer">{item.title}</button>)}
              </div>
            )}
          </label>
          <label className="text-sm font-bold text-slate-800">
            مبلغ (تومان)
            <input value={amount} onChange={(event) => setAmount(formatAmountInput(event.target.value))} inputMode="numeric" dir="ltr" className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-left" placeholder="۰" />
          </label>
          <button type="submit" className="min-h-11 self-end rounded-xl bg-emerald-700 px-4 text-sm font-bold text-white cursor-pointer"><Plus className="inline h-4 w-4" /> ثبت</button>
          {error && <p role="alert" className="text-sm font-medium text-rose-800 lg:col-span-full">{error}</p>}
        </form>

        {selectedDay.items.length === 0 ? (
          <p className="rounded-xl bg-slate-50 p-5 text-center text-base text-slate-600">برای این روز تراکنشی ثبت نشده است.</p>
        ) : (
          <div className="divide-y divide-slate-200">
            {selectedDay.items.map((transaction) => (
              <div key={transaction.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <p className="text-base font-bold text-slate-900">{transaction.description}</p>
                  <p className="text-sm text-slate-600">
                    {FIXED_ACCOUNTS[transaction.accountId].label}
                    {transaction.categoryId ? ` · ${categoryMap[transaction.categoryId] ?? ''}` : ''}
                    {transaction.status === 'pending' ? ' · معلق' : ''}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <strong className={`text-base ${transaction.type === 'income' ? 'text-emerald-800' : 'text-rose-800'} ${privacyMode ? 'blur-sm' : ''}`}>
                    {transaction.type === 'income' ? '+' : '−'} {formatToman(transaction.amount)}
                  </strong>
                  <button type="button" onClick={() => onEditTransaction(transaction)} className="min-h-11 inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 text-sm cursor-pointer"><Pencil className="h-4 w-4" /> ویرایش</button>
                  <button type="button" onClick={() => setConfirmDeleteId(confirmDeleteId === transaction.id ? null : transaction.id)} className="min-h-11 inline-flex items-center gap-1.5 rounded-lg border border-rose-300 px-3 text-sm text-rose-800 cursor-pointer"><Trash2 className="h-4 w-4" /> حذف</button>
                </div>
                {confirmDeleteId === transaction.id && (
                  <div className="flex w-full flex-wrap items-center justify-between gap-2 rounded-lg bg-rose-50 p-3 text-sm text-rose-900">
                    <span>«{transaction.description}» حذف شود؟</span>
                    <div className="flex gap-2">
                      <button type="button" onClick={() => setConfirmDeleteId(null)} className="min-h-11 rounded-lg border bg-white px-3 cursor-pointer">انصراف</button>
                      <button type="button" onClick={async () => { await deleteTransaction(transaction.id); setConfirmDeleteId(null); }} className="min-h-11 rounded-lg bg-rose-700 px-3 font-bold text-white cursor-pointer">بله، حذف شود</button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
