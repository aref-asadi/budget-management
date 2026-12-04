import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  CheckCircle2,
  ClipboardPaste,
  Clock,
  MessageSquareText,
  Pencil,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  Account,
  Category,
  ItemHistory,
  Transaction,
  TransactionStatus,
  TransactionType,
} from '../types/finance';
import {
  createTransaction,
  findDuplicateSmsTransaction,
  getSuggestedUnits,
  searchItemHistory,
  updateTransaction,
} from '../db/database';
import {
  formatAmountInput,
  formatJalaliDateTime,
  formatToman,
  numberToPersianWords,
  parseNumericInput,
  rialToToman,
  toPersianDigits,
} from '../utils/format';
import {
  parseBankSms,
  SAMPLE_BANK_SMS,
  type ParsedSmsResult,
} from '../utils/smsParser';
import DateTimePicker from './DateTimePicker';

interface TransactionFormProps {
  accounts: Account[];
  categories: Category[];
  initialSmsText?: string;
  initialDate?: Date;
  editingTransaction?: Transaction | null;
  onClearInitialSms?: () => void;
  onClearInitialDate?: () => void;
  onCancelEdit?: () => void;
  onSaved?: (status: TransactionStatus) => void;
}

const DEFAULT_CURRENCY_KEY = 'hesabyar_default_currency';

function getStoredDefaultCurrency(): 'toman' | 'rial' {
  return localStorage.getItem(DEFAULT_CURRENCY_KEY) === 'rial' ? 'rial' : 'toman';
}

function buildDateWithCurrentTime(date: Date): string {
  const now = new Date();
  const combined = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
    now.getHours(),
    now.getMinutes(),
    0,
    0
  );
  return combined.toISOString();
}

