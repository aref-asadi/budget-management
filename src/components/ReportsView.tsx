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
import { Download, Pencil, RotateCcw, Search, Trash2 } from 'lucide-react';
import { deleteTransaction } from '../db/database';
import type { Category, Transaction } from '../types/finance';
import { FIXED_ACCOUNTS } from '../types/finance';
import { exportTransactionsCsv } from '../utils/backup';
import {
  formatNumber,
  formatToman,
  normalizePersianText,
  toPersianDigits,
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
  onEditTransaction: (transaction: Transaction) => void;
}

type DatePreset = 'this_month' | 'last_month' | 'this_year' | 'all' | 'custom';
type TypeFilter = 'all' | 'income' | 'expense';

function getPresetRange(preset: DatePreset): { start: string | null; end: string | null } {
  const now = new Date();
  const parts = getDateParts(now, 'jalali');
  if (preset === 'all') return { start: null, end: null };
  if (preset === 'this_month') {
    return {
      start: getLocalDateKey(dateFromParts(parts.year, parts.month, 1, 'jalali')),
      end: getLocalDateKey(dateFromParts(parts.year, parts.month, getJalaliMonthLength(parts.year, parts.month), 'jalali')),
    };
  }
  if (preset === 'last_month') {
    const previous = shiftMonth(parts.year, parts.month, -1);
    return {
      start: getLocalDateKey(dateFromParts(previous.year, previous.month, 1, 'jalali')),
      end: getLocalDateKey(dateFromParts(previous.year, previous.month, getJalaliMonthLength(previous.year, previous.month), 'jalali')),
    };
  }
  if (preset === 'this_year') {
    return {
      start: getLocalDateKey(dateFromParts(parts.year, 1, 1, 'jalali')),
      end: getLocalDateKey(dateFromParts(parts.year, 12, getJalaliMonthLength(parts.year, 12), 'jalali')),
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
  onEditTransaction,
}: ReportsViewProps) {
  const [calendarMode, setCalendarMode] = useState<CalendarMode>(() => getStoredCalendarMode());
  const [datePreset, setDatePreset] = useState<DatePreset>('this_month');
  const [customStart, setCustomStart] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1, 12));
  const [customEnd, setCustomEnd] = useState(() => new Date());
  const [accountFilter, setAccountFilter] = useState<'all' | 'current' | 'savings'>('all');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const presetRange = useMemo(() => getPresetRange(datePreset), [datePreset]);
  const customStartKey = getLocalDateKey(customStart);
  const customEndKey = getLocalDateKey(customEnd);
  const start = datePreset === 'custom'
    ? customStartKey <= customEndKey ? customStartKey : customEndKey
    : presetRange.start;
  const end = datePreset === 'custom'
    ? customStartKey <= customEndKey ? customEndKey : customStartKey
    : presetRange.end;
  const categoryMap = useMemo(
    () => Object.fromEntries(categories.map((category) => [category.id, category])),
    [categories]
  );
  const filtered = useMemo(() => {
    const query = normalizePersianText(search);
    return [...transactions]
      .filter((transaction) => {
        if (start && transaction.date < start) return false;
        if (end && transaction.date > end) return false;
        if (accountFilter !== 'all' && transaction.accountId !== accountFilter) return false;
        if (typeFilter !== 'all' && transaction.type !== typeFilter) return false;
        if (categoryFilter === 'uncategorized' && transaction.categoryId) return false;
        if (categoryFilter !== 'all' && categoryFilter !== 'uncategorized' && transaction.categoryId !== categoryFilter) return false;
        if (query && !normalizePersianText(transaction.description).includes(query)) return false;
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  }, [transactions, start, end, accountFilter, typeFilter, categoryFilter, search]);

  const totals = useMemo(() => {
    const accounts = {
      current: { income: 0, expense: 0 },
      savings: { income: 0, expense: 0 },
    };
    let income = 0;
    let expense = 0;
    for (const transaction of filtered) {
      if (transaction.status !== 'completed') continue;
      totalsByType(transaction, accounts);
      if (transaction.type === 'income') income += transaction.amount;
      else expense += transaction.amount;
    }
    return { income, expense, net: income - expense, accounts };
  }, [filtered]);

  const categoryTotals = useMemo(() => {
    const result = new Map<string, { id: string; label: string; amount: number }>();
    const breakdownType = typeFilter === 'all' ? 'expense' : typeFilter;
    for (const transaction of filtered) {
      if (transaction.status !== 'completed' || transaction.type !== breakdownType) continue;
      const id = transaction.categoryId ?? 'uncategorized';
      const item = result.get(id) ?? {
        id,
        label: id === 'uncategorized' ? 'بدون دسته‌بندی' : categoryMap[id]?.name ?? 'دسته‌بندی حذف‌شده',
        amount: 0,
      };
      item.amount += transaction.amount;
      result.set(id, item);
    }
    return [...result.values()].sort((a, b) => b.amount - a.amount);
  }, [filtered, categoryMap, typeFilter]);

  const trend = useMemo(() => {
    const buckets = new Map<string, { period: string; income: number; expense: number }>();
    for (const transaction of filtered) {
      if (transaction.status !== 'completed') continue;
      const [year, month, day] = transaction.date.split('-').map(Number);
      const gregorianDate = new Date(year, month - 1, day, 12);
      const parts = getDateParts(gregorianDate, calendarMode);
      const period = `${year}-${String(month).padStart(2, '0')}`;
      const key = calendarMode === 'jalali'
        ? `${parts.year}-${String(parts.month).padStart(2, '0')}`
        : period;
      const label = calendarMode === 'jalali'
        ? `${JALALI_MONTH_NAMES[parts.month - 1]} ${toPersianDigits(parts.year)}`
        : `${parts.year}/${String(month).padStart(2, '0')}`;
      const bucket = buckets.get(key) ?? { period: label, income: 0, expense: 0 };
      bucket[transaction.type] += transaction.amount;
      buckets.set(key, bucket);
    }
    return [...buckets.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, value]) => value);
  }, [filtered, calendarMode]);

  const hasFilters =
    datePreset !== 'this_month' || accountFilter !== 'all' || typeFilter !== 'all' ||
    categoryFilter !== 'all' || Boolean(search.trim());
  const resetFilters = () => {
    setDatePreset('this_month');
    setAccountFilter('all');
    setTypeFilter('all');
    setCategoryFilter('all');
    setSearch('');
  };

  return (
    <div className="space-y-5">
      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <h3 className="text-lg font-bold text-slate-900">فیلتر گزارش و تراکنش‌ها</h3>
        <div className="flex flex-wrap gap-2">
          {([
            ['this_month', 'این ماه'],
            ['last_month', 'ماه قبل'],
            ['this_year', 'امسال'],
            ['all', 'همه زمان‌ها'],
            ['custom', 'بازه دلخواه'],
          ] as const).map(([preset, label]) => (
            <button key={preset} type="button" onClick={() => setDatePreset(preset)} className={`min-h-11 rounded-xl border px-4 text-sm font-medium cursor-pointer ${datePreset === preset ? 'border-emerald-700 bg-emerald-700 text-white' : 'border-slate-300 text-slate-800'}`}>
              {label}
            </button>
          ))}
        </div>
        {datePreset === 'custom' && (
          <div className="grid gap-3 sm:grid-cols-2">
            <DateOnlyPicker label="از تاریخ" value={customStart} onChange={setCustomStart} mode={calendarMode} />
            <DateOnlyPicker label="تا تاریخ" value={customEnd} onChange={setCustomEnd} mode={calendarMode} />
          </div>
        )}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-sm font-bold text-slate-800">
            حساب
            <select value={accountFilter} onChange={(event) => setAccountFilter(event.target.value as typeof accountFilter)} className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-base">
              <option value="all">همه حساب‌ها</option><option value="current">جاری</option><option value="savings">پس‌انداز</option>
            </select>
          </label>
          <label className="text-sm font-bold text-slate-800">
            نوع
            <select value={typeFilter} onChange={(event) => setTypeFilter(event.target.value as TypeFilter)} className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-base">
              <option value="all">همه نوع‌ها</option><option value="income">درآمد</option><option value="expense">هزینه</option>
            </select>
          </label>
          <label className="text-sm font-bold text-slate-800">
            دسته‌بندی
            <select value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)} className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-base">
              <option value="all">همه دسته‌بندی‌ها</option><option value="uncategorized">بدون دسته‌بندی</option>
              {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
            </select>
          </label>
          <label className="text-sm font-bold text-slate-800">
            جستجو در شرح
            <span className="relative mt-1 block">
              <Search className="absolute right-3 top-3 h-5 w-5 text-slate-500" />
              <input value={search} onChange={(event) => setSearch(event.target.value)} className="min-h-11 w-full rounded-xl border border-slate-300 pr-10 pl-3 text-base" placeholder="شرح تراکنش" />
            </span>
          </label>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex min-h-11 rounded-xl bg-slate-100 p-1">
            {(['jalali', 'gregorian'] as const).map((mode) => (
              <button key={mode} type="button" onClick={() => setCalendarMode(mode)} className={`rounded-lg px-3 text-sm cursor-pointer ${calendarMode === mode ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-700'}`}>{mode === 'jalali' ? 'نمایش شمسی' : 'نمایش میلادی'}</button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            {hasFilters && <button type="button" onClick={resetFilters} className="min-h-11 inline-flex items-center gap-2 rounded-xl border border-slate-300 px-4 text-sm font-medium cursor-pointer"><RotateCcw className="h-4 w-4" /> پاک کردن فیلترها</button>}
            <button type="button" onClick={() => exportTransactionsCsv(filtered, categories)} className="min-h-11 inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 text-sm font-bold text-white cursor-pointer"><Download className="h-4 w-4" /> خروجی اکسل (CSV)</button>
          </div>
        </div>
      </section>

      <section className="grid gap-3 md:grid-cols-3">
        <SummaryCard title="مجموع درآمد" amount={totals.income} color="emerald" privacyMode={privacyMode} />
        <SummaryCard title="مجموع هزینه" amount={totals.expense} color="rose" privacyMode={privacyMode} />
        <SummaryCard title="مانده خالص" amount={totals.net} color={totals.net >= 0 ? 'sky' : 'rose'} privacyMode={privacyMode} />
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <h3 className="text-lg font-bold text-slate-900">خالص به تفکیک حساب</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            {(['current', 'savings'] as const).map((accountId) => {
              const balance = totals.accounts[accountId];
              return (
                <div key={accountId} className="rounded-xl bg-slate-50 p-4">
                  <p className="text-base font-bold text-slate-900">{FIXED_ACCOUNTS[accountId].label}</p>
                  <p className={`mt-2 text-sm text-emerald-800 ${privacyMode ? 'blur-sm' : ''}`}>درآمد: {formatToman(balance.income)}</p>
                  <p className={`text-sm text-rose-800 ${privacyMode ? 'blur-sm' : ''}`}>هزینه: {formatToman(balance.expense)}</p>
                  <p className={`mt-1 text-base font-bold text-slate-900 ${privacyMode ? 'blur-sm' : ''}`}>خالص: {formatToman(balance.income - balance.expense)}</p>
                </div>
              );
            })}
          </div>
        </div>

        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <h3 className="text-lg font-bold text-slate-900">
            {typeFilter === 'income' ? 'درآمد بر اساس دسته‌بندی' : 'هزینه بر اساس دسته‌بندی'}
          </h3>
          {categoryTotals.length === 0 ? (
            <p className="py-8 text-center text-base text-slate-600">موردی برای نمایش نیست.</p>
          ) : (
            <div className="h-60" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={categoryTotals.slice(0, 8)} layout="vertical" margin={{ left: 12, right: 12 }}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis type="number" tickFormatter={(value) => formatNumber(Number(value))} />
                  <YAxis type="category" dataKey="label" width={110} tick={{ fontSize: 12 }} />
                  <Tooltip formatter={(value) => privacyMode ? '•••' : formatToman(Number(value ?? 0))} />
                  <Bar
                    dataKey="amount"
                    fill={typeFilter === 'income' ? '#047857' : '#be123c'}
                    radius={[0, 5, 5, 0]}
                    onClick={(event) => {
                      const id = String(event.payload?.id ?? event.id ?? '');
                      if (id) setCategoryFilter(id);
                    }}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
          {categoryTotals.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {categoryTotals.slice(0, 8).map((item) => (
                <button key={item.id} type="button" onClick={() => setCategoryFilter(item.id)} className="min-h-11 rounded-xl border border-slate-300 px-3 text-sm text-slate-800 cursor-pointer">
                  {item.label}:{' '}
                  <span className={privacyMode ? 'blur-sm' : ''}>{formatToman(item.amount)}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <h3 className="text-lg font-bold text-slate-900">روند ماهانه درآمد و هزینه</h3>
        {trend.length === 0 ? (
          <p className="py-8 text-center text-base text-slate-600">داده‌ای برای رسم نمودار وجود ندارد.</p>
        ) : (
          <div className="h-64" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={trend}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="period" tick={{ fontSize: 12 }} />
                <YAxis tickFormatter={(value) => formatNumber(Number(value))} />
                <Tooltip formatter={(value, name) => [privacyMode ? '•••' : formatToman(Number(value ?? 0)), name === 'income' ? 'درآمد' : 'هزینه']} />
                <Bar dataKey="income" name="income" fill="#047857" />
                <Bar dataKey="expense" name="expense" fill="#be123c" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="border-b border-slate-200 p-4">
          <h3 className="text-lg font-bold text-slate-900">تراکنش‌های فیلترشده</h3>
          <p className="text-sm text-slate-600">{toPersianDigits(filtered.length)} تراکنش</p>
        </div>
        {filtered.length === 0 ? (
          <p className="p-8 text-center text-base text-slate-600">تراکنشی با این فیلترها پیدا نشد.</p>
        ) : (
          <div className="divide-y divide-slate-200">
            {filtered.map((transaction) => (
              <div key={transaction.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div className="min-w-[180px] flex-1">
                  <p className="text-base font-bold text-slate-900">{transaction.description}</p>
                  <p className="text-sm text-slate-600">
                    {dateLabel(transaction.date, calendarMode)} · {FIXED_ACCOUNTS[transaction.accountId].label}
                    {transaction.categoryId ? ` · ${categoryMap[transaction.categoryId]?.name ?? ''}` : ''}
                    {transaction.status === 'pending' ? ' · معلق' : ''}
                  </p>
                </div>
                <strong className={`text-base ${transaction.type === 'income' ? 'text-emerald-800' : 'text-rose-800'} ${privacyMode ? 'blur-sm' : ''}`}>
                  {transaction.type === 'income' ? '+' : '−'} {formatToman(transaction.amount)}
                </strong>
                <button type="button" onClick={() => onEditTransaction(transaction)} className="min-h-11 inline-flex items-center gap-2 rounded-xl border border-slate-300 px-3 text-sm cursor-pointer"><Pencil className="h-4 w-4" /> ویرایش</button>
                <button type="button" onClick={() => setConfirmDeleteId(confirmDeleteId === transaction.id ? null : transaction.id)} className="min-h-11 inline-flex items-center gap-2 rounded-xl border border-rose-300 px-3 text-sm text-rose-800 cursor-pointer"><Trash2 className="h-4 w-4" /> حذف</button>
                {confirmDeleteId === transaction.id && (
                  <div className="flex w-full flex-wrap items-center justify-between gap-2 rounded-xl bg-rose-50 p-3 text-sm text-rose-900">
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
        <div className="grid gap-2 border-t-2 border-slate-300 bg-slate-100 p-4 text-sm font-bold text-slate-900 sm:grid-cols-2 lg:grid-cols-4">
          <span>تعداد: {toPersianDigits(filtered.length)}</span>
          <span className={`text-emerald-800 ${privacyMode ? 'blur-sm' : ''}`}>مجموع درآمد: {formatToman(totals.income)}</span>
          <span className={`text-rose-800 ${privacyMode ? 'blur-sm' : ''}`}>مجموع هزینه: {formatToman(totals.expense)}</span>
          <span className={`${totals.net >= 0 ? 'text-sky-800' : 'text-rose-800'} ${privacyMode ? 'blur-sm' : ''}`}>خالص: {formatToman(totals.net)}</span>
        </div>
      </section>
    </div>
  );
}

function totalsByType(
  transaction: Transaction,
  accounts: Record<'current' | 'savings', { income: number; expense: number }>
): void {
  accounts[transaction.accountId][transaction.type] += transaction.amount;
}

function SummaryCard({
  title,
  amount,
  color,
  privacyMode,
}: {
  title: string;
  amount: number;
  color: 'emerald' | 'rose' | 'sky';
  privacyMode: boolean;
}) {
  const colors = {
    emerald: 'border-emerald-200 bg-emerald-50 text-emerald-900',
    rose: 'border-rose-200 bg-rose-50 text-rose-900',
    sky: 'border-sky-200 bg-sky-50 text-sky-900',
  };
  return (
    <article className={`rounded-2xl border p-5 ${colors[color]}`}>
      <h3 className="text-base font-medium">{title}</h3>
      <p className={`mt-2 text-2xl font-bold ${privacyMode ? 'blur-md select-none' : ''}`}>{formatToman(amount)}</p>
    </article>
  );
}
