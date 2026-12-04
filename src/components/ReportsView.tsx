import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  ChevronDown,
  ChevronUp,
  FileSpreadsheet,
  Filter,
  Flame,
  Lightbulb,
  Pencil,
  PieChart as PieChartIcon,
  RotateCcw,
  Search,
  Sparkles,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import type { Account, Category, Transaction } from '../types/finance';
import { exportTransactionsCsv } from '../utils/backup';
import {
  formatJalaliDate,
  formatNumber,
  formatToman,
  getCurrentJalaliMonthRange,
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
  accounts: Account[];
  categories: Category[];
  privacyMode: boolean;
  onEditTransaction: (tx: Transaction) => void;
}

type DatePreset = 'this_month' | 'last_month' | 'last_3_months' | 'this_year' | 'all' | 'custom';
type TypeFilter = 'all' | 'expense' | 'income';
type DescriptionSort = 'amount' | 'count';

const WEEKDAY_NAMES_FA = [
  'یکشنبه',
  'دوشنبه',
  'سه‌شنبه',
  'چهارشنبه',
  'پنج‌شنبه',
  'جمعه',
  'شنبه',
];

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
}

function endOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);
}

function computePresetBounds(
  preset: DatePreset,
  customStart: Date,
  customEnd: Date
): { start: Date | null; end: Date | null; label: string; totalDaysInMonth?: number } {
  const now = new Date();
  const jNow = getDateParts(now, 'jalali');

  if (preset === 'this_month') {
    const len = getJalaliMonthLength(jNow.year, jNow.month);
    return {
      start: startOfDay(dateFromParts(jNow.year, jNow.month, 1, 'jalali')),
      end: endOfDay(dateFromParts(jNow.year, jNow.month, len, 'jalali')),
      label: `${JALALI_MONTH_NAMES[jNow.month - 1]} ${toPersianDigits(jNow.year)}`,
      totalDaysInMonth: len,
    };
  }

  if (preset === 'last_month') {
    const prev = shiftMonth(jNow.year, jNow.month, -1);
    const len = getJalaliMonthLength(prev.year, prev.month);
    return {
      start: startOfDay(dateFromParts(prev.year, prev.month, 1, 'jalali')),
      end: endOfDay(dateFromParts(prev.year, prev.month, len, 'jalali')),
      label: `${JALALI_MONTH_NAMES[prev.month - 1]} ${toPersianDigits(prev.year)}`,
    };
  }

  if (preset === 'last_3_months') {
    const startMonth = shiftMonth(jNow.year, jNow.month, -2);
    return {
      start: startOfDay(dateFromParts(startMonth.year, startMonth.month, 1, 'jalali')),
      end: endOfDay(now),
      label: '۳ ماه اخیر',
    };
  }

  if (preset === 'this_year') {
    const esfandLen = getJalaliMonthLength(jNow.year, 12);
    return {
      start: startOfDay(dateFromParts(jNow.year, 1, 1, 'jalali')),
      end: endOfDay(dateFromParts(jNow.year, 12, esfandLen, 'jalali')),
      label: `سال ${toPersianDigits(jNow.year)}`,
    };
  }

  if (preset === 'custom') {
    const s = customStart <= customEnd ? customStart : customEnd;
    const e = customStart <= customEnd ? customEnd : customStart;
    return {
      start: startOfDay(s),
      end: endOfDay(e),
      label: 'بازه دلخواه',
    };
  }

  return { start: null, end: null, label: 'کل زمان' };
}

function getMonthBucketKey(date: Date, mode: CalendarMode): { key: string; label: string } {
  const parts = getDateParts(date, mode);
  const key = `${parts.year}-${String(parts.month).padStart(2, '0')}`;
  if (mode === 'jalali') {
    return {
      key,
      label: `${JALALI_MONTH_NAMES[parts.month - 1]} ${toPersianDigits(String(parts.year).slice(-2))}`,
    };
  }
  const label = new Intl.DateTimeFormat('en-US', { month: 'short', year: '2-digit' }).format(date);
  return { key, label };
}