export default function TransactionForm({
  accounts,
  categories,
  initialSmsText,
  initialDate,
  editingTransaction,
  onClearInitialSms,
  onClearInitialDate,
  onCancelEdit,
  onSaved,
}: TransactionFormProps) {
  const activeAccounts = useMemo(() => accounts.filter((a) => !a.isArchived), [accounts]);
  const isEditMode = Boolean(editingTransaction);

  const [type, setType] = useState<TransactionType>('expense');
  const [currencyMode, setCurrencyMode] = useState<'toman' | 'rial'>(() =>
    getStoredDefaultCurrency()
  );
  const [amountInput, setAmountInput] = useState('');
  const [accountId, setAccountId] = useState('');
  const [toAccountId, setToAccountId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [dateIso, setDateIso] = useState(() =>
    initialDate ? buildDateWithCurrentTime(initialDate) : new Date().toISOString()
  );
  const [description, setDescription] = useState('');
  const [quantityInput, setQuantityInput] = useState('');
  const [unit, setUnit] = useState('');
  const [note, setNote] = useState('');

  // Smart Suggestions
  const [suggestions, setSuggestions] = useState<ItemHistory[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [unitSuggestions, setUnitSuggestions] = useState<string[]>([]);

  // SMS Parser
  const [smsOpen, setSmsOpen] = useState(false);
  const [smsText, setSmsText] = useState('');
  const [smsResult, setSmsResult] = useState<ParsedSmsResult | null>(null);
  const [duplicateWarning, setDuplicateWarning] = useState<Transaction | null>(null);

  // Feedback
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // پر کردن فرم در حالت ویرایش تراکنش
  useEffect(() => {
    if (!editingTransaction) return;
    setType(editingTransaction.type);
    setCurrencyMode('toman');
    setAmountInput(formatAmountInput(String(editingTransaction.amount)));
    setAccountId(editingTransaction.accountId);
    setToAccountId(editingTransaction.toAccountId ?? '');
    setCategoryId(editingTransaction.categoryId ?? '');
    setDateIso(editingTransaction.date);
    setDescription(editingTransaction.description);
    setQuantityInput(editingTransaction.quantity ? String(editingTransaction.quantity) : '');
    setUnit(editingTransaction.unit ?? '');
    setNote(editingTransaction.note ?? '');
    setSmsOpen(false);
    setDuplicateWarning(null);
    setError(null);
    setSuccess(null);
  }, [editingTransaction]);

  // تنظیم تاریخ پیش‌فرض وقتی از تقویم وارد فرم ثبت می‌شویم
  useEffect(() => {
    if (initialDate && !editingTransaction) {
      setDateIso(buildDateWithCurrentTime(initialDate));
      onClearInitialDate?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialDate, editingTransaction]);

  // مقدار پیش‌فرض حساب
  useEffect(() => {
    if (!accountId && activeAccounts.length > 0) {
      setAccountId(activeAccounts[0].id);
    }
    if (!toAccountId && activeAccounts.length > 1) {
      setToAccountId(activeAccounts[1].id);
    }
  }, [activeAccounts, accountId, toAccountId]);

  // دریافت واحدهای پیشنهادی
  useEffect(() => {
    getSuggestedUnits().then(setUnitSuggestions);
  }, []);

  // ساجست هوشمند شرح تراکنش از تاریخچه
  useEffect(() => {
    if (type === 'transfer') {
      setSuggestions([]);
      return;
    }
    let cancelled = false;
    searchItemHistory(description, 6).then((items) => {
      if (!cancelled) setSuggestions(items);
    });
    return () => {
      cancelled = true;
    };
  }, [description, type]);

  // تحلیل خودکار اگر متن پیامک از طریق Share یا لینک رسیده باشد
  useEffect(() => {
    if (initialSmsText && initialSmsText.trim()) {
      setSmsOpen(true);
      setSmsText(initialSmsText);
      applySmsParsing(initialSmsText);
      onClearInitialSms?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialSmsText]);

  const filteredCategories = useMemo(
    () => categories.filter((c) => c.type === (type === 'income' ? 'income' : 'expense')),
    [categories, type]
  );

  const rawNumericAmount = parseNumericInput(amountInput);
  const amountToman =
    currencyMode === 'rial' ? rialToToman(rawNumericAmount) : Math.round(rawNumericAmount);

  const parsedQuantity = parseNumericInput(quantityInput);
  const computedUnitPrice =
    amountToman > 0 && parsedQuantity > 0 ? Math.round(amountToman / parsedQuantity) : null;

  const applySmsParsing = (textToParse: string) => {
    if (!textToParse.trim()) {
      setSmsResult(null);
      setDuplicateWarning(null);
      return;
    }
    const result = parseBankSms(textToParse, accounts);
    setSmsResult(result);

    if (result.type === 'income' || result.type === 'expense') {
      setType(result.type);
    }
    if (result.amountToman) {
      setCurrencyMode('toman');
      setAmountInput(formatAmountInput(String(result.amountToman)));
    }
    if (result.matchedAccountId) {
      setAccountId(result.matchedAccountId);
    }
    if (result.dateIso) {
      setDateIso(result.dateIso);
    }

    // بررسی تکراری بودن پیامک در دیتابیس محلی
    findDuplicateSmsTransaction({
      rawSms: textToParse,
      amountToman: result.amountToman,
      type: result.type,
      dateIso: result.dateIso,
    }).then(setDuplicateWarning);
  };

  const handlePasteFromClipboard = async () => {
    try {
      const clip = await navigator.clipboard.readText();
      if (clip) {
        setSmsText(clip);
        applySmsParsing(clip);
      }
    } catch {
      setError('دسترسی به کلیپ‌بورد توسط مرورگر مجاز نبود؛ متن پیامک را دستی پیست کنید.');
    }
  };

  const handleSelectSuggestion = (item: ItemHistory) => {
    setDescription(item.title);
    if (item.lastCategoryId) {
      const exists = filteredCategories.some((c) => c.id === item.lastCategoryId);
      if (exists) setCategoryId(item.lastCategoryId);
    }
    if (item.lastUnit) setUnit(item.lastUnit);
    if (item.lastQuantity && !quantityInput) setQuantityInput(String(item.lastQuantity));
    if (item.lastAmount && !amountInput) {
      setCurrencyMode('toman');
      setAmountInput(formatAmountInput(String(item.lastAmount)));
    }
    setShowSuggestions(false);
  };

  const saveTransaction = async (status: TransactionStatus) => {
    setError(null);
    setSuccess(null);

    if (amountToman <= 0) {
      setError('لطفاً مبلغ معتبر وارد کنید.');
      return;
    }
    if (!accountId) {
      setError('لطفاً حساب مبدا را انتخاب کنید.');
      return;
    }
    if (type === 'transfer') {
      if (!toAccountId || toAccountId === accountId) {
        setError('برای انتقال بین حساب‌ها، حساب مقصد باید متفاوت از حساب مبدا باشد.');
        return;
      }
    }
    if (status === 'completed' && type !== 'transfer' && !description.trim()) {
      setError('شرح تراکنش را وارد کنید یا روی «بعداً مشخص می‌کنم» بزنید.');
      return;
    }

    const finalDescription =
      description.trim() ||
      (type === 'transfer'
        ? 'انتقال بین حساب‌ها'
        : smsResult?.bankName
          ? `تراکنش ${smsResult.bankName}`
          : 'تراکنش بدون شرح');

    if (editingTransaction) {
      await updateTransaction(editingTransaction.id, {
        type,
        status: editingTransaction.status === 'pending' ? 'completed' : editingTransaction.status,
        amount: amountToman,
        date: dateIso || new Date().toISOString(),
        accountId,
        toAccountId: type === 'transfer' ? toAccountId : undefined,
        categoryId: type === 'transfer' ? undefined : categoryId || undefined,
        description: finalDescription,
        quantity: parsedQuantity > 0 ? parsedQuantity : undefined,
        unit: unit.trim() || undefined,
        note: note.trim() || undefined,
      });
      onSaved?.('completed');
      return;
    }

    await createTransaction({
      type,
      status,
      amount: amountToman,
      date: dateIso || new Date().toISOString(),
      accountId,
      toAccountId: type === 'transfer' ? toAccountId : undefined,
      categoryId: type === 'transfer' ? undefined : categoryId || undefined,
      description: finalDescription,
      quantity: parsedQuantity > 0 ? parsedQuantity : undefined,
      unit: unit.trim() || undefined,
      rawSms: smsText.trim() || undefined,
      note: note.trim() || undefined,
    });

    // بازنشانی فرم و به‌روزرسانی واحدها
    setAmountInput('');
    setDescription('');
    setQuantityInput('');
    setUnit('');
    setNote('');
    setSmsText('');
    setSmsResult(null);
    setDuplicateWarning(null);
    setDateIso(new Date().toISOString());
    getSuggestedUnits().then(setUnitSuggestions);

    setSuccess(
      status === 'pending'
        ? 'تراکنش در صندوق «معلق‌ها» ذخیره شد تا بعداً تکمیل کنید.'
        : 'تراکنش با موفقیت ثبت شد و در تاریخچه ساجست هوشمند ذخیره گردید.'
    );
    setTimeout(() => setSuccess(null), 3500);
    onSaved?.(status);
  };

  return (
    <div className="space-y-5">
      {/* بنر حالت ویرایش */}
      {isEditMode && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-amber-900">
            <Pencil className="w-4 h-4 shrink-0" />
            <span className="text-xs font-bold">در حال ویرایش تراکنش</span>
          </div>
          <button
            type="button"
            onClick={onCancelEdit}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white border border-amber-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            <span>انصراف</span>
          </button>
        </div>
      )}

      {/* باکس هوشمند پیامک بانکی (فقط در حالت ثبت جدید) */}
      {!isEditMode && (
        <section className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <button
            type="button"
            onClick={() => setSmsOpen((prev) => !prev)}
            className="w-full px-4 py-3.5 flex items-center justify-between text-right hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                <MessageSquareText className="w-5 h-5" />
              </span>
              <div>
                <h3 className="font-bold text-sm text-slate-800">خواندن خودکار از پیامک بانکی</h3>
                <p className="text-xs text-slate-500">
                  متن اس‌ام‌اس بانک را پیست کنید تا مبلغ، تاریخ، نوع تراکنش و کارت خودکار پر شود
                </p>
              </div>
            </div>
            <span className="text-xs font-medium text-indigo-600">
              {smsOpen ? 'بستن' : 'باز کردن'}
            </span>
          </button>

          {smsOpen && (
            <div className="px-4 pb-4 pt-2 border-t border-slate-100 space-y-3">
              <textarea
                rows={3}
                value={smsText}
                onChange={(e) => {
                  setSmsText(e.target.value);
                  if (e.target.value.trim().length > 10) {
                    applySmsParsing(e.target.value);
                  } else {
                    setSmsResult(null);
                    setDuplicateWarning(null);
                  }
                }}
                placeholder="متن پیامک بانکی را اینجا پیست کنید..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handlePasteFromClipboard}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium cursor-pointer"
                >
                  <ClipboardPaste className="w-3.5 h-3.5" />
                  <span>پیست سریع از کلیپ‌بورد</span>
                </button>

                <button
                  type="button"
                  onClick={() => applySmsParsing(smsText)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>تحلیل مجدد</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setSmsText(SAMPLE_BANK_SMS);
                    applySmsParsing(SAMPLE_BANK_SMS);
                  }}
                  className="text-xs text-slate-500 hover:text-indigo-600 underline cursor-pointer mr-auto"
                >
                  تست با پیامک نمونه
                </button>
              </div>

              {duplicateWarning && (
                <div className="rounded-xl bg-amber-50 border border-amber-300 p-3 flex items-start gap-2 text-xs text-amber-950">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold">احتمال پیامک تکراری</p>
                    <p className="text-[11px] text-amber-900 mt-0.5">
                      تراکنش مشابهی («{duplicateWarning.description}» به مبلغ{' '}
                      {formatToman(duplicateWarning.amount)}) در تاریخ{' '}
                      {formatJalaliDateTime(duplicateWarning.date)} قبلاً ثبت شده است.
                    </p>
                  </div>
                </div>
              )}

              {smsResult && (
                <div className="rounded-xl bg-indigo-50/70 border border-indigo-200 p-3 flex flex-wrap items-center justify-between gap-2 text-xs text-indigo-950">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold">تشخیص پیامک:</span>
                    {smsResult.bankName && (
                      <span className="px-2 py-0.5 rounded-md bg-white border border-indigo-200">
                        {smsResult.bankName}
                      </span>
                    )}
                    <span className="px-2 py-0.5 rounded-md bg-white border border-indigo-200">
                      {smsResult.type === 'income' ? 'واریز (درآمد)' : 'برداشت (هزینه)'}
                    </span>
                    {smsResult.amountToman && (
                      <span className="px-2 py-0.5 rounded-md bg-white border border-indigo-200 font-bold">
                        {formatToman(smsResult.amountToman)}
                      </span>
                    )}
                    {smsResult.hasExtractedDate && smsResult.dateIso && (
                      <span className="px-2 py-0.5 rounded-md bg-white border border-indigo-200">
                        تاریخ: {formatJalaliDateTime(smsResult.dateIso)}
                      </span>
                    )}
                    {smsResult.cardLast4 && (
                      <span className="px-2 py-0.5 rounded-md bg-white border border-indigo-200 font-mono">
                        کارت {toPersianDigits(smsResult.cardLast4)}
                      </span>
                    )}
                  </div>

                  {smsResult.amountToman && (
                    <button
                      type="button"
                      onClick={() => saveTransaction('pending')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white font-medium cursor-pointer"
                    >
                      <Clock className="w-3.5 h-3.5" />
                      <span>ذخیره سریع در معلق‌ها</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 text-xs px-4 py-3 rounded-xl">
          {error}
        </div>
      )}

      {success && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs px-4 py-3 rounded-xl flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{success}</span>
        </div>
      )}

      {/* فرم اصلی ثبت / ویرایش تراکنش */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          saveTransaction('completed');
        }}
        className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-5"
      >
        {/* انتخاب نوع تراکنش */}
        <div className="grid grid-cols-3 gap-2 p-1 rounded-xl bg-slate-100">
          <button
            type="button"
            onClick={() => {
              setType('expense');
              setCategoryId('');
            }}
            className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              type === 'expense'
                ? 'bg-rose-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ArrowUpRight className="w-4 h-4" />
            <span>هزینه</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setType('income');
              setCategoryId('');
            }}
            className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              type === 'income'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ArrowDownLeft className="w-4 h-4" />
            <span>درآمد</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setType('transfer');
              setCategoryId('');
            }}
            className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              type === 'transfer'
                ? 'bg-sky-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ArrowLeftRight className="w-4 h-4" />
            <span>انتقال حساب</span>
          </button>
        </div>

        {/* مبلغ + انتخابگر تاریخ دوحالته (شمسی/میلادی) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-medium text-slate-700">مبلغ *</label>
              <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setCurrencyMode('toman')}
                  className={`px-2 py-0.5 rounded-md font-medium cursor-pointer ${
                    currencyMode === 'toman' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
                  }`}
                >
                  تومان
                </button>
                <button
                  type="button"
                  onClick={() => setCurrencyMode('rial')}
                  className={`px-2 py-0.5 rounded-md font-medium cursor-pointer ${
                    currencyMode === 'rial' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
                  }`}
                >
                  ریال
                </button>
              </div>
            </div>
            <input
              type="text"
              inputMode="numeric"
              value={amountInput}
              onChange={(e) => setAmountInput(formatAmountInput(e.target.value))}
              placeholder={currencyMode === 'rial' ? 'مثلاً 2,500,000' : 'مثلاً 250,000'}
              dir="ltr"
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base font-bold text-left focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
            {amountToman > 0 && (
              <div className="mt-1 space-y-0.5">
                {currencyMode === 'rial' && (
                  <p className="text-[11px] text-slate-500">
                    معادل ذخیره: <span className="font-bold text-slate-700">{formatToman(amountToman)}</span>
                  </p>
                )}
                <p className="text-[11px] text-emerald-700 font-medium">
                  {numberToPersianWords(amountToman)} تومان
                </p>
              </div>
            )}
          </div>

          <DateTimePicker value={dateIso} onChange={setDateIso} />
        </div>

        {/* حساب مبدا و مقصد */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              {type === 'income' ? 'حساب مقصد (واریز به)' : 'حساب مبدا'}
            </label>
            <select
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              {activeAccounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name}
                  {acc.cardLast4 ? ` (${toPersianDigits(acc.cardLast4)})` : ''}
                </option>
              ))}
            </select>
          </div>

          {type === 'transfer' ? (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">حساب مقصد</label>
              <select
                value={toAccountId}
                onChange={(e) => setToAccountId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                {activeAccounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name}
                    {acc.cardLast4 ? ` (${toPersianDigits(acc.cardLast4)})` : ''}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">دسته‌بندی</label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                <option value="">انتخاب دسته‌بندی...</option>
                {filteredCategories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* شرح تراکنش با ساجست هوشمند */}
        <div className="relative">
          <label className="block text-xs font-medium text-slate-700 mb-1.5">
            شرح تراکنش {type !== 'transfer' ? '(با تکمیل خودکار از تاریخچه)' : '(اختیاری)'}
          </label>
          <input
            type="text"
            value={description}
            onFocus={() => setShowSuggestions(true)}
            onBlur={() => setTimeout(() => setShowSuggestions(false), 180)}
            onChange={(e) => {
              setDescription(e.target.value);
              setShowSuggestions(true);
            }}
            placeholder={
              type === 'income'
                ? 'مثلاً حقوق آذرماه، تسویه پروژه...'
                : type === 'transfer'
                  ? 'مثلاً انتقال به کارت پس‌انداز'
                  : 'مثلاً سیب قرمز، بنزین، نان سنگک، اینترنت...'
            }
            className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />

          {showSuggestions && suggestions.length > 0 && type !== 'transfer' && (
            <div className="absolute z-20 mt-1 inset-x-0 bg-white rounded-xl border border-slate-200 shadow-lg divide-y divide-slate-100 overflow-hidden">
              {suggestions.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onMouseDown={() => handleSelectSuggestion(item)}
                  className="w-full px-3.5 py-2.5 text-right hover:bg-emerald-50 flex items-center justify-between gap-2 transition-colors cursor-pointer"
                >
                  <div>
                    <p className="text-sm font-medium text-slate-800">{item.title}</p>
                    <p className="text-[11px] text-slate-500">
                      {item.lastQuantity && item.lastUnit
                        ? `آخرین بار: ${toPersianDigits(item.lastQuantity)} ${item.lastUnit}`
                        : item.lastUnit
                          ? `واحد: ${item.lastUnit}`
                          : `${toPersianDigits(item.usageCount)} بار ثبت شده`}
                    </p>
                  </div>
                  {item.lastUnitPrice && item.lastUnit ? (
                    <span className="text-xs font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-lg">
                      هر {item.lastUnit} {formatToman(item.lastUnitPrice)}
                    </span>
                  ) : item.lastAmount ? (
                    <span className="text-xs text-slate-500">{formatToman(item.lastAmount)}</span>
                  ) : null}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* مقدار و واحد مقدار + محاسبه قیمت واحد */}
        {type !== 'transfer' && (
          <div className="space-y-2.5">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  مقدار (اختیاری)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={quantityInput}
                  onChange={(e) => setQuantityInput(e.target.value)}
                  placeholder="مثلاً 2 یا 1.5"
                  dir="ltr"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-left focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  واحد مقدار (اختیاری)
                </label>
                <input
                  type="text"
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  placeholder="مثلاً کیلوگرم، عدد، بسته"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>

            {/* چیپ‌های ساجست سریع واحد */}
            <div className="flex flex-wrap items-center gap-1.5">
              {unitSuggestions.slice(0, 9).map((u) => (
                <button
                  key={u}
                  type="button"
                  onClick={() => setUnit(u)}
                  className={`px-2.5 py-1 rounded-lg text-xs transition-colors cursor-pointer ${
                    unit === u
                      ? 'bg-emerald-600 text-white font-medium'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {u}
                </button>
              ))}
            </div>

            {computedUnitPrice !== null && (
              <div className="inline-flex items-center gap-1.5 text-xs bg-emerald-50 text-emerald-800 px-3 py-1.5 rounded-xl border border-emerald-200">
                <span>قیمت محاسبه‌شده هر {unit.trim() || 'واحد'}:</span>
                <span className="font-bold">{formatToman(computedUnitPrice)}</span>
              </div>
            )}
          </div>
        )}

        {/* یادداشت */}
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1.5">
            یادداشت تکمیلی (اختیاری)
          </label>
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="نام فروشگاه، توضیحات اضافه..."
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
        </div>

        {/* دکمه‌های ثبت */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-2">
          <button
            type="submit"
            className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold transition-colors cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{isEditMode ? 'ذخیره تغییرات تراکنش' : 'ثبت نهایی تراکنش'}</span>
          </button>

          {isEditMode ? (
            <button
              type="button"
              onClick={onCancelEdit}
              className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
              <span>انصراف</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => saveTransaction('pending')}
              className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-bold transition-colors cursor-pointer"
            >
              <Clock className="w-4 h-4" />
              <span>بعداً مشخص می‌کنم (معلق)</span>
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
