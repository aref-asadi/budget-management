import { useEffect, useMemo, useState } from 'react';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, Clock } from 'lucide-react';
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
import { toPersianDigits } from '../utils/format';

interface DateTimePickerProps {
  value: string; // ISO string
  onChange: (isoDate: string) => void;
  label?: string;
}

export default function DateTimePicker({
  value,
  onChange,
  label = 'تاریخ و ساعت',
}: DateTimePickerProps) {
  const [mode, setMode] = useState<CalendarMode>(() => getStoredCalendarMode());
  const [open, setOpen] = useState(false);

  const selectedDate = useMemo(() => {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  }, [value]);

  const initialParts = getDateParts(selectedDate, mode);
  const [viewYear, setViewYear] = useState(initialParts.year);
  const [viewMonth, setViewMonth] = useState(initialParts.month);

  // همگام‌سازی ماه نمایش‌داده‌شده وقتی حالت تقویم یا تاریخ تغییر می‌کند
  useEffect(() => {
    const parts = getDateParts(selectedDate, mode);
    setViewYear(parts.year);
    setViewMonth(parts.month);
  }, [selectedDate, mode]);

  const selectedKey = getLocalDateKey(selectedDate);
  const todayKey = getLocalDateKey(new Date());

  const gridCells = useMemo(
    () => buildMonthGrid(viewYear, viewMonth, mode),
    [viewYear, viewMonth, mode]
  );

  const applyDateKeepTime = (targetDay: Date) => {
    const next = new Date(
      targetDay.getFullYear(),
      targetDay.getMonth(),
      targetDay.getDate(),
      selectedDate.getHours(),
      selectedDate.getMinutes(),
      0,
      0
    );
    onChange(next.toISOString());
    setOpen(false);
  };

  const handleTimeChange = (timeStr: string) => {
    const [hStr, mStr] = timeStr.split(':');
    const h = Number(hStr);
    const m = Number(mStr);
    if (!Number.isFinite(h) || !Number.isFinite(m)) return;
    const next = new Date(selectedDate);
    next.setHours(h, m, 0, 0);
    onChange(next.toISOString());
  };

  const handleQuickShortcut = (kind: 'now' | 'today' | 'yesterday') => {
    const now = new Date();
    if (kind === 'now') {
      onChange(now.toISOString());
      setOpen(false);
      return;
    }
    const target = new Date(now);
    if (kind === 'yesterday') {
      target.setDate(target.getDate() - 1);
    }
    target.setHours(selectedDate.getHours(), selectedDate.getMinutes(), 0, 0);
    onChange(target.toISOString());
    setOpen(false);
  };

  const otherMode: CalendarMode = mode === 'jalali' ? 'gregorian' : 'jalali';

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label className="text-xs font-medium text-slate-700">{label}</label>
        <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-[11px]">
          <button
            type="button"
            onClick={() => setMode('jalali')}
            className={`px-2 py-0.5 rounded-md font-medium cursor-pointer ${
              mode === 'jalali' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
            }`}
          >
            شمسی
          </button>
          <button
            type="button"
            onClick={() => setMode('gregorian')}
            className={`px-2 py-0.5 rounded-md font-medium cursor-pointer ${
              mode === 'gregorian' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
            }`}
          >
            میلادی
          </button>
        </div>
      </div>

      {/* ردیف نمایش تاریخ + ساعت */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          className="flex-1 flex items-center justify-between gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 hover:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
        >
          <span className="font-medium">{formatReadableDate(selectedDate, mode)}</span>
          <CalendarIcon className="w-4 h-4 text-slate-400 shrink-0" />
        </button>

        <div className="relative w-28 shrink-0">
          <input
            type="time"
            value={formatTimeHHMM(selectedDate)}
            onChange={(e) => handleTimeChange(e.target.value)}
            dir="ltr"
            className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2.5 text-sm text-center focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
        </div>
      </div>

      {/* میانبرهای سریع + معادل تقویم دیگر */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => handleQuickShortcut('now')}
            className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md bg-slate-100 hover:bg-emerald-50 hover:text-emerald-700 text-slate-600 cursor-pointer"
          >
            <Clock className="w-3 h-3" />
            <span>الان</span>
          </button>
          <button
            type="button"
            onClick={() => handleQuickShortcut('today')}
            className="px-2 py-0.5 rounded-md bg-slate-100 hover:bg-emerald-50 hover:text-emerald-700 text-slate-600 cursor-pointer"
          >
            امروز
          </button>
          <button
            type="button"
            onClick={() => handleQuickShortcut('yesterday')}
            className="px-2 py-0.5 rounded-md bg-slate-100 hover:bg-emerald-50 hover:text-emerald-700 text-slate-600 cursor-pointer"
          >
            دیروز
          </button>
        </div>

        <span className="text-slate-400">
          {otherMode === 'gregorian' ? 'میلادی: ' : 'شمسی: '}
          {formatReadableDate(selectedDate, otherMode)}
        </span>
      </div>

      {/* تقویم بازشونده */}
      {open && (
        <div className="mt-2 rounded-2xl border border-slate-200 bg-white p-3 shadow-md space-y-3">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                const prev = shiftMonth(viewYear, viewMonth, -1);
                setViewYear(prev.year);
                setViewMonth(prev.month);
              }}
              className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600 cursor-pointer"
              title="ماه قبل"
            >
              <ChevronRight className="w-4 h-4" />
            </button>

            <span className="text-xs font-bold text-slate-800">
              {getMonthLabel(viewYear, viewMonth, mode)}
            </span>

            <button
              type="button"
              onClick={() => {
                const next = shiftMonth(viewYear, viewMonth, 1);
                setViewYear(next.year);
                setViewMonth(next.month);
              }}
              className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600 cursor-pointer"
              title="ماه بعد"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-slate-400">
            {PERSIAN_WEEKDAYS_SHORT.map((wd) => (
              <div key={wd} className="py-1">
                {wd}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {gridCells.map((cell) => {
              const isSelected = cell.dateKey === selectedKey;
              const isToday = cell.dateKey === todayKey;
              return (
                <button
                  key={cell.dateKey}
                  type="button"
                  onClick={() => applyDateKeepTime(cell.date)}
                  className={`h-8 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-emerald-600 text-white font-bold shadow-xs'
                      : isToday
                        ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-400 font-bold'
                        : cell.inCurrentMonth
                          ? 'text-slate-700 hover:bg-slate-100'
                          : 'text-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {mode === 'jalali' ? toPersianDigits(cell.dayNumber) : cell.dayNumber}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