export default function ReportsView({
  transactions,
  accounts,
  categories,
  privacyMode,
  onEditTransaction,
}: ReportsViewProps) {
  const [calendarMode, setCalendarMode] = useState<CalendarMode>(() => getStoredCalendarMode());
  const [datePreset, setDatePreset] = useState<DatePreset>('this_month');
  const [customStart, setCustomStart] = useState<Date>(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return d;
  });
  const [customEnd, setCustomEnd] = useState<Date>(() => new Date());

  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [accountFilter, setAccountFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // تنظیمات بخش گزارش بر اساس شرح‌ها
  const [descSort, setDescSort] = useState<DescriptionSort>('amount');
  const [descTargetType, setDescTargetType] = useState<'expense' | 'income'>('expense');
  const [expandedDescKey, setExpandedDescKey] = useState<string | null>(null);
  const [showAllDescriptions, setShowAllDescriptions] = useState(false);

  // انتخاب کالا در نمودار تورم شخصی
  const [selectedItemKey, setSelectedItemKey] = useState<string>('');

  const currentMonthRange = useMemo(() => getCurrentJalaliMonthRange(), []);

  const accountMap = useMemo(
    () => Object.fromEntries(accounts.map((a) => [a.id, a])),
    [accounts]
  );

  const categoryMap = useMemo(
    () => Object.fromEntries(categories.map((c) => [c.id, c])),
    [categories]
  );

  const rangeBounds = useMemo(
    () => computePresetBounds(datePreset, customStart, customEnd),
    [datePreset, customStart, customEnd]
  );

  const effectiveDescType: 'expense' | 'income' =
    typeFilter === 'income' ? 'income' : typeFilter === 'expense' ? 'expense' : descTargetType;

  const hasActiveFilters =
    datePreset !== 'this_month' ||
    typeFilter !== 'all' ||
    accountFilter !== 'all' ||
    categoryFilter !== 'all' ||
    searchQuery.trim().length > 0;

  const resetFilters = () => {
    setDatePreset('this_month');
    setTypeFilter('all');
    setAccountFilter('all');
    setCategoryFilter('all');
    setSearchQuery('');
  };

  // تراکنش‌های فیلترشده (بدون انتقال بین حساب‌ها برای محاسبات درآمد/هزینه)
  const filteredTransactions = useMemo(() => {
    const startIso = rangeBounds.start?.toISOString();
    const endIso = rangeBounds.end?.toISOString();
    const q = normalizePersianText(searchQuery);

    return transactions
      .filter((tx) => {
        if (tx.type === 'transfer') return false;
        if (startIso && tx.date < startIso) return false;
        if (endIso && tx.date > endIso) return false;
        if (typeFilter !== 'all' && tx.type !== typeFilter) return false;
        if (accountFilter !== 'all' && tx.accountId !== accountFilter) return false;
        if (categoryFilter !== 'all') {
          if (categoryFilter === 'uncategorized') {
            if (tx.categoryId) return false;
          } else if (tx.categoryId !== categoryFilter) {
            return false;
          }
        }
        if (q) {
          const catName = tx.categoryId ? categoryMap[tx.categoryId]?.name ?? '' : '';
          const haystack = normalizePersianText(`${tx.description} ${tx.note ?? ''} ${catName}`);
          if (!haystack.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [
    transactions,
    rangeBounds,
    typeFilter,
    accountFilter,
    categoryFilter,
    searchQuery,
    categoryMap,
  ]);

  // محاسبه دوره مشابه قبلی برای مقایسه درصد تغییر هزینه
  const previousPeriodComparison = useMemo(() => {
    if (!rangeBounds.start || !rangeBounds.end) return null;

    let prevStart: Date;
    let prevEnd: Date;

    if (datePreset === 'this_month' || datePreset === 'last_month') {
      const startParts = getDateParts(rangeBounds.start, 'jalali');
      const prevMonth = shiftMonth(startParts.year, startParts.month, -1);
      const prevLen = getJalaliMonthLength(prevMonth.year, prevMonth.month);
      prevStart = startOfDay(dateFromParts(prevMonth.year, prevMonth.month, 1, 'jalali'));
      prevEnd = endOfDay(dateFromParts(prevMonth.year, prevMonth.month, prevLen, 'jalali'));
    } else {
      const durationMs = rangeBounds.end.getTime() - rangeBounds.start.getTime() + 1;
      prevEnd = new Date(rangeBounds.start.getTime() - 1);
      prevStart = new Date(prevEnd.getTime() - durationMs + 1);
    }

    const pStartIso = prevStart.toISOString();
    const pEndIso = prevEnd.toISOString();

    let prevExpense = 0;
    let prevIncome = 0;

    for (const tx of transactions) {
      if (tx.type === 'transfer') continue;
      if (tx.date < pStartIso || tx.date > pEndIso) continue;
      if (accountFilter !== 'all' && tx.accountId !== accountFilter) continue;
      if (categoryFilter !== 'all') {
        if (categoryFilter === 'uncategorized') {
          if (tx.categoryId) continue;
        } else if (tx.categoryId !== categoryFilter) {
          continue;
        }
      }
      if (tx.type === 'expense') prevExpense += tx.amount;
      if (tx.type === 'income') prevIncome += tx.amount;
    }

    return { prevExpense, prevIncome };
  }, [transactions, rangeBounds, datePreset, accountFilter, categoryFilter]);

  // KPI و اینسایت‌های هوشمند
  const insights = useMemo(() => {
    let totalIncome = 0;
    let totalExpense = 0;
    let expenseCount = 0;
    let largestExpense: Transaction | null = null;
    const weekdayTotals = [0, 0, 0, 0, 0, 0, 0];

    for (const tx of filteredTransactions) {
      if (tx.type === 'income') {
        totalIncome += tx.amount;
      } else if (tx.type === 'expense') {
        totalExpense += tx.amount;
        expenseCount += 1;
        if (!largestExpense || tx.amount > largestExpense.amount) {
          largestExpense = tx;
        }
        const wd = new Date(tx.date).getDay();
        if (wd >= 0 && wd <= 6) weekdayTotals[wd] += tx.amount;
      }
    }

    const netBalance = totalIncome - totalExpense;
    const savingsRate =
      totalIncome > 0 ? Math.round(((totalIncome - totalExpense) / totalIncome) * 100) : null;

    const now = new Date();
    let elapsedDays = 1;
    if (rangeBounds.start && rangeBounds.end) {
      const effectiveEnd = rangeBounds.end > now ? now : rangeBounds.end;
      const diffMs = Math.max(effectiveEnd.getTime() - rangeBounds.start.getTime(), 0);
      elapsedDays = Math.max(1, Math.floor(diffMs / 86400000) + 1);
    } else if (filteredTransactions.length > 1) {
      const newest = new Date(filteredTransactions[0].date).getTime();
      const oldest = new Date(
        filteredTransactions[filteredTransactions.length - 1].date
      ).getTime();
      elapsedDays = Math.max(1, Math.floor((newest - oldest) / 86400000) + 1);
    }

    const dailyAvgExpense = Math.round(totalExpense / elapsedDays);
    const projectedMonthExpense =
      datePreset === 'this_month' && rangeBounds.totalDaysInMonth
        ? dailyAvgExpense * rangeBounds.totalDaysInMonth
        : null;

    let topWeekdayIndex = -1;
    let topWeekdayAmount = 0;
    weekdayTotals.forEach((amt, idx) => {
      if (amt > topWeekdayAmount) {
        topWeekdayAmount = amt;
        topWeekdayIndex = idx;
      }
    });

    const expenseChangePct =
      previousPeriodComparison && previousPeriodComparison.prevExpense > 0
        ? Math.round(
            ((totalExpense - previousPeriodComparison.prevExpense) /
              previousPeriodComparison.prevExpense) *
              100
          )
        : null;

    return {
      totalIncome,
      totalExpense,
      expenseCount,
      netBalance,
      savingsRate,
      dailyAvgExpense,
      projectedMonthExpense,
      largestExpense,
      topWeekday:
        topWeekdayIndex >= 0
          ? { name: WEEKDAY_NAMES_FA[topWeekdayIndex], amount: topWeekdayAmount }
          : null,
      expenseChangePct,
    };
  }, [filteredTransactions, rangeBounds, datePreset, previousPeriodComparison]);

  // پایش سقف بودجه ماه جاری
  const budgetItems = useMemo(() => {
    const spentByCategory = new Map<string, number>();
    for (const tx of transactions) {
      if (tx.type !== 'expense' || !tx.categoryId) continue;
      if (tx.date < currentMonthRange.start || tx.date > currentMonthRange.end) continue;
      spentByCategory.set(tx.categoryId, (spentByCategory.get(tx.categoryId) ?? 0) + tx.amount);
    }

    return categories
      .filter((c) => c.type === 'expense' && c.monthlyBudget && c.monthlyBudget > 0)
      .map((cat) => {
        const spent = spentByCategory.get(cat.id) ?? 0;
        const budget = cat.monthlyBudget!;
        const percent = Math.round((spent / budget) * 100);
        return { cat, spent, budget, percent };
      })
      .sort((a, b) => b.percent - a.percent);
  }, [transactions, categories, currentMonthRange]);

  // ۱. گزارش تفکیکی بر اساس «شرح‌ها» (با قابلیت Drill-down)
  const descriptionGroups = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        title: string;
        total: number;
        count: number;
        avg: number;
        items: Transaction[];
      }
    >();

    for (const tx of filteredTransactions) {
      if (tx.type !== effectiveDescType) continue;
      const clean = tx.description.trim() || 'بدون شرح';
      const key = normalizePersianText(clean);
      const existing = map.get(key);
      if (existing) {
        existing.total += tx.amount;
        existing.count += 1;
        existing.items.push(tx);
        existing.avg = Math.round(existing.total / existing.count);
      } else {
        map.set(key, {
          key,
          title: clean,
          total: tx.amount,
          count: 1,
          avg: tx.amount,
          items: [tx],
        });
      }
    }

    const list = Array.from(map.values()).sort((a, b) =>
      descSort === 'count' ? b.count - a.count || b.total - a.total : b.total - a.total
    );
    const grandTotal = list.reduce((sum, g) => sum + g.total, 0);
    return { list, grandTotal };
  }, [filteredTransactions, effectiveDescType, descSort]);

  const mostFrequentDescription = useMemo(() => {
    if (descriptionGroups.list.length === 0) return null;
    return [...descriptionGroups.list].sort((a, b) => b.count - a.count || b.total - a.total)[0];
  }, [descriptionGroups]);

  // ۲. تفکیک دسته‌بندی‌ها
  const categoryBreakdown = useMemo(() => {
    const totals = new Map<string, { id: string; name: string; color: string; value: number }>();

    for (const tx of filteredTransactions) {
      if (tx.type !== effectiveDescType) continue;
      const cat = tx.categoryId ? categoryMap[tx.categoryId] : undefined;
      const id = cat?.id ?? 'uncategorized';
      const existing = totals.get(id);
      if (existing) {
        existing.value += tx.amount;
      } else {
        totals.set(id, {
          id,
          name: cat?.name ?? 'بدون دسته‌بندی',
          color: cat?.color ?? '#94a3b8',
          value: tx.amount,
        });
      }
    }

    const list = Array.from(totals.values()).sort((a, b) => b.value - a.value);
    const grandTotal = list.reduce((sum, item) => sum + item.value, 0);
    return { list, grandTotal };
  }, [filteredTransactions, effectiveDescType, categoryMap]);

  // ۳. روند زمانی (روزانه برای بازه تا ۴۵ روز، ماهانه برای بازه‌های بلندتر)
  const timeSeries = useMemo(() => {
    const isShortRange =
      rangeBounds.start &&
      rangeBounds.end &&
      (rangeBounds.end.getTime() - rangeBounds.start.getTime()) / 86400000 <= 45;

    if (isShortRange && rangeBounds.start && rangeBounds.end) {
      const buckets = new Map<string, { key: string; label: string; income: number; expense: number }>();
      const cursor = new Date(rangeBounds.start);
      while (cursor <= rangeBounds.end) {
        const key = getLocalDateKey(cursor);
        const parts = getDateParts(cursor, calendarMode);
        const label =
          calendarMode === 'jalali'
            ? `${toPersianDigits(parts.day)}/${toPersianDigits(parts.month)}`
            : `${parts.day}/${parts.month}`;
        buckets.set(key, { key, label, income: 0, expense: 0 });
        cursor.setDate(cursor.getDate() + 1);
      }

      for (const tx of filteredTransactions) {
        const key = getLocalDateKey(new Date(tx.date));
        const b = buckets.get(key);
        if (!b) continue;
        if (tx.type === 'income') b.income += tx.amount;
        if (tx.type === 'expense') b.expense += tx.amount;
      }
      return { modeLabel: 'روند روزانه', data: Array.from(buckets.values()) };
    }

    const buckets = new Map<string, { key: string; label: string; income: number; expense: number }>();
    for (const tx of filteredTransactions) {
      const meta = getMonthBucketKey(new Date(tx.date), calendarMode);
      const existing = buckets.get(meta.key) ?? {
        key: meta.key,
        label: meta.label,
        income: 0,
        expense: 0,
      };
      if (tx.type === 'income') existing.income += tx.amount;
      if (tx.type === 'expense') existing.expense += tx.amount;
      buckets.set(meta.key, existing);
    }

    const sorted = Array.from(buckets.values()).sort((a, b) => a.key.localeCompare(b.key));
    return { modeLabel: 'روند ماهانه', data: sorted };
  }, [filteredTransactions, rangeBounds, calendarMode]);

  // ۴. تفکیک بر اساس حساب / کارت
  const accountBreakdown = useMemo(() => {
    const map = new Map<
      string,
      { id: string; name: string; color: string; expense: number; income: number; count: number }
    >();

    for (const tx of filteredTransactions) {
      const acc = accountMap[tx.accountId];
      const id = tx.accountId;
      const existing = map.get(id) ?? {
        id,
        name: acc?.name ?? 'حساب نامشخص',
        color: acc?.color ?? '#64748b',
        expense: 0,
        income: 0,
        count: 0,
      };
      if (tx.type === 'expense') existing.expense += tx.amount;
      if (tx.type === 'income') existing.income += tx.amount;
      existing.count += 1;
      map.set(id, existing);
    }

    return Array.from(map.values()).sort(
      (a, b) => b.expense + b.income - (a.expense + a.income)
    );
  }, [filteredTransactions, accountMap]);

  // ۵. نمودار تورم شخصی (قیمت واحد اقلام فیلترشده)
  const unitPriceGroups = useMemo(() => {
    const groups = new Map<
      string,
      {
        key: string;
        title: string;
        unit: string;
        points: { date: string; dateLabel: string; unitPrice: number }[];
      }
    >();

    const sorted = [...filteredTransactions]
      .filter((tx) => tx.type === 'expense' && tx.unitPrice && tx.unitPrice > 0 && tx.description)
      .sort((a, b) => a.date.localeCompare(b.date));

    for (const tx of sorted) {
      const key = `${normalizePersianText(tx.description)}__${normalizePersianText(tx.unit ?? 'واحد')}`;
      const point = {
        date: tx.date,
        dateLabel: formatJalaliDate(tx.date),
        unitPrice: tx.unitPrice!,
      };
      const existing = groups.get(key);
      if (existing) existing.points.push(point);
      else {
        groups.set(key, {
          key,
          title: tx.description,
          unit: tx.unit ?? 'واحد',
          points: [point],
        });
      }
    }

    return Array.from(groups.values()).sort((a, b) => b.points.length - a.points.length);
  }, [filteredTransactions]);

  const activeInflationItem =
    unitPriceGroups.find((g) => g.key === selectedItemKey) ?? unitPriceGroups[0] ?? null;

  const inflationChangePercent = useMemo(() => {
    if (!activeInflationItem || activeInflationItem.points.length < 2) return null;
    const first = activeInflationItem.points[0].unitPrice;
    const last = activeInflationItem.points[activeInflationItem.points.length - 1].unitPrice;
    if (first <= 0) return null;
    return Math.round(((last - first) / first) * 100);
  }, [activeInflationItem]);

  const visibleDescriptions = showAllDescriptions
    ? descriptionGroups.list
    : descriptionGroups.list.slice(0, 10);

  const selectableCategories = useMemo(
    () =>
      typeFilter === 'all'
        ? categories
        : categories.filter((c) => c.type === typeFilter),
    [categories, typeFilter]
  );

  return (
    <div className="space-y-6">
      {/* نوار فیلتر جامع گزارش‌گیری */}
      <section className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-emerald-600" />
            <h3 className="font-bold text-sm text-slate-800">فیلترهای گزارش و تحلیل</h3>
            <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
              {toPersianDigits(filteredTransactions.length)} تراکنش
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setCalendarMode('jalali')}
                className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${
                  calendarMode === 'jalali' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
                }`}
              >
                شمسی
              </button>
              <button
                type="button"
                onClick={() => setCalendarMode('gregorian')}
                className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${
                  calendarMode === 'gregorian'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500'
                }`}
              >
                میلادی
              </button>
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>بازنشانی</span>
              </button>
            )}

            <button
              type="button"
              disabled={filteredTransactions.length === 0}
              onClick={() => exportTransactionsCsv(filteredTransactions, accounts, categories)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-medium cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>خروجی اکسل این گزارش</span>
            </button>
          </div>
        </div>

        {/* بازه‌های زمانی آماده */}
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'this_month', label: 'ماه جاری' },
              { id: 'last_month', label: 'ماه قبل' },
              { id: 'last_3_months', label: '۳ ماه اخیر' },
              { id: 'this_year', label: 'سال جاری' },
              { id: 'all', label: 'کل زمان' },
              { id: 'custom', label: 'بازه دلخواه' },
            ] as const
          ).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setDatePreset(p.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                datePreset === p.id
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        {/* انتخابگر بازه دلخواه شمسی/میلادی */}
        {datePreset === 'custom' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 rounded-xl p-3">
            <DateOnlyPicker
              label="از تاریخ"
              value={customStart}
              onChange={setCustomStart}
              mode={calendarMode}
            />
            <DateOnlyPicker
              label="تا تاریخ"
              value={customEnd}
              onChange={setCustomEnd}
              mode={calendarMode}
            />
          </div>
        )}

        {/* فیلتر نوع، حساب، دسته‌بندی و جستجو */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="جستجو در شرح یا یادداشت..."
              className="w-full rounded-xl border border-slate-300 pr-8 pl-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <select
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value as TypeFilter);
              setCategoryFilter('all');
            }}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
          >
            <option value="all">نوع: درآمد و هزینه</option>
            <option value="expense">فقط هزینه‌ها</option>
            <option value="income">فقط درآمدها</option>
          </select>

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

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
          >
            <option value="all">همه دسته‌بندی‌ها</option>
            <option value="uncategorized">بدون دسته‌بندی</option>
            {selectableCategories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>
        </div>
      </section>

      {/* ردیف کارت‌های KPI */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
          <p className="text-xs text-slate-500">مجموع درآمد ({rangeBounds.label})</p>
          <p
            className={`text-lg sm:text-xl font-bold text-emerald-600 mt-1 ${
              privacyMode ? 'blur-md select-none' : ''
            }`}
          >
            {formatToman(insights.totalIncome)}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
          <div className="flex items-center justify-between gap-1">
            <p className="text-xs text-slate-500">مجموع هزینه</p>
            {insights.expenseChangePct !== null && (
              <span
                className={`inline-flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded-md font-bold ${
                  insights.expenseChangePct > 0
                    ? 'bg-rose-50 text-rose-700'
                    : 'bg-emerald-50 text-emerald-700'
                }`}
              >
                {insights.expenseChangePct > 0 ? (
                  <ArrowUpRight className="w-3 h-3" />
                ) : (
                  <ArrowDownRight className="w-3 h-3" />
                )}
                {toPersianDigits(Math.abs(insights.expenseChangePct))}٪
              </span>
            )}
          </div>
          <p
            className={`text-lg sm:text-xl font-bold text-rose-600 mt-1 ${
              privacyMode ? 'blur-md select-none' : ''
            }`}
          >
            {formatToman(insights.totalExpense)}
          </p>
          {insights.expenseChangePct !== null && (
            <p className="text-[10px] text-slate-400 mt-0.5">نسبت به دوره مشابه قبل</p>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
          <p className="text-xs text-slate-500">تراز خالص بازه</p>
          <p
            className={`text-lg sm:text-xl font-bold mt-1 ${
              insights.netBalance >= 0 ? 'text-slate-900' : 'text-rose-600'
            } ${privacyMode ? 'blur-md select-none' : ''}`}
          >
            {formatToman(insights.netBalance)}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
          <p className="text-xs text-slate-500">نرخ پس‌انداز</p>
          <p
            className={`text-lg sm:text-xl font-bold mt-1 ${
              insights.savingsRate === null
                ? 'text-slate-400'
                : insights.savingsRate >= 20
                  ? 'text-emerald-600'
                  : insights.savingsRate >= 0
                    ? 'text-amber-600'
                    : 'text-rose-600'
            }`}
          >
            {insights.savingsRate !== null ? `${toPersianDigits(insights.savingsRate)}٪` : '—'}
          </p>
          <p className="text-[10px] text-slate-400 mt-0.5">
            {insights.savingsRate !== null
              ? 'درصد باقی‌مانده از درآمد'
              : 'درآمدی در این بازه ثبت نشده'}
          </p>
        </div>
      </section>

      {/* کارت‌های اینسایت هوشمند */}
      <section className="bg-gradient-to-l from-slate-900 to-slate-800 text-white rounded-2xl p-5 shadow-xs space-y-4">
        <div className="flex items-center gap-2">
          <Lightbulb className="w-4 h-4 text-amber-400" />
          <h3 className="font-bold text-sm">اینسایت‌های کلیدی این بازه</h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="bg-white/10 rounded-xl p-3 space-y-1">
            <p className="text-slate-300 text-[11px]">میانگین هزینه روزانه</p>
            <p className={`font-bold text-sm ${privacyMode ? 'blur-sm select-none' : ''}`}>
              {formatToman(insights.dailyAvgExpense)}
            </p>
            {insights.projectedMonthExpense !== null && (
              <p className={`text-[10px] text-amber-300 ${privacyMode ? 'blur-xs select-none' : ''}`}>
                پیش‌بینی پایان ماه: {formatToman(insights.projectedMonthExpense)}
              </p>
            )}
          </div>

          <div className="bg-white/10 rounded-xl p-3 space-y-1">
            <p className="text-slate-300 text-[11px]">پرخرج‌ترین روز هفته</p>
            <p className="font-bold text-sm">
              {insights.topWeekday ? `${insights.topWeekday.name}‌ها` : '—'}
            </p>
            {insights.topWeekday && (
              <p className={`text-[10px] text-slate-300 ${privacyMode ? 'blur-xs select-none' : ''}`}>
                مجموع: {formatToman(insights.topWeekday.amount)}
              </p>
            )}
          </div>

          <div className="bg-white/10 rounded-xl p-3 space-y-1">
            <p className="text-slate-300 text-[11px]">بزرگ‌ترین هزینه بازه</p>
            <p className="font-bold text-sm truncate">
              {insights.largestExpense ? insights.largestExpense.description : '—'}
            </p>
            {insights.largestExpense && (
              <p className={`text-[10px] text-rose-300 ${privacyMode ? 'blur-xs select-none' : ''}`}>
                {formatToman(insights.largestExpense.amount)}
              </p>
            )}
          </div>

          <div className="bg-white/10 rounded-xl p-3 space-y-1">
            <p className="text-slate-300 text-[11px] flex items-center gap-1">
              <Flame className="w-3 h-3 text-orange-400" />
              <span>پرتکرارترین عنوان</span>
            </p>
            <p className="font-bold text-sm truncate">
              {mostFrequentDescription ? mostFrequentDescription.title : '—'}
            </p>
            {mostFrequentDescription && (
              <p className={`text-[10px] text-emerald-300 ${privacyMode ? 'blur-xs select-none' : ''}`}>
                {toPersianDigits(mostFrequentDescription.count)} بار • مجموع{' '}
                {formatToman(mostFrequentDescription.total)}
              </p>
            )}
          </div>
        </div>
      </section>

      {/* بخش کلیدی: گزارش و طبقه‌بندی بر اساس «شرح‌ها» با Drill-down */}
      <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-emerald-600" />
            <div>
              <h3 className="font-bold text-sm text-slate-800">
                گزارش تفکیکی بر اساس «شرح تراکنش‌ها»
              </h3>
              <p className="text-[11px] text-slate-500">
                تراکنش‌های هم‌نام به‌صورت خودکار تجمیع می‌شوند؛ روی هر ردیف بزنید تا ریز تراکنش‌ها
                باز شود.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {typeFilter === 'all' && (
              <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setDescTargetType('expense')}
                  className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${
                    descTargetType === 'expense'
                      ? 'bg-white text-rose-600 shadow-xs'
                      : 'text-slate-500'
                  }`}
                >
                  هزینه‌ها
                </button>
                <button
                  type="button"
                  onClick={() => setDescTargetType('income')}
                  className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${
                    descTargetType === 'income'
                      ? 'bg-white text-emerald-600 shadow-xs'
                      : 'text-slate-500'
                  }`}
                >
                  درآمدها
                </button>
              </div>
            )}

            <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setDescSort('amount')}
                className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${
                  descSort === 'amount' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
                }`}
              >
                بیشترین مبلغ
              </button>
              <button
                type="button"
                onClick={() => setDescSort('count')}
                className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${
                  descSort === 'count' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
                }`}
              >
                بیشترین تکرار
              </button>
            </div>
          </div>
        </div>

        {descriptionGroups.list.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-400">
            تراکنشی با این فیلترها برای تفکیک بر اساس شرح وجود ندارد.
          </div>
        ) : (
          <div className="space-y-2.5">
            {visibleDescriptions.map((group) => {
              const pct =
                descriptionGroups.grandTotal > 0
                  ? Math.round((group.total / descriptionGroups.grandTotal) * 100)
                  : 0;
              const isExpanded = expandedDescKey === group.key;

              return (
                <div
                  key={group.key}
                  className="rounded-xl border border-slate-200/80 overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => setExpandedDescKey(isExpanded ? null : group.key)}
                    className="w-full p-3 text-right hover:bg-slate-50 transition-colors cursor-pointer space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-bold text-sm text-slate-800 truncate">
                          {group.title}
                        </span>
                        <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 shrink-0">
                          {toPersianDigits(group.count)} بار
                        </span>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <div className="text-left">
                          <p
                            className={`text-sm font-bold ${
                              effectiveDescType === 'income' ? 'text-emerald-600' : 'text-slate-900'
                            } ${privacyMode ? 'blur-md select-none' : ''}`}
                          >
                            {formatToman(group.total)}
                            <span className="text-[11px] font-normal text-slate-400 mr-1">
                              ({toPersianDigits(pct)}٪)
                            </span>
                          </p>
                          <p
                            className={`text-[10px] text-slate-400 ${
                              privacyMode ? 'blur-sm select-none' : ''
                            }`}
                          >
                            میانگین هر بار: {formatToman(group.avg)}
                          </p>
                        </div>
                        {isExpanded ? (
                          <ChevronUp className="w-4 h-4 text-slate-400" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-slate-400" />
                        )}
                      </div>
                    </div>

                    <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          effectiveDescType === 'income' ? 'bg-emerald-500' : 'bg-rose-500'
                        }`}
                        style={{ width: `${Math.max(pct, 2)}%` }}
                      />
                    </div>
                  </button>

                  {isExpanded && (
                    <div className="bg-slate-50/70 border-t border-slate-100 divide-y divide-slate-100">
                      {group.items.map((tx) => {
                        const acc = accountMap[tx.accountId];
                        const cat = tx.categoryId ? categoryMap[tx.categoryId] : undefined;
                        return (
                          <div
                            key={tx.id}
                            className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
                          >
                            <div className="min-w-0">
                              <p className="text-slate-700 font-medium">
                                {formatReadableDate(new Date(tx.date), calendarMode)}
                                {acc ? ` • ${acc.name}` : ''}
                                {cat ? ` • ${cat.name}` : ''}
                              </p>
                              {(tx.quantity || tx.note) && (
                                <p className="text-[11px] text-slate-400 truncate mt-0.5">
                                  {tx.quantity
                                    ? `${toPersianDigits(tx.quantity)} ${tx.unit ?? ''}`
                                    : ''}
                                  {tx.quantity && tx.note ? ' • ' : ''}
                                  {tx.note ?? ''}
                                </p>
                              )}
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <span
                                className={`font-bold text-slate-800 ${
                                  privacyMode ? 'blur-sm select-none' : ''
                                }`}
                              >
                                {formatToman(tx.amount)}
                              </span>
                              <button
                                type="button"
                                onClick={() => onEditTransaction(tx)}
                                title="ویرایش تراکنش"
                                className="p-1 rounded-lg text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}

            {descriptionGroups.list.length > 10 && (
              <button
                type="button"
                onClick={() => setShowAllDescriptions((prev) => !prev)}
                className="w-full py-2 rounded-xl bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-600 cursor-pointer"
              >
                {showAllDescriptions
                  ? 'نمایش کمتر'
                  : `نمایش همه (${toPersianDigits(descriptionGroups.list.length)} عنوان)`}
              </button>
            )}
          </div>
        )}
      </section>

      {/* ردیف نمودارها: سهم دسته‌بندی‌ها + روند زمانی */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <PieChartIcon className="w-4 h-4 text-emerald-600" />
              <h3 className="font-bold text-sm text-slate-800">
                سهم دسته‌بندی {effectiveDescType === 'income' ? 'درآمدها' : 'هزینه‌ها'}
              </h3>
            </div>
            <span className="text-[11px] text-slate-400">کلیک برای فیلتر</span>
          </div>

          {categoryBreakdown.list.length === 0 ? (
            <div className="h-52 flex items-center justify-center text-xs text-slate-400">
              داده‌ای در این بازه وجود ندارد.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
              <div className="h-52 w-full" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryBreakdown.list}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={48}
                      outerRadius={78}
                      paddingAngle={2}
                    >
                      {categoryBreakdown.list.map((entry) => (
                        <Cell key={entry.id} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val) =>
                        privacyMode ? '•••' : formatToman(Number(val ?? 0))
                      }
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="space-y-1.5 max-h-52 overflow-y-auto pl-1">
                {categoryBreakdown.list.map((item) => {
                  const pct =
                    categoryBreakdown.grandTotal > 0
                      ? Math.round((item.value / categoryBreakdown.grandTotal) * 100)
                      : 0;
                  const isActiveCat = categoryFilter === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setCategoryFilter(isActiveCat ? 'all' : item.id)}
                      className={`w-full flex items-center justify-between gap-2 text-xs px-2 py-1 rounded-lg transition-colors cursor-pointer ${
                        isActiveCat ? 'bg-emerald-50 ring-1 ring-emerald-300' : 'hover:bg-slate-50'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: item.color }}
                        />
                        <span className="text-slate-700 truncate">{item.name}</span>
                      </span>
                      <span
                        className={`font-medium text-slate-900 shrink-0 ${
                          privacyMode ? 'blur-sm select-none' : ''
                        }`}
                      >
                        {formatNumber(item.value)} ({toPersianDigits(pct)}٪)
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-sky-600" />
              <h3 className="font-bold text-sm text-slate-800">{timeSeries.modeLabel} درآمد و هزینه</h3>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-slate-500">
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" />
                درآمد
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-sm bg-rose-500" />
                هزینه
              </span>
            </div>
          </div>

          {timeSeries.data.length === 0 ? (
            <div className="h-52 flex items-center justify-center text-xs text-slate-400">
              داده‌ای برای رسم روند وجود ندارد.
            </div>
          ) : (
            <div className="h-52 w-full" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={timeSeries.data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#475569' }} />
                  <YAxis
                    tick={{ fontSize: 10, fill: '#64748b' }}
                    tickFormatter={(v) =>
                      privacyMode
                        ? ''
                        : v >= 1_000_000
                          ? `${Math.round(v / 1_000_000)}M`
                          : `${Math.round(v / 1000)}K`
                    }
                    width={42}
                  />
                  <Tooltip
                    formatter={(val, name) => [
                      privacyMode ? '•••' : formatToman(Number(val ?? 0)),
                      name === 'income' ? 'درآمد' : 'هزینه',
                    ]}
                  />
                  <Bar dataKey="income" fill="#10b981" radius={[4, 4, 0, 0]} maxBarSize={22} />
                  <Bar dataKey="expense" fill="#f43f5e" radius={[4, 4, 0, 0]} maxBarSize={22} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>

      {/* پایش سقف بودجه ماه جاری (در صورت تعریف بودجه) */}
      {budgetItems.length > 0 && (
        <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-sm text-slate-800">
              پایش سقف بودجه ({currentMonthRange.label})
            </h3>
            <span className="text-[11px] text-slate-400">قابل تنظیم در تب تنظیمات</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {budgetItems.map(({ cat, spent, budget, percent }) => {
              const isOver = percent >= 100;
              const isWarning = percent >= 80 && percent < 100;
              const barColor = isOver
                ? 'bg-rose-500'
                : isWarning
                  ? 'bg-amber-500'
                  : 'bg-emerald-500';

              return (
                <div key={cat.id} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-slate-800 flex items-center gap-1.5">
                      {cat.name}
                      {isOver && (
                        <span className="inline-flex items-center gap-0.5 text-[10px] text-rose-600 bg-rose-50 px-1.5 py-0.5 rounded-md font-bold">
                          <AlertTriangle className="w-3 h-3" />
                          عبور از سقف
                        </span>
                      )}
                    </span>
                    <span className={`text-slate-600 ${privacyMode ? 'blur-sm select-none' : ''}`}>
                      {formatNumber(spent)} از {formatToman(budget)} ({toPersianDigits(percent)}٪)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${barColor}`}
                      style={{ width: `${Math.min(percent, 100)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* ردیف دوم: تفکیک به ازای حساب‌ها + نمودار تورم شخصی */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="flex items-center gap-2">
            <Wallet className="w-4 h-4 text-indigo-600" />
            <h3 className="font-bold text-sm text-slate-800">گردش مالی به تفکیک حساب‌ها</h3>
          </div>

          {accountBreakdown.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">
              گردشی در این بازه ثبت نشده است.
            </div>
          ) : (
            <div className="space-y-3">
              {accountBreakdown.map((acc) => (
                <div
                  key={acc.id}
                  className="p-3 rounded-xl bg-slate-50/80 border border-slate-100 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="flex items-center gap-2 font-bold text-slate-800">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: acc.color }}
                      />
                      <span>{acc.name}</span>
                    </span>
                    <span className="text-[11px] text-slate-500">
                      {toPersianDigits(acc.count)} تراکنش
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-emerald-700">
                      درآمد:{' '}
                      <strong className={privacyMode ? 'blur-sm select-none' : ''}>
                        {formatToman(acc.income)}
                      </strong>
                    </span>
                    <span className="text-rose-700">
                      هزینه:{' '}
                      <strong className={privacyMode ? 'blur-sm select-none' : ''}>
                        {formatToman(acc.expense)}
                      </strong>
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-amber-600" />
              <h3 className="font-bold text-sm text-slate-800">تورم شخصی (تغییر قیمت واحد)</h3>
            </div>

            {unitPriceGroups.length > 0 && (
              <select
                value={activeInflationItem?.key ?? ''}
                onChange={(e) => setSelectedItemKey(e.target.value)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                {unitPriceGroups.map((g) => (
                  <option key={g.key} value={g.key}>
                    {g.title} ({g.unit}) — {toPersianDigits(g.points.length)} خرید
                  </option>
                ))}
              </select>
            )}
          </div>

          {!activeInflationItem ? (
            <div className="py-10 text-center text-xs text-slate-400">
              در این بازه تراکنشی با «مقدار و واحد» (مثل کیلوگرم یا عدد) ثبت نشده است.
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs bg-slate-50 rounded-xl px-3 py-2">
                <span className="text-slate-600">
                  آخرین قیمت هر <span className="font-bold">{activeInflationItem.unit}</span>:{' '}
                  <span
                    className={`font-bold text-slate-900 ${
                      privacyMode ? 'blur-sm select-none' : ''
                    }`}
                  >
                    {formatToman(
                      activeInflationItem.points[activeInflationItem.points.length - 1].unitPrice
                    )}
                  </span>
                </span>

                {inflationChangePercent !== null && (
                  <span
                    className={`px-2 py-0.5 rounded-md font-bold ${
                      inflationChangePercent > 0
                        ? 'bg-rose-100 text-rose-700'
                        : inflationChangePercent < 0
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {inflationChangePercent > 0 ? '+' : ''}
                    {toPersianDigits(inflationChangePercent)}٪ نسبت به اولین خرید
                  </span>
                )}
              </div>

              <div className="h-44 w-full" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={activeInflationItem.points}
                    margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="dateLabel" tick={{ fontSize: 10, fill: '#475569' }} />
                    <YAxis
                      tick={{ fontSize: 10, fill: '#64748b' }}
                      tickFormatter={(v) => (privacyMode ? '' : formatNumber(Number(v)))}
                      width={52}
                    />
                    <Tooltip
                      formatter={(val) => [
                        privacyMode ? '•••' : formatToman(Number(val ?? 0)),
                        `قیمت هر ${activeInflationItem.unit}`,
                      ]}
                    />
                    <Line
                      type="monotone"
                      dataKey="unitPrice"
                      stroke="#f59e0b"
                      strokeWidth={2.5}
                      dot={{ r: 4, fill: '#f59e0b' }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
