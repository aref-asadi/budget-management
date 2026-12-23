import { useEffect, useMemo, useState } from 'react';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight } from 'lucide-react';
import {
  buildMonthGrid,
  formatReadableDate,
  getDateParts,
  getLocalDateKey,
  getMonthLabel,
  PERSIAN_WEEKDAYS_SHORT,
  shiftMonth,
  type CalendarMode,
} from '../utils/jalali';
import { toPersianDigits } from '../utils/format';

interface DateOnlyPickerProps {
  label: string;
  value: Date;
  onChange: (date: Date) => void;
  mode: CalendarMode;
}

export default function DateOnlyPicker({ label, value, onChange, mode }: DateOnlyPickerProps) {
  const [open, setOpen] = useState(false);

  const initialParts = getDateParts(value, mode);
  const [viewYear, setViewYear] = useState(initialParts.year);
  const [viewMonth, setViewMonth] = useState(initialParts.month);

  useEffect(() => {
    const parts = getDateParts(value, mode);
    setViewYear(parts.year);
    setViewMonth(parts.month);
  }, [value, mode]);

  const selectedKey = getLocalDateKey(value);
  const todayKey = getLocalDateKey(new Date());

  const gridCells = useMemo(
    () => buildMonthGrid(viewYear, viewMonth, mode),
    [viewYear, viewMonth, mode]
  );

  return (
    <div className="relative">
      <label className="block text-sm font-medium text-slate-800 mb-1">{label}</label>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="w-full min-h-11 flex items-center justify-between gap-2 rounded-xl border border-slate-300 bg-white px-3 text-base text-slate-900 hover:border-emerald-700 cursor-pointer"
      >
        <span className="font-medium truncate">{formatReadableDate(value, mode)}</span>
        <CalendarIcon className="w-3.5 h-3.5 text-slate-400 shrink-0" />
      </button>

      {open && (
        <div className="absolute z-30 mt-1.5 right-0 w-72 rounded-2xl border border-slate-200 bg-white p-3 shadow-lg space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                const prev = shiftMonth(viewYear, viewMonth, -1);
                setViewYear(prev.year);
                setViewMonth(prev.month);
              }}
              className="min-h-11 min-w-11 rounded-lg hover:bg-slate-100 text-slate-700 cursor-pointer"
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
              className="min-h-11 min-w-11 rounded-lg hover:bg-slate-100 text-slate-700 cursor-pointer"
              title="ماه بعد"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-medium text-slate-400">
            {PERSIAN_WEEKDAYS_SHORT.map((wd) => (
              <div key={wd} className="py-0.5">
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
                  onClick={() => {
                    onChange(cell.date);
                    setOpen(false);
                  }}
                  className={`min-h-11 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-emerald-600 text-white font-bold'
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
