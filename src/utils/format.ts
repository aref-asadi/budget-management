export type CurrencyMode = 'toman' | 'rial';

export const CURRENCY_STORAGE_KEY = 'hesabyar_default_currency';

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

export function getStoredCurrency(): CurrencyMode {
  return localStorage.getItem(CURRENCY_STORAGE_KEY) === 'rial' ? 'rial' : 'toman';
}

export function setStoredCurrency(mode: CurrencyMode): void {
  localStorage.setItem(CURRENCY_STORAGE_KEY, mode);
}

export function getCurrencyLabel(currency: CurrencyMode): string {
  return currency === 'rial' ? 'ریال' : 'تومان';
}

export function toDisplayAmount(amountToman: number, currency: CurrencyMode): number {
  return currency === 'rial' ? Math.round(amountToman * 10) : Math.round(amountToman);
}

export function fromInputAmount(rawValue: number, currency: CurrencyMode): number {
  return currency === 'rial' ? rialToToman(rawValue) : Math.round(rawValue);
}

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

export function formatAmountInput(raw: string): string {
  const digits = toEnglishDigits(raw)
    .replace(/\D/g, '')
    .replace(/^0+(?=\d)/, '');
  if (!digits) return '';
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

const PERSIAN_ONES = ['', 'یک', 'دو', 'سه', 'چهار', 'پنج', 'شش', 'هفت', 'هشت', 'نه'];
const PERSIAN_TEENS = [
  'ده',
  'یازده',
  'دوازده',
  'سیزده',
  'چهارده',
  'پانزده',
  'شانزده',
  'هفده',
  'هجده',
  'نوزده',
];
const PERSIAN_TENS = ['', '', 'بیست', 'سی', 'چهل', 'پنجاه', 'شصت', 'هفتاد', 'هشتاد', 'نود'];
const PERSIAN_HUNDREDS = [
  '',
  'صد',
  'دویست',
  'سیصد',
  'چهارصد',
  'پانصد',
  'ششصد',
  'هفتصد',
  'هشتصد',
  'نهصد',
];
const PERSIAN_SCALES = ['', 'هزار', 'میلیون', 'میلیارد', 'تریلیون'];

function threeDigitsToPersianWords(n: number): string {
  const parts: string[] = [];
  const hundreds = Math.floor(n / 100);
  const remainder = n % 100;

  if (hundreds > 0) parts.push(PERSIAN_HUNDREDS[hundreds]);
  if (remainder >= 10 && remainder < 20) {
    parts.push(PERSIAN_TEENS[remainder - 10]);
  } else {
    const tens = Math.floor(remainder / 10);
    const ones = remainder % 10;
    if (tens > 0) parts.push(PERSIAN_TENS[tens]);
    if (ones > 0) parts.push(PERSIAN_ONES[ones]);
  }

  return parts.join(' و ');
}

export function numberToPersianWords(value: number): string {
  const rounded = Math.round(value);
  if (!Number.isFinite(rounded) || rounded === 0) return 'صفر';

  const isNegative = rounded < 0;
  let remaining = Math.abs(rounded);
  const groups: string[] = [];
  let scaleIndex = 0;

  while (remaining > 0 && scaleIndex < PERSIAN_SCALES.length) {
    const chunk = remaining % 1000;
    if (chunk > 0) {
      const words = threeDigitsToPersianWords(chunk);
      const scale = PERSIAN_SCALES[scaleIndex];
      groups.unshift(scale ? `${words} ${scale}` : words);
    }
    remaining = Math.floor(remaining / 1000);
    scaleIndex += 1;
  }

  const result = groups.join(' و ');
  return isNegative ? `منفی ${result}` : result;
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat('fa-IR').format(Math.round(value));
}

export function formatToman(value: number): string {
  const sign = value < 0 ? '−' : '';
  return `${sign}${formatNumber(Math.abs(value))} تومان`;
}

export function formatMoney(amountToman: number, currency: CurrencyMode = 'toman'): string {
  const display = toDisplayAmount(amountToman, currency);
  const sign = display < 0 ? '−' : '';
  return `${sign}${formatNumber(Math.abs(display))} ${getCurrencyLabel(currency)}`;
}

export function formatCompactNumber(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '−' : '';
  const fmt = (n: number) => {
    const rounded = Math.round(n * 10) / 10;
    return toPersianDigits(Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1));
  };
  if (abs >= 1_000_000_000) return `${sign}${fmt(abs / 1_000_000_000)} م‌د`;
  if (abs >= 1_000_000) return `${sign}${fmt(abs / 1_000_000)} م`;
  if (abs >= 1_000) return `${sign}${fmt(abs / 1_000)} هـ`;
  return `${sign}${formatNumber(abs)}`;
}

export function formatCompactMoney(amountToman: number, currency: CurrencyMode = 'toman'): string {
  return formatCompactNumber(toDisplayAmount(amountToman, currency));
}

export function toDateOnly(value: string | Date): string {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) throw new Error('تاریخ واردشده معتبر نیست.');
    return getLocalDateKey(value);
  }
  const dateOnlyMatch = value.match(/^(\d{4}-\d{2}-\d{2})$/);
  if (dateOnlyMatch) {
    const [year, month, day] = dateOnlyMatch[1].split('-').map(Number);
    const date = new Date(year, month - 1, day, 12);
    if (
      date.getFullYear() !== year ||
      date.getMonth() !== month - 1 ||
      date.getDate() !== day
    ) {
      throw new Error('تاریخ واردشده معتبر نیست.');
    }
    return dateOnlyMatch[1];
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) throw new Error('تاریخ واردشده معتبر نیست.');
  return getLocalDateKey(parsed);
}

export function getLocalToday(): string {
  return getLocalDateKey(new Date());
}

function getLocalDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function dateOnlyAsLocalDate(value: string): Date {
  const date = toDateOnly(value);
  const [year, month, day] = date.split('-').map(Number);
  return new Date(year, month - 1, day, 12);
}

export function rialToToman(rial: number): number {
  return Math.round(rial / 10);
}

export function formatJalaliDate(isoDate: string): string {
  const date = dateOnlyAsLocalDate(isoDate);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(date);
}

export function formatJalaliDateTime(isoDate: string): string {
  const date = dateOnlyAsLocalDate(isoDate);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export function getCurrentJalaliMonthRange(): { start: string; end: string; label: string } {
  const now = new Date();
  const label = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
    year: 'numeric',
    month: 'long',
  }).format(now);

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
    start: getLocalDateKey(start),
    end: getLocalDateKey(end),
    label,
  };
}

export function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}
