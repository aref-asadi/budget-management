import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ChevronDown, ChevronUp, Download, Pencil, RotateCcw, Search, Trash2, X } from 'lucide-react';
import { deleteTransaction } from '../db/database';
import type { Category, Transaction } from '../types/finance';
import { FIXED_ACCOUNTS } from '../types/finance';
import { exportTransactionsCsv } from '../utils/backup';
import {
  formatCompactNumber,
  formatMoney,
  normalizePersianText,
  toDisplayAmount,
  toPersianDigits,
  type CurrencyMode,
} from '../utils/format';
import {
  dateFromParts,
  formatReadableDate,
  getDateParts,
  getJalaliMonthLength,
  getLocalDateKey,
  getStoredCalendarMode,
  JALALI_MONTH_NAMES,
  shiftMonth,
  type CalendarMode,
} from '../utils/jalali';
import DateOnlyPicker from './DateOnlyPicker';

interface ReportsViewProps {
  transactions: Transaction[];
  categories: Category[];
  privacyMode: boolean;
  currency: CurrencyMode;
  onEditTransaction: (transaction: Transaction) => void;
}

type DatePreset = 'this_month' | 'last_month' | 'this_year' | 'all' | 'custom';
type TypeFilter = 'all' | 'income' | 'expense';

const DATE_PRESET_LABELS: Record<DatePreset, string> = {
  this_month: 'این ماه',
  last_month: 'ماه قبل',
  this_year: 'امسال',
  all: 'همه زمان‌ها',
  custom: 'بازه دلخواه',
};

function getPresetRange(preset: DatePreset): { start: string | null; end: string | null } {
  const now = new Date();
  const parts = getDateParts(now, 'jalali');
  if (preset === 'all') return { start: null, end: null };
  if (preset === 'this_month') {
    return {
      start: getLocalDateKey(dateFromParts(parts.year, parts.month, 1, 'jalali')),
      end: getLocalDateKey(
        dateFromParts(parts.year, parts.month, getJalaliMonthLength(parts.year, parts.month), 'jalali')
      ),
    };
  }
  if (preset === 'last_month') {
    const previous = shiftMonth(parts.year, parts.month, -1);
    return {
      start: getLocalDateKey(dateFromParts(previous.year, previous.month, 1, 'jalali')),
      end: getLocalDateKey(
        dateFromParts(
          previous.year,
          previous.month,
          getJalaliMonthLength(previous.year, previous.month),
          'jalali'
        )
      ),
    };
  }
  if (preset === 'this_year') {
    return {
      start: getLocalDateKey(dateFromParts(parts.year, 1, 1, 'jalali')),
      end: getLocalDateKey(
        dateFromParts(parts.year, 12, getJalaliMonthLength(parts.year, 12), 'jalali')
      ),
    };
  }
  return { start: null, end: null };
}

function dateLabel(dateKey: string, mode: CalendarMode): string {
  const [year, month, day] = dateKey.split('-').map(Number);
  return formatReadableDate(new Date(year, month - 1, day, 12), mode);
}

