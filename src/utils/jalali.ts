import { toPersianDigits } from './format';

export type CalendarMode = 'jalali' | 'gregorian';

const DEFAULT_CALENDAR_KEY = 'hesabyar_default_calendar';

export function getStoredCalendarMode(): CalendarMode {
  return localStorage.getItem(DEFAULT_CALENDAR_KEY) === 'gregorian' ? 'gregorian' : 'jalali';
}

export function setStoredCalendarMode(mode: CalendarMode): void {
  localStorage.setItem(DEFAULT_CALENDAR_KEY, mode);
}

export const JALALI_MONTH_NAMES = [
  'فروردین',
  'اردیبهشت',
  'خرداد',
  'تیر',
  'مرداد',
  'شهریور',
  'مهر',
  'آبان',
  'آذر',
  'دی',
  'بهمن',
  'اسفند',
];

export const GREGORIAN_MONTH_NAMES = [
  'ژانویه',
  'فوریه',
  'مارس',
  'آوریل',
  'مه',
  'ژوئن',
  'ژوئیه',
  'اوت',
  'سپتامبر',
  'اکتبر',
  'نوامبر',
  'دسامبر',
];

// شروع هفته از شنبه
export const PERSIAN_WEEKDAYS_SHORT = ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'];

export function gregorianToJalali(
  gy: number,
  gm: number,
  gd: number
): { jy: number; jm: number; jd: number } {
  const g_d_m = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
  const gy2 = gm > 2 ? gy + 1 : gy;
  let days =
    355666 +
    365 * gy +
    Math.floor((gy2 + 3) / 4) -
    Math.floor((gy2 + 99) / 100) +
    Math.floor((gy2 + 399) / 400) +
    gd +
    g_d_m[gm - 1];
  let jy = -1595 + 33 * Math.floor(days / 12053);
  days %= 12053;
  jy += 4 * Math.floor(days / 1461);
  days %= 1461;
  if (days > 365) {
    jy += Math.floor((days - 1) / 365);
    days = (days - 1) % 365;
  }
  const jm = days < 186 ? 1 + Math.floor(days / 31) : 7 + Math.floor((days - 186) / 30);
  const jd = 1 + (days < 186 ? days % 31 : (days - 186) % 30);
  return { jy, jm, jd };
}

export function jalaliToGregorian(
  jy: number,
  jm: number,
  jd: number
): { gy: number; gm: number; gd: number } {
  const jyAdj = jy + 1595;
  let days =
    -355668 +
    365 * jyAdj +
    Math.floor(jyAdj / 33) * 8 +
    Math.floor(((jyAdj % 33) + 3) / 4) +
    jd +
    (jm < 7 ? (jm - 1) * 31 : (jm - 7) * 30 + 186);
  let gy = 400 * Math.floor(days / 146097);
  days %= 146097;
  if (days > 36524) {
    gy += 100 * Math.floor(--days / 36524);
    days %= 36524;
    if (days >= 365) days++;
  }
  gy += 4 * Math.floor(days / 1461);
  days %= 1461;
  if (days > 365) {
    gy += Math.floor((days - 1) / 365);
    days = (days - 1) % 365;
  }
  let gd = days + 1;
  const sal_a = [
    0,
    31,
    (gy % 4 === 0 && gy % 100 !== 0) || gy % 400 === 0 ? 29 : 28,
    31,
    30,
    31,
    30,
    31,
    31,
    30,
    31,
    30,
    31,
  ];
  let gm = 1;
  for (gm = 1; gm <= 12 && gd > sal_a[gm]; gm++) {
    gd -= sal_a[gm];
  }
  return { gy, gm, gd };
}

export function isJalaliLeapYear(jy: number): boolean {
  const g = jalaliToGregorian(jy, 12, 30);
  const back = gregorianToJalali(g.gy, g.gm, g.gd);
  return back.jy === jy && back.jm === 12 && back.jd === 30;
}

export function getJalaliMonthLength(jy: number, jm: number): number {
  if (jm <= 6) return 31;
  if (jm <= 11) return 30;
  return isJalaliLeapYear(jy) ? 30 : 29;
}

