import type { Account, TransactionType } from '../types/finance';
import { rialToToman, toEnglishDigits } from './format';

export interface ParsedSmsResult {
  type: TransactionType;
  amountToman: number | null;
  rawAmount: number | null;
  detectedCurrency: 'rial' | 'toman';
  cardLast4?: string;
  matchedAccountId?: string;
  bankName?: string;
  dateIso?: string;
  confidence: 'high' | 'medium' | 'low';
}

const KNOWN_BANKS: { keywords: string[]; label: string }[] = [
  { keywords: ['ملت', 'mellat'], label: 'بانک ملت' },
  { keywords: ['سامان', 'saman'], label: 'بانک سامان' },
  { keywords: ['بلو', 'blu'], label: 'بلوبانک' },
  { keywords: ['ملی', 'melli'], label: 'بانک ملی' },
  { keywords: ['پاسارگاد', 'pasargad'], label: 'بانک پاسارگاد' },
  { keywords: ['پارسیان', 'parsian'], label: 'بانک پارسیان' },
  { keywords: ['تجارت', 'tejarat'], label: 'بانک تجارت' },
  { keywords: ['سپه', 'sepah'], label: 'بانک سپه' },
  { keywords: ['صادرات', 'saderat'], label: 'بانک صادرات' },
  { keywords: ['رفاه', 'refah'], label: 'بانک رفاه' },
  { keywords: ['کشاورزی', 'keshavarzi'], label: 'بانک کشاورزی' },
  { keywords: ['آینده', 'ayandeh'], label: 'بانک آینده' },
  { keywords: ['شهر', 'shahr'], label: 'بانک شهر' },
  { keywords: ['مسکن', 'maskan'], label: 'بانک مسکن' },
  { keywords: ['ویپاد', 'wepod'], label: 'ویپاد' },
  { keywords: ['رسالت', 'resalat'], label: 'بانک رسالت' },
];

const INCOME_KEYWORDS = [
  'واریز',
  'واريز',
  'افزایش',
  'افزايش',
  'دریافت',
  'دريافت',
  'بستانکار',
  'سود',
  'برگشت وجه',
  'بازگشت وجه',
];

const EXPENSE_KEYWORDS = [
  'برداشت',
  'خرید',
  'خريد',
  'پرداخت',
  'بدهکار',
  'کسر',
  'انتقال از',
  'کارمزد',
  'قبض',
];

