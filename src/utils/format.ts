const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

export function toPersianDigits(input: string | number): string {
  return String(input).replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)]);
}

export function toEnglishDigits(input: string): string {
  return input
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632));
}

export function normalizePersianText(text: string): string {
  return toEnglishDigits(text)
    .trim()
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

export function parseNumericInput(raw: string): number {
  const cleaned = toEnglishDigits(raw).replace(/[^\d.]/g, '');
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function formatNumber(value: number): string {
  const formatted = new Intl.NumberFormat('fa-IR').format(Math.round(value));
  return formatted;
}

export function formatToman(value: number): string {
  const sign = value < 0 ? '−' : '';
  return `${sign}${formatNumber(Math.abs(value))} تومان`;
}

export function rialToToman(rial: number): number {
  return Math.round(rial / 10);
}

export function formatJalaliDate(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(date);
}

export function formatJalaliDateTime(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function getCurrentJalaliMonthRange(): { start: string; end: string; label: string } {
  const now = new Date();
  const label = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
    year: 'numeric',
    month: 'long',
  }).format(now);

  // تقریب دقیق شروع و پایان ماه جاری شمسی با پیدا کردن تغییر ماه
  const getMonthKey = (d: Date) =>
    new Intl.DateTimeFormat('en-US-u-ca-persian', { year: 'numeric', month: 'numeric' }).format(d);

  const currentKey = getMonthKey(now);

  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  while (getMonthKey(new Date(start.getTime() - 86400000)) === currentKey) {
    start.setDate(start.getDate() - 1);
  }

  const end = new Date(now);
  end.setHours(23, 59, 59, 999);
  while (getMonthKey(new Date(end.getTime() + 86400000)) === currentKey) {
    end.setDate(end.getDate() + 1);
  }

  return {
    start: start.toISOString(),
    end: end.toISOString(),
    label,
  };
}

export function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}
