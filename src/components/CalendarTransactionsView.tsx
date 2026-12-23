import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Pencil, Plus, Trash2 } from 'lucide-react';
import {
  createTransaction,
  deleteTransaction,
  getSuggestedUnits,
  searchItemHistory,
} from '../db/database';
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
  formatCompactMoney,
  formatMoney,
  fromInputAmount,
  getCurrencyLabel,
  normalizePersianText,
  parseNumericInput,
  toPersianDigits,
  type CurrencyMode,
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
  currency: CurrencyMode;
  onEditTransaction: (transaction: Transaction) => void;
}

export default function CalendarTransactionsView({
  transactions,
  categories,
  privacyMode,
  currency,
  onEditTransaction,
}: CalendarTransactionsViewProps) {
  const [calendarMode, setCalendarMode] = useState<CalendarMode>(() => getStoredCalendarMode());
  const [selectedDate, setSelectedDate] = useState(() => new Date());
  const [viewMonth, setViewMonth] = useState<{ year: number; month: number }>(() => {
    const { year, month } = getDateParts(new Date(), calendarMode);
    return { year, month };
  });

  // ترتیب فیلدها همسان با صفحه ثبت: نوع -> حساب -> دسته‌بندی -> شرح -> مبلغ -> مقدار و واحد
  const [type, setType] = useState<TransactionType>('expense');
  const [accountId, setAccountId] = useState<FixedAccountId>('current');
  const [categoryId, setCategoryId] = useState('');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [quantityInput, setQuantityInput] = useState('');
  const [unit, setUnit] = useState('');

  const [suggestions, setSuggestions] = useState<ItemHistory[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [unitSuggestions, setUnitSuggestions] = useState<string[]>([]);
  const [showUnitSuggestions, setShowUnitSuggestions] = useState(false);
  const [error, setError] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const descriptionInputRef = useRef<HTMLInputElement | null>(null);

  const todayKey = getLocalDateKey(new Date());
  const selectedKey = getLocalDateKey(selectedDate);
  const gridCells = useMemo(
    () => buildMonthGrid(viewMonth.year, viewMonth.month, calendarMode),
    [viewMonth, calendarMode]
  );

  const filteredUnits = useMemo(() => {
    const q = normalizePersianText(unit);
    if (!q) return unitSuggestions.slice(0, 8);
    return unitSuggestions
      .filter((u) => normalizePersianText(u).includes(q))
      .slice(0, 8);
  }, [unit, unitSuggestions]);

  const parsedAmountToman = fromInputAmount(parseNumericInput(amount), currency);
  const parsedQuantity = parseNumericInput(quantityInput);
  const computedUnitPriceToman =
    parsedAmountToman > 0 && parsedQuantity > 0
      ? Math.round(parsedAmountToman / parsedQuantity)
      : null;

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
    getSuggestedUnits().then(setUnitSuggestions);
  }, []);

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
    if (!parsedAmountToman || !description.trim()) {
      setError('شرح و مبلغ را وارد کنید.');
      return;
    }
    await createTransaction({
      type,
      status: 'completed',
      amount: parsedAmountToman,
      date: selectedKey,
      accountId,
      categoryId: categoryId || undefined,
      description: description.trim(),
      quantity: parsedQuantity > 0 ? parsedQuantity : undefined,
      unit: unit.trim() || undefined,
    });
    setDescription('');
    setAmount('');
    setQuantityInput('');
    setUnit('');
    setShowSuggestions(false);
    setShowUnitSuggestions(false);
    getSuggestedUnits().then(setUnitSuggestions);
    descriptionInputRef.current?.focus();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-xl bg-slate-200/80 p-1">
          {(['jalali', 'gregorian'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => changeCalendarMode(mode)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer ${
                calendarMode === mode ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-700'
              }`}
            >
              {mode === 'jalali' ? 'تقویم شمسی' : 'تقویم میلادی'}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={goToToday}
          className="rounded-xl border border-emerald-700 px-3.5 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-50 cursor-pointer"
        >
          برو به امروز
        </button>
      </div>

      {/* شبکه تقویم ماهانه */}
      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setViewMonth(shiftMonth(viewMonth.year, viewMonth.month, -1))}
            aria-label="ماه قبل"
            className="h-9 w-9 rounded-xl border border-slate-300 text-slate-800 hover:bg-slate-50 cursor-pointer"
          >
            <ChevronRight className="mx-auto h-4 w-4" />
          </button>
          <h3 className="text-base font-bold text-slate-900">
            {getMonthLabel(viewMonth.year, viewMonth.month, calendarMode)}
          </h3>
          <button
            type="button"
            onClick={() => setViewMonth(shiftMonth(viewMonth.year, viewMonth.month, 1))}
            aria-label="ماه بعد"
            className="h-9 w-9 rounded-xl border border-slate-300 text-slate-800 hover:bg-slate-50 cursor-pointer"
          >
            <ChevronLeft className="mx-auto h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-7 gap-1 text-center text-xs font-bold text-slate-600">
          {PERSIAN_WEEKDAYS_SHORT.map((weekday) => (
            <div key={weekday} className="py-1">
              {weekday}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1">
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
                className={`min-h-[64px] sm:min-h-[76px] rounded-xl border p-1 sm:p-1.5 text-right flex flex-col justify-between cursor-pointer transition-colors ${
                  selected
                    ? 'border-emerald-700 bg-emerald-50 ring-1 ring-emerald-600'
                    : cell.dateKey === todayKey
                      ? 'border-sky-500 bg-sky-50/70'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                } ${cell.inCurrentMonth ? '' : 'opacity-45'}`}
              >
                <span className="text-xs sm:text-sm font-bold leading-none">
                  {calendarMode === 'jalali' ? toPersianDigits(cell.dayNumber) : cell.dayNumber}
                </span>
                {bucket && (
                  <span className="mt-1 block space-y-0.5 text-[10px] leading-tight">
                    {bucket.income > 0 && (
                      <span
                        className={`block truncate font-semibold text-emerald-700 ${
                          privacyMode ? 'blur-xs select-none' : ''
                        }`}
                      >
                        +{formatCompactMoney(bucket.income, currency)}
                      </span>
                    )}
                    {bucket.expense > 0 && (
                      <span
                        className={`block truncate font-semibold text-rose-700 ${
                          privacyMode ? 'blur-xs select-none' : ''
                        }`}
                      >
                        −{formatCompactMoney(bucket.expense, currency)}
                      </span>
                    )}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* پنل ثبت سریع و لیست تراکنش‌های روز انتخاب‌شده */}
      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-slate-900">
              تراکنش‌های {formatReadableDate(selectedDate, calendarMode)}
            </h3>
            <p className="text-xs text-slate-500">تاریخ ثبت سریع روی این روز قفل است.</p>
          </div>
          <div className="flex flex-wrap gap-2.5 text-xs font-semibold">
            <span className={`text-emerald-700 ${privacyMode ? 'blur-sm' : ''}`}>
              درآمد: {formatMoney(selectedDay.income, currency)}
            </span>
            <span className={`text-rose-700 ${privacyMode ? 'blur-sm' : ''}`}>
              هزینه: {formatMoney(selectedDay.expense, currency)}
            </span>
            <span
              className={`${
                selectedDay.income >= selectedDay.expense ? 'text-sky-700' : 'text-rose-700'
              } ${privacyMode ? 'blur-sm' : ''}`}
            >
              خالص: {formatMoney(selectedDay.income - selectedDay.expense, currency)}
            </span>
          </div>
        </div>

        {/* ردیف ثبت سریع اکسلی با ترتیب یکسان و لیست پیشنهادی برای شرح و واحد */}
        <form
          onSubmit={addTransaction}
          className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/70 p-2.5"
        >
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-[100px_115px_1fr_1.2fr_1fr_auto]">
            <label className="text-xs font-bold text-slate-700">
              نوع
              <select
                value={type}
                onChange={(event) => {
                  setType(event.target.value as TransactionType);
                  setCategoryId('');
                }}
                className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-2 text-xs font-normal"
              >
                <option value="expense">هزینه</option>
                <option value="income">درآمد</option>
              </select>
            </label>

            <label className="text-xs font-bold text-slate-700">
              حساب
              <select
                value={accountId}
                onChange={(event) => setAccountId(event.target.value as FixedAccountId)}
                className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-2 text-xs font-normal"
              >
                <option value="current">جاری</option>
                <option value="savings">پس‌انداز</option>
              </select>
            </label>

            <label className="col-span-2 lg:col-span-1 text-xs font-bold text-slate-700">
              دسته‌بندی
              <select
                value={categoryId}
                onChange={(event) => setCategoryId(event.target.value)}
                className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-2 text-xs font-normal"
              >
                <option value="">بدون دسته‌بندی</option>
                {categoriesForType.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="relative col-span-2 lg:col-span-1 text-xs font-bold text-slate-700">
              شرح
              <input
                ref={descriptionInputRef}
                value={description}
                onFocus={() => setShowSuggestions(true)}
                onBlur={() => setTimeout(() => setShowSuggestions(false), 150)}
                onChange={(event) => {
                  setDescription(event.target.value);
                  setShowSuggestions(true);
                }}
                className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-normal"
                placeholder="شرح کوتاه"
              />
              {showSuggestions && suggestions.length > 0 && (
                <div className="absolute inset-x-0 top-full z-20 mt-1 rounded-xl border bg-white shadow-lg">
                  {suggestions.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onMouseDown={() => {
                        setDescription(item.title);
                        if (item.lastCategoryId) setCategoryId(item.lastCategoryId);
                        if (item.lastUnit && !unit) setUnit(item.lastUnit);
                        if (item.lastQuantity && !quantityInput) {
                          setQuantityInput(String(item.lastQuantity));
                        }
                        setShowSuggestions(false);
                      }}
                      className="flex w-full items-center justify-between px-3 py-2 text-right text-xs hover:bg-emerald-50 cursor-pointer"
                    >
                      <span>{item.title}</span>
                      {item.lastUnit && (
                        <span className="text-[10px] text-slate-400">{item.lastUnit}</span>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </label>

            <label className="col-span-2 sm:col-span-1 text-xs font-bold text-slate-700">
              مبلغ ({getCurrencyLabel(currency)})
              <input
                value={amount}
                onChange={(event) => setAmount(formatAmountInput(event.target.value))}
                inputMode="numeric"
                dir="ltr"
                className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-left text-xs font-bold"
                placeholder="۰"
              />
            </label>

            <button
              type="submit"
              className="col-span-2 sm:col-span-1 h-9 self-end rounded-lg bg-emerald-700 px-3.5 text-xs font-bold text-white hover:bg-emerald-800 cursor-pointer"
            >
              <Plus className="inline h-3.5 w-3.5 ml-0.5" /> ثبت
            </button>
          </div>

          {/* مقدار و واحد اختیاری با لیست پیشنهادی بازشونده */}
          <div className="grid grid-cols-2 gap-2 sm:max-w-md">
            <input
              type="text"
              inputMode="decimal"
              value={quantityInput}
              onChange={(event) => setQuantityInput(event.target.value)}
              placeholder="مقدار (اختیاری)"
              dir="ltr"
              className="h-8 rounded-lg border border-slate-300/90 bg-white px-2.5 text-left text-xs"
            />
            <div className="relative">
              <input
                type="text"
                value={unit}
                onFocus={() => setShowUnitSuggestions(true)}
                onBlur={() => setTimeout(() => setShowUnitSuggestions(false), 150)}
                onChange={(event) => {
                  setUnit(event.target.value);
                  setShowUnitSuggestions(true);
                }}
                placeholder="واحد (کیلوگرم، عدد...)"
                className="h-8 w-full rounded-lg border border-slate-300/90 bg-white px-2.5 text-xs"
              />
              {showUnitSuggestions && filteredUnits.length > 0 && (
                <div className="absolute inset-x-0 top-full z-20 mt-1 max-h-40 overflow-y-auto divide-y rounded-xl border border-slate-200 bg-white shadow-lg">
                  {filteredUnits.map((suggestedUnit) => (
                    <button
                      key={suggestedUnit}
                      type="button"
                      onMouseDown={() => {
                        setUnit(suggestedUnit);
                        setShowUnitSuggestions(false);
                      }}
                      className={`w-full px-3 py-1.5 text-right text-xs hover:bg-emerald-50 cursor-pointer ${
                        unit === suggestedUnit ? 'bg-emerald-50 font-bold text-emerald-800' : 'text-slate-800'
                      }`}
                    >
                      {suggestedUnit}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {computedUnitPriceToman !== null && (
            <p className="text-[11px] font-medium text-emerald-800">
              قیمت هر {unit.trim() || 'واحد'}: {formatMoney(computedUnitPriceToman, currency)}
            </p>
          )}

          {error && (
            <p role="alert" className="text-xs font-medium text-rose-700">
              {error}
            </p>
          )}
        </form>

        {/* لیست فشرده ۲خطی تراکنش‌های روز */}
        {selectedDay.items.length === 0 ? (
          <p className="rounded-xl bg-slate-50 py-5 text-center text-xs text-slate-500">
            برای این روز تراکنشی ثبت نشده است.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {selectedDay.items.map((transaction) => (
              <div key={transaction.id} className="py-2.5 space-y-1.5">
                {/* خط ۱: شرح + مبلغ */}
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-bold text-slate-900 truncate">
                    {transaction.description}
                    {transaction.status === 'pending' && (
                      <span className="mr-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">
                        معلق
                      </span>
                    )}
                  </p>
                  <strong
                    className={`text-sm shrink-0 ${
                      transaction.type === 'income' ? 'text-emerald-700' : 'text-rose-700'
                    } ${privacyMode ? 'blur-sm select-none' : ''}`}
                  >
                    {transaction.type === 'income' ? '+' : '−'}{' '}
                    {formatMoney(transaction.amount, currency)}
                  </strong>
                </div>

                {/* خط ۲: جزئیات + دکمه‌های فشرده کنارهم */}
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs text-slate-500 truncate">
                    {FIXED_ACCOUNTS[transaction.accountId].label}
                    {transaction.categoryId ? ` · ${categoryMap[transaction.categoryId] ?? ''}` : ''}
                    {transaction.quantity
                      ? ` · ${toPersianDigits(transaction.quantity)} ${transaction.unit ?? ''}`
                      : ''}
                  </p>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onEditTransaction(transaction)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px] text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <Pencil className="h-3 w-3" /> ویرایش
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmDeleteId(confirmDeleteId === transaction.id ? null : transaction.id)
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2 py-1 text-[11px] text-rose-700 hover:bg-rose-50 cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" /> حذف
                    </button>
                  </div>
                </div>

                {confirmDeleteId === transaction.id && (
                  <div className="flex items-center justify-between gap-2 rounded-lg bg-rose-50 px-2.5 py-1.5 text-xs text-rose-900">
                    <span>«{transaction.description}» حذف شود؟</span>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="rounded-md border bg-white px-2 py-1 text-xs cursor-pointer"
                      >
                        انصراف
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteTransaction(transaction.id);
                          setConfirmDeleteId(null);
                        }}
                        className="rounded-md bg-rose-700 px-2 py-1 text-xs font-bold text-white cursor-pointer"
                      >
                        حذف
                      </button>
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