export default function ReportsView({
  transactions,
  categories,
  privacyMode,
  currency,
  onEditTransaction,
}: ReportsViewProps) {
  const [calendarMode, setCalendarMode] = useState<CalendarMode>(() => getStoredCalendarMode());
  const [datePreset, setDatePreset] = useState<DatePreset>('this_month');
  const [customStart, setCustomStart] = useState(
    () => new Date(new Date().getFullYear(), new Date().getMonth(), 1, 12)
  );
  const [customEnd, setCustomEnd] = useState(() => new Date());
  const [accountFilter, setAccountFilter] = useState<'all' | 'current' | 'savings'>('all');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [categoryPickerOpen, setCategoryPickerOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const presetRange = useMemo(() => getPresetRange(datePreset), [datePreset]);
  const customStartKey = getLocalDateKey(customStart);
  const customEndKey = getLocalDateKey(customEnd);
  const start =
    datePreset === 'custom'
      ? customStartKey <= customEndKey
        ? customStartKey
        : customEndKey
      : presetRange.start;
  const end =
    datePreset === 'custom'
      ? customStartKey <= customEndKey
        ? customEndKey
        : customStartKey
      : presetRange.end;

  const categoryMap = useMemo(
    () => Object.fromEntries(categories.map((category) => [category.id, category])),
    [categories]
  );

  const expenseCategories = useMemo(
    () => categories.filter((c) => c.type === 'expense'),
    [categories]
  );
  const incomeCategories = useMemo(
    () => categories.filter((c) => c.type === 'income'),
    [categories]
  );

  const toggleCategory = (id: string) => {
    setSelectedCategories((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleTypeChange = (nextType: TypeFilter) => {
    setTypeFilter(nextType);
    if (nextType !== 'all') {
      setSelectedCategories((prev) =>
        prev.filter((id) => id === 'uncategorized' || categoryMap[id]?.type === nextType)
      );
    }
  };

  const filtered = useMemo(() => {
    const query = normalizePersianText(search);
    return [...transactions]
      .filter((transaction) => {
        if (start && transaction.date < start) return false;
        if (end && transaction.date > end) return false;
        if (accountFilter !== 'all' && transaction.accountId !== accountFilter) return false;
        if (typeFilter !== 'all' && transaction.type !== typeFilter) return false;
        if (selectedCategories.length > 0) {
          const catKey = transaction.categoryId ?? 'uncategorized';
          if (!selectedCategories.includes(catKey)) return false;
        }
        if (query && !normalizePersianText(transaction.description).includes(query)) return false;
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  }, [transactions, start, end, accountFilter, typeFilter, selectedCategories, search]);

  const totals = useMemo(() => {
    const accounts = {
      current: { income: 0, expense: 0 },
      savings: { income: 0, expense: 0 },
    };
    let income = 0;
    let expense = 0;
    for (const transaction of filtered) {
      if (transaction.status !== 'completed') continue;
      accounts[transaction.accountId][transaction.type] += transaction.amount;
      if (transaction.type === 'income') income += transaction.amount;
      else expense += transaction.amount;
    }
    return { income, expense, net: income - expense, accounts };
  }, [filtered]);

  const categoryTotals = useMemo(() => {
    const result = new Map<
      string,
      { id: string; label: string; current: number; savings: number; amount: number }
    >();
    for (const transaction of filtered) {
      if (transaction.status !== 'completed') continue;
      const id = transaction.categoryId ?? 'uncategorized';
      const item = result.get(id) ?? {
        id,
        label: id === 'uncategorized' ? 'بدون دسته‌بندی' : categoryMap[id]?.name ?? 'دسته حذف‌شده',
        current: 0,
        savings: 0,
        amount: 0,
      };
      item[transaction.accountId] += transaction.amount;
      item.amount += transaction.amount;
      result.set(id, item);
    }
    return [...result.values()].sort((a, b) => b.amount - a.amount);
  }, [filtered, categoryMap]);

  const descriptionTotals = useMemo(() => {
    const result = new Map<
      string,
      { key: string; label: string; current: number; savings: number; amount: number; count: number }
    >();
    for (const transaction of filtered) {
      if (transaction.status !== 'completed') continue;
      const clean = transaction.description.trim() || 'بدون شرح';
      const key = normalizePersianText(clean);
      const item = result.get(key) ?? {
        key,
        label: clean,
        current: 0,
        savings: 0,
        amount: 0,
        count: 0,
      };
      item[transaction.accountId] += transaction.amount;
      item.amount += transaction.amount;
      item.count += 1;
      result.set(key, item);
    }
    return [...result.values()].sort((a, b) => b.amount - a.amount);
  }, [filtered]);

  const trend = useMemo(() => {
    const buckets = new Map<string, { period: string; income: number; expense: number }>();
    for (const transaction of filtered) {
      if (transaction.status !== 'completed') continue;
      const [year, month, day] = transaction.date.split('-').map(Number);
      const gregorianDate = new Date(year, month - 1, day, 12);
      const parts = getDateParts(gregorianDate, calendarMode);
      const key =
        calendarMode === 'jalali'
          ? `${parts.year}-${String(parts.month).padStart(2, '0')}`
          : `${year}-${String(month).padStart(2, '0')}`;
      const label =
        calendarMode === 'jalali'
          ? `${JALALI_MONTH_NAMES[parts.month - 1]} ${toPersianDigits(String(parts.year).slice(-2))}`
          : `${parts.year}/${String(month).padStart(2, '0')}`;
      const bucket = buckets.get(key) ?? { period: label, income: 0, expense: 0 };
      bucket[transaction.type] += transaction.amount;
      buckets.set(key, bucket);
    }
    return [...buckets.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([, value]) => value);
  }, [filtered, calendarMode]);

  const hasFilters =
    datePreset !== 'this_month' ||
    accountFilter !== 'all' ||
    typeFilter !== 'all' ||
    selectedCategories.length > 0 ||
    Boolean(search.trim());

  const resetFilters = () => {
    setDatePreset('this_month');
    setAccountFilter('all');
    setTypeFilter('all');
    setSelectedCategories([]);
    setSearch('');
  };

  const formatAxisTick = (val: unknown) =>
    privacyMode ? '' : formatCompactNumber(toDisplayAmount(Number(val ?? 0), currency));

  const selectedCategoryLabel =
    selectedCategories.length === 0
      ? 'همه دسته‌بندی‌ها'
      : selectedCategories.length === 1
        ? selectedCategories[0] === 'uncategorized'
          ? 'بدون دسته‌بندی'
          : categoryMap[selectedCategories[0]]?.name ?? '۱ دسته'
        : `${toPersianDigits(selectedCategories.length)} دسته‌بندی انتخاب‌شده`;

  const categoryChartTitle =
    typeFilter === 'income'
      ? 'درآمد بر اساس دسته‌بندی'
      : typeFilter === 'expense'
        ? 'هزینه بر اساس دسته‌بندی'
        : 'تفکیک بر اساس دسته‌بندی';

  const descriptionChartTitle =
    typeFilter === 'income'
      ? 'درآمد بر اساس شرح‌ها'
      : typeFilter === 'expense'
        ? 'هزینه بر اساس شرح‌ها'
        : 'تفکیک بر اساس شرح‌ها';

  return (
    <div className="space-y-4">
      {/* نوار چسبان فیلترهای فعال برای پاک کردن سریع بدون اسکرول */}
      {hasFilters && (
        <div className="sticky top-14 z-10 flex flex-wrap items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50/95 px-3 py-2 shadow-xs backdrop-blur">
          <span className="text-xs font-bold text-emerald-900 ml-1">فیلتر فعال:</span>
          {datePreset !== 'this_month' && (
            <FilterChip
              label={DATE_PRESET_LABELS[datePreset]}
              onRemove={() => setDatePreset('this_month')}
            />
          )}
          {accountFilter !== 'all' && (
            <FilterChip
              label={accountFilter === 'current' ? 'جاری' : 'پس‌انداز'}
              onRemove={() => setAccountFilter('all')}
            />
          )}
          {typeFilter !== 'all' && (
            <FilterChip
              label={typeFilter === 'income' ? 'درآمد' : 'هزینه'}
              onRemove={() => handleTypeChange('all')}
            />
          )}
          {selectedCategories.map((catId) => (
            <FilterChip
              key={catId}
              label={catId === 'uncategorized' ? 'بدون دسته‌بندی' : categoryMap[catId]?.name ?? 'دسته'}
              onRemove={() => toggleCategory(catId)}
            />
          ))}
          {search.trim() && (
            <FilterChip label={`شرح: ${search.trim()}`} onRemove={() => setSearch('')} />
          )}
          <button
            type="button"
            onClick={resetFilters}
            className="mr-auto inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" /> پاک کردن همه
          </button>
        </div>
      )}

      {/* بخش فیلترهای اصلی */}
      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900">فیلتر گزارش و تراکنش‌ها</h3>
          <div className="flex items-center gap-1.5">
            <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-xs">
              {(['jalali', 'gregorian'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setCalendarMode(mode)}
                  className={`rounded-md px-2.5 py-1 cursor-pointer ${
                    calendarMode === mode ? 'bg-white text-slate-900 shadow-xs font-medium' : 'text-slate-600'
                  }`}
                >
                  {mode === 'jalali' ? 'شمسی' : 'میلادی'}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => exportTransactionsCsv(filtered, categories, currency)}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-bold text-white cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" /> اکسل
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(['this_month', 'last_month', 'this_year', 'all', 'custom'] as const).map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => setDatePreset(preset)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer ${
                datePreset === preset
                  ? 'border-emerald-700 bg-emerald-700 text-white'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              {DATE_PRESET_LABELS[preset]}
            </button>
          ))}
        </div>

        {datePreset === 'custom' && (
          <div className="grid gap-2.5 sm:grid-cols-2">
            <DateOnlyPicker label="از تاریخ" value={customStart} onChange={setCustomStart} mode={calendarMode} />
            <DateOnlyPicker label="تا تاریخ" value={customEnd} onChange={setCustomEnd} mode={calendarMode} />
          </div>
        )}

        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-xs font-bold text-slate-700">
            حساب
            <select
              value={accountFilter}
              onChange={(event) => setAccountFilter(event.target.value as typeof accountFilter)}
              className="mt-1 h-9 w-full rounded-xl border border-slate-300 bg-white px-2.5 text-xs font-normal"
            >
              <option value="all">همه حساب‌ها</option>
              <option value="current">جاری</option>
              <option value="savings">پس‌انداز</option>
            </select>
          </label>

          <label className="text-xs font-bold text-slate-700">
            نوع تراکنش
            <select
              value={typeFilter}
              onChange={(event) => handleTypeChange(event.target.value as TypeFilter)}
              className="mt-1 h-9 w-full rounded-xl border border-slate-300 bg-white px-2.5 text-xs font-normal"
            >
              <option value="all">همه (درآمد و هزینه)</option>
              <option value="expense">فقط هزینه‌ها</option>
              <option value="income">فقط درآمدها</option>
            </select>
          </label>

          {/* انتخابگر چنددسته‌ای با تفکیک درآمد و هزینه */}
          <div className="relative">
            <span className="block text-xs font-bold text-slate-700">دسته‌بندی (چندانتخابی)</span>
            <button
              type="button"
              onClick={() => setCategoryPickerOpen((prev) => !prev)}
              className="mt-1 flex h-9 w-full items-center justify-between rounded-xl border border-slate-300 bg-white px-2.5 text-xs text-slate-800 cursor-pointer"
            >
              <span className="truncate">{selectedCategoryLabel}</span>
              {categoryPickerOpen ? (
                <ChevronUp className="h-4 w-4 text-slate-500 shrink-0" />
              ) : (
                <ChevronDown className="h-4 w-4 text-slate-500 shrink-0" />
              )}
            </button>

            {categoryPickerOpen && (
              <div className="mt-1.5 rounded-xl border border-slate-200 bg-slate-50 p-2.5 space-y-2.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-500">می‌توانید چند دسته را هم‌زمان انتخاب کنید</span>
                  {selectedCategories.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedCategories([])}
                      className="text-rose-700 font-bold cursor-pointer"
                    >
                      پاک کردن دسته‌ها
                    </button>
                  )}
                </div>

                {(typeFilter === 'all' || typeFilter === 'expense') && (
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-bold text-rose-700">دسته‌بندی‌های هزینه</p>
                    <div className="flex flex-wrap gap-1.5">
                      {expenseCategories.map((cat) => {
                        const active = selectedCategories.includes(cat.id);
                        return (
                          <button
                            key={cat.id}
                            type="button"
                            onClick={() => toggleCategory(cat.id)}
                            className={`rounded-lg px-2.5 py-1 text-xs cursor-pointer border ${
                              active
                                ? 'border-rose-700 bg-rose-700 text-white font-bold'
                                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            {cat.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {(typeFilter === 'all' || typeFilter === 'income') && (
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-bold text-emerald-700">دسته‌بندی‌های درآمد</p>
                    <div className="flex flex-wrap gap-1.5">
                      {incomeCategories.map((cat) => {
                        const active = selectedCategories.includes(cat.id);
                        return (
                          <button
                            key={cat.id}
                            type="button"
                            onClick={() => toggleCategory(cat.id)}
                            className={`rounded-lg px-2.5 py-1 text-xs cursor-pointer border ${
                              active
                                ? 'border-emerald-700 bg-emerald-700 text-white font-bold'
                                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            {cat.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="pt-1 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={() => toggleCategory('uncategorized')}
                    className={`rounded-lg px-2.5 py-1 text-xs cursor-pointer border ${
                      selectedCategories.includes('uncategorized')
                        ? 'border-slate-800 bg-slate-800 text-white font-bold'
                        : 'border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    بدون دسته‌بندی
                  </button>
                </div>
              </div>
            )}
          </div>

          <label className="text-xs font-bold text-slate-700">
            جستجو در شرح
            <span className="relative mt-1 block">
              <Search className="absolute right-2.5 top-2.5 h-4 w-4 text-slate-400" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                className="h-9 w-full rounded-xl border border-slate-300 pr-8 pl-2.5 text-xs font-normal"
                placeholder="جستجوی شرح..."
              />
            </span>
          </label>
        </div>
      </section>

      {/* کارت‌های خلاصه */}
      <section className="grid grid-cols-3 gap-2.5">
        <SummaryCard title="مجموع درآمد" amount={totals.income} color="emerald" privacyMode={privacyMode} currency={currency} />
        <SummaryCard title="مجموع هزینه" amount={totals.expense} color="rose" privacyMode={privacyMode} currency={currency} />
        <SummaryCard
          title="مانده خالص"
          amount={totals.net}
          color={totals.net >= 0 ? 'sky' : 'rose'}
          privacyMode={privacyMode}
          currency={currency}
        />
      </section>

      {/* ردیف نمودارهای تفکیکی (دسته‌بندی + شرح‌ها) با نمایش سهم حساب جاری و پس‌انداز در میله */}
      <section className="grid gap-4 lg:grid-cols-2">
        {/* نمودار دسته‌بندی */}
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900">{categoryChartTitle}</h3>
            <AccountLegend />
          </div>

          {categoryTotals.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">موردی برای نمایش نیست.</p>
          ) : (
            <>
              <div className="h-56 w-full" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={categoryTotals.slice(0, 8)}
                    layout="vertical"
                    margin={{ top: 4, right: 14, left: 4, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis
                      type="number"
                      tickCount={4}
                      tick={{ fontSize: 11, fill: '#475569' }}
                      tickFormatter={formatAxisTick}
                    />
                    <YAxis
                      type="category"
                      dataKey="label"
                      width={96}
                      tick={{ fontSize: 11, fill: '#334155' }}
                    />
                    <Tooltip
                      formatter={(value, name) => [
                        privacyMode ? '•••' : formatMoney(Number(value ?? 0), currency),
                        name === 'current' ? 'حساب جاری' : 'حساب پس‌انداز',
                      ]}
                    />
                    <Bar
                      dataKey="current"
                      name="current"
                      stackId="account"
                      fill="#10b981"
                      maxBarSize={24}
                      cursor="pointer"
                      onClick={(event) => {
                        const id = String(event.payload?.id ?? event.id ?? '');
                        if (id) toggleCategory(id);
                      }}
                    />
                    <Bar
                      dataKey="savings"
                      name="savings"
                      stackId="account"
                      fill="#0ea5e9"
                      radius={[0, 4, 4, 0]}
                      maxBarSize={24}
                      cursor="pointer"
                      onClick={(event) => {
                        const id = String(event.payload?.id ?? event.id ?? '');
                        if (id) toggleCategory(id);
                      }}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {categoryTotals.slice(0, 8).map((item) => {
                  const active = selectedCategories.includes(item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => toggleCategory(item.id)}
                      className={`rounded-lg border px-2.5 py-1 text-xs cursor-pointer transition-colors ${
                        active
                          ? 'border-emerald-700 bg-emerald-700 text-white font-bold'
                          : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100'
                      }`}
                    >
                      {item.label}:{' '}
                      <span className={privacyMode ? 'blur-xs select-none' : ''}>
                        {formatMoney(item.amount, currency)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {/* نمودار تفکیک بر اساس شرح‌ها */}
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900">{descriptionChartTitle}</h3>
            <AccountLegend />
          </div>

          {descriptionTotals.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">موردی برای نمایش نیست.</p>
          ) : (
            <>
              <div className="h-56 w-full" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={descriptionTotals.slice(0, 8)}
                    layout="vertical"
                    margin={{ top: 4, right: 14, left: 4, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis
                      type="number"
                      tickCount={4}
                      tick={{ fontSize: 11, fill: '#475569' }}
                      tickFormatter={formatAxisTick}
                    />
                    <YAxis
                      type="category"
                      dataKey="label"
                      width={96}
                      tick={{ fontSize: 11, fill: '#334155' }}
                    />
                    <Tooltip
                      formatter={(value, name) => [
                        privacyMode ? '•••' : formatMoney(Number(value ?? 0), currency),
                        name === 'current' ? 'حساب جاری' : 'حساب پس‌انداز',
                      ]}
                    />
                    <Bar
                      dataKey="current"
                      name="current"
                      stackId="account"
                      fill="#10b981"
                      maxBarSize={24}
                      cursor="pointer"
                      onClick={(event) => {
                        const label = String(event.payload?.label ?? '');
                        if (!label) return;
                        setSearch((prev) =>
                          normalizePersianText(prev) === normalizePersianText(label) ? '' : label
                        );
                      }}
                    />
                    <Bar
                      dataKey="savings"
                      name="savings"
                      stackId="account"
                      fill="#0ea5e9"
                      radius={[0, 4, 4, 0]}
                      maxBarSize={24}
                      cursor="pointer"
                      onClick={(event) => {
                        const label = String(event.payload?.label ?? '');
                        if (!label) return;
                        setSearch((prev) =>
                          normalizePersianText(prev) === normalizePersianText(label) ? '' : label
                        );
                      }}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {descriptionTotals.slice(0, 8).map((item) => {
                  const active = normalizePersianText(search) === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setSearch(active ? '' : item.label)}
                      className={`rounded-lg border px-2.5 py-1 text-xs cursor-pointer transition-colors ${
                        active
                          ? 'border-amber-700 bg-amber-600 text-white font-bold'
                          : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100'
                      }`}
                    >
                      {item.label} ({toPersianDigits(item.count)}):{' '}
                      <span className={privacyMode ? 'blur-xs select-none' : ''}>
                        {formatMoney(item.amount, currency)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </section>

      {/* نمودار روند ماهانه + خالص به تفکیک حساب */}
      <section className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs lg:col-span-2">
          <h3 className="text-sm font-bold text-slate-900">روند ماهانه درآمد و هزینه</h3>
          {trend.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">داده‌ای برای رسم نمودار وجود ندارد.</p>
          ) : (
            <div className="h-56 w-full" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={trend} margin={{ top: 8, right: 8, left: 4, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="period" tick={{ fontSize: 11, fill: '#475569' }} />
                  <YAxis
                    width={58}
                    tickCount={5}
                    tick={{ fontSize: 11, fill: '#475569' }}
                    tickFormatter={formatAxisTick}
                  />
                  <Tooltip
                    formatter={(value, name) => [
                      privacyMode ? '•••' : formatMoney(Number(value ?? 0), currency),
                      name === 'income' ? 'درآمد' : 'هزینه',
                    ]}
                  />
                  <Bar dataKey="income" name="income" fill="#047857" radius={[4, 4, 0, 0]} maxBarSize={28} />
                  <Bar dataKey="expense" name="expense" fill="#be123c" radius={[4, 4, 0, 0]} maxBarSize={28} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs">
          <h3 className="text-sm font-bold text-slate-900">گردش به تفکیک حساب</h3>
          {(['current', 'savings'] as const).map((accountId) => {
            const balance = totals.accounts[accountId];
            return (
              <div key={accountId} className="rounded-xl bg-slate-50 p-3 space-y-1">
                <p className="text-xs font-bold text-slate-800">{FIXED_ACCOUNTS[accountId].label}</p>
                <div className="flex justify-between text-xs">
                  <span className="text-slate-500">درآمد:</span>
                  <span className={`font-medium text-emerald-700 ${privacyMode ? 'blur-xs' : ''}`}>
                    {formatMoney(balance.income, currency)}
                  </span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-slate-500">هزینه:</span>
                  <span className={`font-medium text-rose-700 ${privacyMode ? 'blur-xs' : ''}`}>
                    {formatMoney(balance.expense, currency)}
                  </span>
                </div>
                <div className="flex justify-between text-xs pt-1 border-t border-slate-200/70">
                  <span className="font-bold text-slate-700">خالص:</span>
                  <span className={`font-bold text-slate-900 ${privacyMode ? 'blur-xs' : ''}`}>
                    {formatMoney(balance.income - balance.expense, currency)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* لیست فشرده ۲خطی تراکنش‌های فیلترشده + سطر جمع انتهایی */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="flex items-center justify-between border-b border-slate-200 px-3.5 py-2.5">
          <h3 className="text-sm font-bold text-slate-900">لیست تراکنش‌های فیلترشده</h3>
          <span className="text-xs text-slate-500">{toPersianDigits(filtered.length)} مورد</span>
        </div>

        {filtered.length === 0 ? (
          <p className="p-6 text-center text-xs text-slate-500">تراکنشی با این فیلترها پیدا نشد.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {filtered.map((transaction) => (
              <div key={transaction.id} className="px-3.5 py-2.5 space-y-1.5">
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

                {/* خط ۲: جزئیات + دکمه‌های کوچک کنار هم */}
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs text-slate-500 truncate">
                    {dateLabel(transaction.date, calendarMode)} ·{' '}
                    {FIXED_ACCOUNTS[transaction.accountId].label}
                    {transaction.categoryId ? ` · ${categoryMap[transaction.categoryId]?.name ?? ''}` : ''}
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

        {/* سطر جمع انتهایی */}
        <div className="grid grid-cols-2 gap-2 border-t-2 border-slate-200 bg-slate-100/90 px-3.5 py-3 text-xs font-bold text-slate-900 sm:grid-cols-4">
          <span>تعداد: {toPersianDigits(filtered.length)}</span>
          <span className={`text-emerald-800 ${privacyMode ? 'blur-sm' : ''}`}>
            درآمد: {formatMoney(totals.income, currency)}
          </span>
          <span className={`text-rose-800 ${privacyMode ? 'blur-sm' : ''}`}>
            هزینه: {formatMoney(totals.expense, currency)}
          </span>
          <span
            className={`${totals.net >= 0 ? 'text-sky-800' : 'text-rose-800'} ${
              privacyMode ? 'blur-sm' : ''
            }`}
          >
            خالص: {formatMoney(totals.net, currency)}
          </span>
        </div>
      </section>
    </div>
  );
}

function AccountLegend() {
  return (
    <div className="flex items-center gap-2.5 text-[11px] text-slate-600">
      <span className="inline-flex items-center gap-1">
        <span className="h-2.5 w-2.5 rounded-xs bg-emerald-500" />
        جاری
      </span>
      <span className="inline-flex items-center gap-1">
        <span className="h-2.5 w-2.5 rounded-xs bg-sky-500" />
        پس‌انداز
      </span>
    </div>
  );
}

function FilterChip({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-lg bg-white border border-emerald-300 px-2 py-0.5 text-[11px] font-medium text-slate-800">
      <span>{label}</span>
      <button
        type="button"
        onClick={onRemove}
        aria-label={`حذف فیلتر ${label}`}
        className="text-slate-400 hover:text-rose-600 cursor-pointer"
      >
        <X className="h-3 w-3" />
      </button>
    </span>
  );
}

function SummaryCard({
  title,
  amount,
  color,
  privacyMode,
  currency,
}: {
  title: string;
  amount: number;
  color: 'emerald' | 'rose' | 'sky';
  privacyMode: boolean;
  currency: CurrencyMode;
}) {
  const colors = {
    emerald: 'border-emerald-200 bg-emerald-50 text-emerald-900',
    rose: 'border-rose-200 bg-rose-50 text-rose-900',
    sky: 'border-sky-200 bg-sky-50 text-sky-900',
  };
  return (
    <article className={`rounded-2xl border px-3 py-2.5 ${colors[color]}`}>
      <h3 className="text-[11px] sm:text-xs font-medium opacity-85">{title}</h3>
      <p
        className={`mt-1 text-sm sm:text-lg font-bold truncate ${
          privacyMode ? 'blur-md select-none' : ''
        }`}
      >
        {formatMoney(amount, currency)}
      </p>
    </article>
  );
}
