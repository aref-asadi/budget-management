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
import { AlertTriangle, BarChart3, PieChart as PieChartIcon, TrendingUp } from 'lucide-react';
import type { Category, Transaction } from '../types/finance';
import {
  formatJalaliDate,
  formatNumber,
  formatToman,
  getCurrentJalaliMonthRange,
  normalizePersianText,
  toPersianDigits,
} from '../utils/format';

interface AnalyticsDashboardProps {
  transactions: Transaction[];
  categories: Category[];
  privacyMode: boolean;
}

function getJalaliMonthMeta(date: Date): { key: string; label: string } {
  const parts = new Intl.DateTimeFormat('en-US-u-ca-persian', {
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(date);
  const year = parts.find((p) => p.type === 'year')?.value ?? '1400';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const label = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
    month: 'short',
  }).format(date);
  return { key: `${year}-${month}`, label };
}

export default function AnalyticsDashboard({
  transactions,
  categories,
  privacyMode,
}: AnalyticsDashboardProps) {
  const monthRange = useMemo(() => getCurrentJalaliMonthRange(), []);

  const validTransactions = useMemo(
    () => transactions.filter((tx) => tx.syncStatus !== 'pending_delete'),
    [transactions]
  );

  const categoryMap = useMemo(
    () => Object.fromEntries(categories.map((c) => [c.id, c])),
    [categories]
  );

  // 1. سهم دسته‌بندی‌های هزینه در ماه جاری
  const categoryBreakdown = useMemo(() => {
    const totals = new Map<string, { name: string; color: string; value: number }>();

    for (const tx of validTransactions) {
      if (tx.type !== 'expense') continue;
      if (tx.date < monthRange.start || tx.date > monthRange.end) continue;

      const cat = tx.categoryId ? categoryMap[tx.categoryId] : undefined;
      const key = cat?.id ?? 'uncategorized';
      const existing = totals.get(key);
      if (existing) {
        existing.value += tx.amount;
      } else {
        totals.set(key, {
          name: cat?.name ?? 'بدون دسته‌بندی',
          color: cat?.color ?? '#94a3b8',
          value: tx.amount,
        });
      }
    }

    const list = Array.from(totals.values()).sort((a, b) => b.value - a.value);
    const grandTotal = list.reduce((sum, item) => sum + item.value, 0);
    return { list, grandTotal };
  }, [validTransactions, categoryMap, monthRange]);

  // 2. روند ۶ ماه اخیر (درآمد در برابر هزینه)
  const monthlyTrend = useMemo(() => {
    const buckets: { key: string; label: string; income: number; expense: number }[] = [];
    const seen = new Set<string>();
    const now = new Date();

    // تولید ۶ ماه شمسی اخیر
    for (let offset = 0; offset < 210 && buckets.length < 6; offset += 15) {
      const probe = new Date(now.getTime() - offset * 86400000);
      const meta = getJalaliMonthMeta(probe);
      if (!seen.has(meta.key)) {
        seen.add(meta.key);
        buckets.push({ key: meta.key, label: meta.label, income: 0, expense: 0 });
      }
    }
    buckets.reverse();

    const bucketMap = new Map(buckets.map((b) => [b.key, b]));
    for (const tx of validTransactions) {
      if (tx.type === 'transfer') continue;
      const meta = getJalaliMonthMeta(new Date(tx.date));
      const target = bucketMap.get(meta.key);
      if (!target) continue;
      if (tx.type === 'income') target.income += tx.amount;
      if (tx.type === 'expense') target.expense += tx.amount;
    }

    return buckets;
  }, [validTransactions]);

  // 3. وضعیت بودجه‌بندی ماهانه
  const budgetItems = useMemo(() => {
    const spentByCategory = new Map<string, number>();
    for (const tx of validTransactions) {
      if (tx.type !== 'expense' || !tx.categoryId) continue;
      if (tx.date < monthRange.start || tx.date > monthRange.end) continue;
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
  }, [validTransactions, categories, monthRange]);

  // 4. نمودار تورم شخصی (قیمت واحد کالاهای تکراری)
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

    const sorted = [...validTransactions]
      .filter((tx) => tx.type === 'expense' && tx.unitPrice && tx.unitPrice > 0 && tx.description)
      .sort((a, b) => a.date.localeCompare(b.date));

    for (const tx of sorted) {
      const key = `${normalizePersianText(tx.description)}__${normalizePersianText(tx.unit ?? 'واحد')}`;
      const existing = groups.get(key);
      const point = {
        date: tx.date,
        dateLabel: formatJalaliDate(tx.date),
        unitPrice: tx.unitPrice!,
      };
      if (existing) {
        existing.points.push(point);
      } else {
        groups.set(key, {
          key,
          title: tx.description,
          unit: tx.unit ?? 'واحد',
          points: [point],
        });
      }
    }

    return Array.from(groups.values()).sort((a, b) => b.points.length - a.points.length);
  }, [validTransactions]);

  const [selectedItemKey, setSelectedItemKey] = useState<string>('');
  const activeInflationItem =
    unitPriceGroups.find((g) => g.key === selectedItemKey) ?? unitPriceGroups[0] ?? null;

  const inflationChangePercent = useMemo(() => {
    if (!activeInflationItem || activeInflationItem.points.length < 2) return null;
    const first = activeInflationItem.points[0].unitPrice;
    const last = activeInflationItem.points[activeInflationItem.points.length - 1].unitPrice;
    if (first <= 0) return null;
    return Math.round(((last - first) / first) * 100);
  }, [activeInflationItem]);

  return (
    <div className="space-y-6">
      {/* ردیف اول: نمودار سهم دسته‌بندی‌ها + روند ۶ ماهه */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* سهم دسته‌بندی‌ها */}
        <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <PieChartIcon className="w-4 h-4 text-emerald-600" />
              <h3 className="font-bold text-sm text-slate-800">
                سهم دسته‌بندی هزینه‌ها ({monthRange.label})
              </h3>
            </div>
          </div>

          {categoryBreakdown.list.length === 0 ? (
            <div className="h-52 flex items-center justify-center text-xs text-slate-400">
              هنوز هزینه‌ای در {monthRange.label} ثبت نشده است.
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
                        <Cell key={entry.name} fill={entry.color} />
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

              <div className="space-y-2 max-h-52 overflow-y-auto pl-1">
                {categoryBreakdown.list.map((item) => {
                  const pct =
                    categoryBreakdown.grandTotal > 0
                      ? Math.round((item.value / categoryBreakdown.grandTotal) * 100)
                      : 0;
                  return (
                    <div key={item.name} className="flex items-center justify-between gap-2 text-xs">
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
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* روند درآمد و هزینه ۶ ماه اخیر */}
        <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-sky-600" />
              <h3 className="font-bold text-sm text-slate-800">روند درآمد و هزینه (۶ ماه اخیر)</h3>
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

          <div className="h-52 w-full" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyTrend} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis
                  tick={{ fontSize: 10, fill: '#64748b' }}
                  tickFormatter={(v) =>
                    privacyMode ? '' : v >= 1_000_000 ? `${Math.round(v / 1_000_000)}M` : `${Math.round(v / 1000)}K`
                  }
                  width={42}
                />
                <Tooltip
                  formatter={(val, name) => [
                    privacyMode ? '•••' : formatToman(Number(val ?? 0)),
                    name === 'income' ? 'درآمد' : 'هزینه',
                  ]}
                />
                <Bar dataKey="income" fill="#10b981" radius={[6, 6, 0, 0]} maxBarSize={24} />
                <Bar dataKey="expense" fill="#f43f5e" radius={[6, 6, 0, 0]} maxBarSize={24} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* ردیف دوم: بودجه‌بندی ماهانه + تورم شخصی کالاها */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* وضعیت سقف بودجه */}
        <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-sm text-slate-800">پایش سقف بودجه ({monthRange.label})</h3>
            <span className="text-[11px] text-slate-400">قابل تنظیم در تب تنظیمات</span>
          </div>

          {budgetItems.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">
              هنوز سقف بودجه‌ای برای دسته‌بندی‌ها تعریف نشده است. از تب «تنظیمات» می‌توانید برای هر
              دسته سقف ماهانه بگذارید.
            </div>
          ) : (
            <div className="space-y-3.5">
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
                      <span
                        className={`text-slate-600 ${privacyMode ? 'blur-sm select-none' : ''}`}
                      >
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
          )}
        </section>

        {/* نمودار تورم شخصی (قیمت واحد اقلام) */}
        <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-amber-600" />
              <h3 className="font-bold text-sm text-slate-800">نمودار تورم شخصی (قیمت واحد)</h3>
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
              وقتی هنگام ثبت هزینه، «مقدار» و «واحد» (مثلاً ۲ کیلوگرم سیب) وارد کنید، روند تغییر
              قیمت واحد آن کالا اینجا رسم می‌شود.
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs bg-slate-50 rounded-xl px-3 py-2">
                <span className="text-slate-600">
                  آخرین قیمت هر <span className="font-bold">{activeInflationItem.unit}</span>:
                  {' '}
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