function parseNumericToken(token: string): number {
  const cleaned = token.replace(/[,،\s]/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
}

export function parseBankSms(rawText: string, accounts: Account[]): ParsedSmsResult {
  const normalized = toEnglishDigits(rawText)
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .trim();

  const lower = normalized.toLowerCase();

  // 1. تشخیص نام بانک
  let bankName: string | undefined;
  for (const bank of KNOWN_BANKS) {
    if (bank.keywords.some((kw) => lower.includes(kw))) {
      bankName = bank.label;
      break;
    }
  }

  // 2. تشخیص نوع تراکنش (واریز یا برداشت)
  let type: TransactionType = 'expense';
  const hasIncomeKeyword = INCOME_KEYWORDS.some((kw) => normalized.includes(kw));
  const hasExpenseKeyword = EXPENSE_KEYWORDS.some((kw) => normalized.includes(kw));

  if (hasIncomeKeyword && !hasExpenseKeyword) {
    type = 'income';
  } else if (hasExpenseKeyword && !hasIncomeKeyword) {
    type = 'expense';
  } else if (/\+\s*[\d,،]{3,}/.test(normalized)) {
    type = 'income';
  } else if (/-\s*[\d,،]{3,}/.test(normalized)) {
    type = 'expense';
  }

  // 3. تشخیص واحد پول (پیامک بانک‌های ایران پیش‌فرض ریال است مگر تومان صریح باشد)
  const detectedCurrency: 'rial' | 'toman' =
    normalized.includes('تومان') && !normalized.includes('ریال') ? 'toman' : 'rial';

  // 4. استخراج مبلغ تراکنش (با حذف خطوط مانده/موجودی برای جلوگیری از اشتباه)
  const lines = normalized
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const nonBalanceLines = lines.filter(
    (line) => !/(مانده|موجودی|موجودي|موجودی قابل برداشت)/.test(line)
  );
  const searchPool = nonBalanceLines.length > 0 ? nonBalanceLines.join('\n') : normalized;

  let rawAmount: number | null = null;

  // اولویت ۱: مبلغ کنار کلیدواژه صریح
  const explicitRegex =
    /(?:مبلغ|برداشت|واریز|خرید|پرداخت|انتقال|مبلغ تراکنش)\s*:?\s*[+-]?\s*([\d,،]{3,})/;
  const explicitMatch = searchPool.match(explicitRegex);
  if (explicitMatch?.[1]) {
    rawAmount = parseNumericToken(explicitMatch[1]);
  }

  // اولویت ۲: عدد دارای علامت + یا - یا همراه با ریال/تومان
  if (!rawAmount) {
    const signedOrCurrencyRegex =
      /(?:[+-]\s*([\d,،]{3,})|([\d,،]{3,})\s*(?:ریال|ريال|تومان|IRR))/;
    const match = searchPool.match(signedOrCurrencyRegex);
    const token = match?.[1] || match?.[2];
    if (token) {
      rawAmount = parseNumericToken(token);
    }
  }

  // اولویت ۳: اولین عدد با جداکننده هزارگان در خطوط غیر از مانده
  if (!rawAmount) {
    const commaNumberMatch = searchPool.match(/\b(\d{1,3}(?:[,،]\d{3})+)\b/);
    if (commaNumberMatch?.[1]) {
      rawAmount = parseNumericToken(commaNumberMatch[1]);
    }
  }

  const amountToman =
    rawAmount && rawAmount > 0
      ? detectedCurrency === 'rial'
        ? rialToToman(rawAmount)
        : rawAmount
      : null;

  // 5. استخراج ۴ رقم آخر کارت یا شماره حساب
  let cardLast4: string | undefined;
  const cardPatterns = [
    /(?:کارت|حساب|شماره کارت)\s*:?\s*(?:[\d*xX-]*?)(\d{4})\b/,
    /(?:\*{2,}|x{2,}|-{2,})(\d{4})\b/i,
    /\b(?:6037|6104|6219|6221|6273|6274|6276|6277|6280|5892|5894|5022|5029|5041|5054|6362|6393|6396)\d{8}(\d{4})\b/,
  ];

  for (const pattern of cardPatterns) {
    const m = normalized.match(pattern);
    if (m?.[1]) {
      cardLast4 = m[1];
      break;
    }
  }

  // تطبیق خودکار با حساب‌های تعریف‌شده کاربر
  let matchedAccountId: string | undefined;
  const activeAccounts = accounts.filter((a) => !a.isArchived);
  if (cardLast4) {
    const byCard = activeAccounts.find((a) => a.cardLast4 === cardLast4);
    if (byCard) matchedAccountId = byCard.id;
  }
  if (!matchedAccountId && bankName) {
    const shortBank = bankName.replace('بانک ', '');
    const byBank = activeAccounts.find(
      (a) =>
        a.bankName?.includes(shortBank) ||
        a.name.includes(shortBank)
    );
    if (byBank) matchedAccountId = byBank.id;
  }

  // 6. استخراج ساعت (در صورت وجود در پیامک) و ترکیب با تاریخ امروز
  let dateIso: string | undefined;
  const timeMatch = normalized.match(/\b([01]?\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?\b/);
  if (timeMatch) {
    const d = new Date();
    d.setHours(Number(timeMatch[1]), Number(timeMatch[2]), Number(timeMatch[3] || 0), 0);
    dateIso = d.toISOString();
  }

  const confidence: 'high' | 'medium' | 'low' =
    amountToman && (bankName || cardLast4 || hasIncomeKeyword || hasExpenseKeyword)
      ? 'high'
      : amountToman
        ? 'medium'
        : 'low';

  return {
    type,
    amountToman,
    rawAmount,
    detectedCurrency,
    cardLast4,
    matchedAccountId,
    bankName,
    dateIso,
    confidence,
  };
}

export const SAMPLE_BANK_SMS = `بانک ملت
برداشت از حساب
کارت: ****4821
مبلغ: 2,450,000 ریال
ساعت: 14:25
مانده: 18,320,000 ریال`;