export function getGregorianMonthLength(gy: number, gm: number): number {
  return new Date(gy, gm, 0).getDate();
}

export function getLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getDateParts(
  date: Date,
  mode: CalendarMode
): { year: number; month: number; day: number } {
  if (mode === 'jalali') {
    const { jy, jm, jd } = gregorianToJalali(
      date.getFullYear(),
      date.getMonth() + 1,
      date.getDate()
    );
    return { year: jy, month: jm, day: jd };
  }
  return {
    year: date.getFullYear(),
    month: date.getMonth() + 1,
    day: date.getDate(),
  };
}

export function dateFromParts(
  year: number,
  month: number,
  day: number,
  mode: CalendarMode,
  hours = 12,
  minutes = 0
): Date {
  if (mode === 'jalali') {
    const { gy, gm, gd } = jalaliToGregorian(year, month, day);
    return new Date(gy, gm - 1, gd, hours, minutes, 0, 0);
  }
  return new Date(year, month - 1, day, hours, minutes, 0, 0);
}

export function getMonthLabel(year: number, month: number, mode: CalendarMode): string {
  if (mode === 'jalali') {
    return `${JALALI_MONTH_NAMES[month - 1]} ${toPersianDigits(year)}`;
  }
  return `${GREGORIAN_MONTH_NAMES[month - 1]} ${year}`;
}

export function formatReadableDate(date: Date, mode: CalendarMode): string {
  const { year, month, day } = getDateParts(date, mode);
  if (mode === 'jalali') {
    return `${toPersianDigits(day)} ${JALALI_MONTH_NAMES[month - 1]} ${toPersianDigits(year)}`;
  }
  const mm = String(month).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return `${year}/${mm}/${dd}`;
}

export function formatTimeHHMM(date: Date): string {
  const h = String(date.getHours()).padStart(2, '0');
  const m = String(date.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

export interface CalendarCell {
  date: Date;
  dateKey: string;
  dayNumber: number;
  inCurrentMonth: boolean;
}

export function buildMonthGrid(year: number, month: number, mode: CalendarMode): CalendarCell[] {
  const monthLength =
    mode === 'jalali' ? getJalaliMonthLength(year, month) : getGregorianMonthLength(year, month);

  const firstDayDate = dateFromParts(year, month, 1, mode, 12, 0);
  // 0 = شنبه, 1 = یکشنبه, ..., 6 = جمعه
  const leadingEmpty = (firstDayDate.getDay() + 1) % 7;

  const cells: CalendarCell[] = [];

  // روزهای ماه قبل
  for (let i = leadingEmpty; i > 0; i--) {
    const prevDate = new Date(firstDayDate.getTime() - i * 86400000);
    const parts = getDateParts(prevDate, mode);
    cells.push({
      date: prevDate,
      dateKey: getLocalDateKey(prevDate),
      dayNumber: parts.day,
      inCurrentMonth: false,
    });
  }

  // روزهای ماه جاری
  for (let d = 1; d <= monthLength; d++) {
    const cellDate = dateFromParts(year, month, d, mode, 12, 0);
    cells.push({
      date: cellDate,
      dateKey: getLocalDateKey(cellDate),
      dayNumber: d,
      inCurrentMonth: true,
    });
  }

  // تکمیل ردیف آخر تا مضرب ۷
  const remainder = cells.length % 7;
  if (remainder > 0) {
    const trailingCount = 7 - remainder;
    const lastDate = cells[cells.length - 1].date;
    for (let i = 1; i <= trailingCount; i++) {
      const nextDate = new Date(lastDate.getTime() + i * 86400000);
      const parts = getDateParts(nextDate, mode);
      cells.push({
        date: nextDate,
        dateKey: getLocalDateKey(nextDate),
        dayNumber: parts.day,
        inCurrentMonth: false,
      });
    }
  }

  return cells;
}

export function shiftMonth(
  year: number,
  month: number,
  delta: number
): { year: number; month: number } {
  const total = year * 12 + (month - 1) + delta;
  const nextYear = Math.floor(total / 12);
  const nextMonth = ((total % 12) + 12) % 12 + 1;
  return { year: nextYear, month: nextMonth };
}
