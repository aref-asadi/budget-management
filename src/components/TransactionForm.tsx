import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, ClipboardPaste, MessageSquareText, Pencil, X } from 'lucide-react';
import {
  createTransaction,
  findDuplicateSmsTransaction,
  getSuggestedUnits,
  searchItemHistory,
  updateTransaction,
} from '../db/database';
import type {
  Category,
  FixedAccountId,
  ItemHistory,
  Transaction,
  TransactionStatus,
  TransactionType,
} from '../types/finance';
import {
  formatAmountInput,
  formatMoney,
  fromInputAmount,
  getCurrencyLabel,
  getLocalToday,
  normalizePersianText,
  numberToPersianWords,
  parseNumericInput,
  toDateOnly,
  toDisplayAmount,
  type CurrencyMode,
} from '../utils/format';
import { getStoredCalendarMode } from '../utils/jalali';
import { parseBankSms, SAMPLE_BANK_SMS } from '../utils/smsParser';
import DateOnlyPicker from './DateOnlyPicker';

interface TransactionFormProps {
  categories: Category[];
  currency: CurrencyMode;
  initialSmsText?: string;
  initialDate?: Date;
  editingTransaction?: Transaction | null;
  onClearInitialSms?: () => void;
  onClearInitialDate?: () => void;
  onCancelEdit?: () => void;
  onSaved?: (status: TransactionStatus) => void;
}

export default function TransactionForm({
  categories,
  currency,
  initialSmsText,
  initialDate,
  editingTransaction,
  onClearInitialSms,
  onClearInitialDate,
  onCancelEdit,
  onSaved,
}: TransactionFormProps) {
  const [date, setDate] = useState(getLocalToday());
  const [type, setType] = useState<TransactionType>('expense');
  const [accountId, setAccountId] = useState<FixedAccountId>('current');
  const [categoryId, setCategoryId] = useState('');
  const [description, setDescription] = useState('');
  const [formCurrency, setFormCurrency] = useState<CurrencyMode>(currency);
  const [amountInput, setAmountInput] = useState('');
  const [quantityInput, setQuantityInput] = useState('');
  const [unit, setUnit] = useState('');

  const [suggestions, setSuggestions] = useState<ItemHistory[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [unitSuggestions, setUnitSuggestions] = useState<string[]>([]);
  const [showUnitSuggestions, setShowUnitSuggestions] = useState(false);

  const [smsText, setSmsText] = useState('');
  const [smsMessage, setSmsMessage] = useState('');
  const [rawSms, setRawSms] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const editing = Boolean(editingTransaction);

  const filteredCategories = useMemo(
    () => categories.filter((category) => category.type === type),
    [categories, type]
  );

  const filteredUnits = useMemo(() => {
    const q = normalizePersianText(unit);
    if (!q) return unitSuggestions.slice(0, 8);
    return unitSuggestions
      .filter((u) => normalizePersianText(u).includes(q))
      .slice(0, 8);
  }, [unit, unitSuggestions]);

  const rawNumericAmount = parseNumericInput(amountInput);
  const amountToman = fromInputAmount(rawNumericAmount, formCurrency);
  const parsedQuantity = parseNumericInput(quantityInput);
  const computedUnitPriceToman =
    amountToman > 0 && parsedQuantity > 0 ? Math.round(amountToman / parsedQuantity) : null;

  useEffect(() => {
    setFormCurrency(currency);
  }, [currency]);

  useEffect(() => {
    getSuggestedUnits().then(setUnitSuggestions);
  }, []);

  useEffect(() => {
    if (!editingTransaction) return;
    setDate(toDateOnly(editingTransaction.date));
    setType(editingTransaction.type);
    setAccountId(editingTransaction.accountId);
    setCategoryId(editingTransaction.categoryId ?? '');
    setDescription(editingTransaction.description);
    setFormCurrency(currency);
    setAmountInput(
      formatAmountInput(String(toDisplayAmount(editingTransaction.amount, currency)))
    );
    setQuantityInput(editingTransaction.quantity ? String(editingTransaction.quantity) : '');
    setUnit(editingTransaction.unit ?? '');
    setRawSms(editingTransaction.rawSms ?? '');
    setError('');
    setSuccess('');
  }, [editingTransaction, currency]);

  useEffect(() => {
    if (!initialDate || editingTransaction) return;
    setDate(toDateOnly(initialDate));
    onClearInitialDate?.();
  }, [initialDate, editingTransaction, onClearInitialDate]);

  useEffect(() => {
    if (!initialSmsText?.trim()) return;
    setSmsText(initialSmsText);
    applySms(initialSmsText);
    onClearInitialSms?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialSmsText, onClearInitialSms]);

  useEffect(() => {
    let cancelled = false;
    searchItemHistory(description, 6).then((items) => {
      if (!cancelled) setSuggestions(items);
    });
    return () => {
      cancelled = true;
    };
  }, [description]);

  const applySms = (text: string) => {
    if (!text.trim()) return;
    const parsed = parseBankSms(text);
    setType(parsed.type);
    setAccountId(parsed.matchedAccountId ?? 'current');
    if (parsed.amountToman) {
      setFormCurrency(currency);
      setAmountInput(formatAmountInput(String(toDisplayAmount(parsed.amountToman, currency))));
    }
    if (parsed.dateIso) setDate(parsed.dateIso);
    if (parsed.bankName) setDescription(`تراکنش ${parsed.bankName}`);
    setRawSms(text);
    setSmsMessage(
      parsed.amountToman
        ? `مبلغ ${formatMoney(parsed.amountToman, currency)} و نوع ${parsed.type === 'income' ? 'درآمد' : 'هزینه'} شناسایی شد.`
        : 'مبلغ پیامک شناسایی نشد؛ اطلاعات را دستی بررسی کنید.'
    );
    findDuplicateSmsTransaction({
      rawSms: text,
      amountToman: parsed.amountToman,
      type: parsed.type,
      dateIso: parsed.dateIso,
    }).then((duplicate) => {
      if (duplicate) {
        setSmsMessage(
          `این پیامک احتمالاً تکراری است: ${duplicate.description}، ${formatMoney(duplicate.amount, currency)}.`
        );
      }
    });
  };

  const selectSuggestion = (item: ItemHistory) => {
    setDescription(item.title);
    if (
      item.lastCategoryId &&
      filteredCategories.some((category) => category.id === item.lastCategoryId)
    ) {
      setCategoryId(item.lastCategoryId);
    }
    if (item.lastUnit && !unit) setUnit(item.lastUnit);
    if (item.lastQuantity && !quantityInput) setQuantityInput(String(item.lastQuantity));
    setShowSuggestions(false);
  };

  const save = async (status: TransactionStatus) => {
    setError('');
    setSuccess('');
    if (amountToman <= 0) {
      setError('لطفاً مبلغ معتبر وارد کنید.');
      return;
    }
    if (!description.trim()) {
      setError('لطفاً شرح کوتاه تراکنش را وارد کنید.');
      return;
    }

    const input = {
      type,
      status,
      amount: amountToman,
      date,
      accountId,
      categoryId: categoryId || undefined,
      description: description.trim(),
      quantity: parsedQuantity > 0 ? parsedQuantity : undefined,
      unit: unit.trim() || undefined,
    };

    if (editingTransaction) {
      await updateTransaction(editingTransaction.id, input);
      onSaved?.('completed');
      return;
    }

    await createTransaction({ ...input, rawSms: rawSms || undefined });
    setAmountInput('');
    setDescription('');
    setCategoryId('');
    setQuantityInput('');
    setUnit('');
    setDate(getLocalToday());
    setRawSms('');
    setSmsText('');
    setSmsMessage('');
    getSuggestedUnits().then(setUnitSuggestions);
    setSuccess(
      status === 'pending' ? 'تراکنش در صندوق معلق‌ها ذخیره شد.' : 'تراکنش با موفقیت ثبت شد.'
    );
    onSaved?.(status);
  };

  return (
    <div className="space-y-3.5 max-w-2xl mx-auto">
      {!editing && (
        <details className="rounded-2xl border border-indigo-200 bg-white px-4 py-3">
          <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-bold text-indigo-900">
            <MessageSquareText className="h-4 w-4" /> خواندن از پیامک بانکی
          </summary>
          <div className="space-y-2.5 pt-3">
            <textarea
              value={smsText}
              onChange={(event) => setSmsText(event.target.value)}
              placeholder="متن پیامک را اینجا وارد کنید"
              rows={3}
              className="w-full rounded-xl border border-slate-300 p-2.5 text-sm"
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => applySms(smsText)}
                className="rounded-xl bg-indigo-700 px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
              >
                تحلیل پیامک
              </button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    const text = await navigator.clipboard.readText();
                    setSmsText(text);
                    applySms(text);
                  } catch {
                    setSmsMessage('دسترسی به کلیپ‌بورد ممکن نیست؛ متن را دستی وارد کنید.');
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3 py-2 text-xs cursor-pointer"
              >
                <ClipboardPaste className="h-3.5 w-3.5" /> چسباندن پیامک
              </button>
              <button
                type="button"
                onClick={() => {
                  setSmsText(SAMPLE_BANK_SMS);
                  applySms(SAMPLE_BANK_SMS);
                }}
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs cursor-pointer"
              >
                پیامک نمونه
              </button>
            </div>
            {smsMessage && <p className="text-xs text-indigo-900">{smsMessage}</p>}
          </div>
        </details>
      )}

      {editing && (
        <div className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-bold text-amber-900">
          <span className="inline-flex items-center gap-1.5">
            <Pencil className="h-4 w-4" /> در حال ویرایش تراکنش
          </span>
          <button
            type="button"
            onClick={onCancelEdit}
            className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-slate-700 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" /> انصراف
          </button>
        </div>
      )}

      <form
        onSubmit={(event) => {
          event.preventDefault();
          save('completed');
        }}
        className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
      >
        {/* ۱: تاریخ در ابتدای فرم */}
        <DateOnlyPicker
          label="تاریخ"
          value={new Date(`${date}T12:00:00`)}
          onChange={(selectedDate) => setDate(toDateOnly(selectedDate))}
          mode={getStoredCalendarMode()}
        />

        {/* ۲ و ۳: نوع تراکنش و حساب */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <span className="mb-1.5 block text-xs font-bold text-slate-700">نوع تراکنش</span>
            <div className="grid grid-cols-2 gap-2">
              {(['expense', 'income'] as const).map((transactionType) => (
                <button
                  key={transactionType}
                  type="button"
                  onClick={() => {
                    setType(transactionType);
                    setCategoryId('');
                  }}
                  className={`h-10 rounded-xl border text-sm font-bold cursor-pointer transition-colors ${
                    type === transactionType
                      ? transactionType === 'income'
                        ? 'border-emerald-700 bg-emerald-700 text-white'
                        : 'border-rose-700 bg-rose-700 text-white'
                      : 'border-slate-300 bg-white text-slate-700'
                  }`}
                >
                  {transactionType === 'income' ? 'درآمد' : 'هزینه'}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="mb-1.5 block text-xs font-bold text-slate-700">حساب</span>
            <div className="grid grid-cols-2 gap-2">
              {(['current', 'savings'] as const).map((fixedAccountId) => (
                <button
                  key={fixedAccountId}
                  type="button"
                  onClick={() => setAccountId(fixedAccountId)}
                  className={`h-10 rounded-xl border text-sm font-bold cursor-pointer transition-colors ${
                    accountId === fixedAccountId
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-300 bg-white text-slate-700'
                  }`}
                >
                  {fixedAccountId === 'current' ? 'جاری' : 'پس‌انداز'}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* ۴ و ۵: دسته‌بندی و شرح کوتاه */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="block text-xs font-bold text-slate-700">
            دسته‌بندی
            <select
              value={categoryId}
              onChange={(event) => setCategoryId(event.target.value)}
              className="mt-1.5 h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-normal"
            >
              <option value="">انتخاب دسته‌بندی...</option>
              {filteredCategories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </label>

          <div className="relative">
            <label
              htmlFor="transaction-description"
              className="mb-1.5 block text-xs font-bold text-slate-700"
            >
              شرح کوتاه
            </label>
            <input
              id="transaction-description"
              value={description}
              onFocus={() => setShowSuggestions(true)}
              onBlur={() => setTimeout(() => setShowSuggestions(false), 150)}
              onChange={(event) => {
                setDescription(event.target.value);
                setShowSuggestions(true);
              }}
              placeholder="مثلاً نانوایی، میوه یا حقوق"
              className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-100"
            />
            {showSuggestions && suggestions.length > 0 && (
              <div className="absolute z-20 mt-1 w-full divide-y rounded-xl border border-slate-200 bg-white shadow-lg">
                {suggestions.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onMouseDown={() => selectSuggestion(item)}
                    className="flex w-full items-center justify-between px-3 py-2 text-right text-xs hover:bg-emerald-50 cursor-pointer"
                  >
                    <span className="font-medium text-slate-800">{item.title}</span>
                    {item.lastUnit && (
                      <span className="text-[11px] text-slate-400">{item.lastUnit}</span>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* ۶: مبلغ */}
        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <label htmlFor="transaction-amount" className="text-xs font-bold text-slate-700">
              مبلغ ({getCurrencyLabel(formCurrency)})
            </label>
            <div className="inline-flex rounded-lg bg-slate-100 p-0.5">
              {(['toman', 'rial'] as const).map((unitMode) => (
                <button
                  key={unitMode}
                  type="button"
                  onClick={() => setFormCurrency(unitMode)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
                    formCurrency === unitMode
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  {unitMode === 'toman' ? 'تومان' : 'ریال'}
                </button>
              ))}
            </div>
          </div>
          <input
            id="transaction-amount"
            type="text"
            inputMode="numeric"
            value={amountInput}
            onChange={(event) => setAmountInput(formatAmountInput(event.target.value))}
            placeholder={formCurrency === 'rial' ? 'مثلاً ۲٬۵۰۰٬۰۰۰' : 'مثلاً ۲۵۰٬۰۰۰'}
            dir="ltr"
            className="h-11 w-full rounded-xl border border-slate-300 px-3 text-left text-base font-bold focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-100"
          />
          {rawNumericAmount > 0 && (
            <p className="mt-1 text-xs font-medium text-emerald-800">
              {numberToPersianWords(rawNumericAmount)} {getCurrencyLabel(formCurrency)}
            </p>
          )}
        </div>

        {/* ۷: مقدار و واحد (اختیاری) با لیست پیشنهادی بازشونده */}
        <div className="space-y-1.5">
          <div className="grid grid-cols-2 gap-3">
            <label className="text-xs font-bold text-slate-700">
              مقدار (اختیاری)
              <input
                type="text"
                inputMode="decimal"
                value={quantityInput}
                onChange={(event) => setQuantityInput(event.target.value)}
                placeholder="مثلاً 2 یا 1.5"
                dir="ltr"
                className="mt-1.5 h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-left text-sm font-normal focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-100"
              />
            </label>

            <div className="relative">
              <label
                htmlFor="transaction-unit"
                className="mb-1.5 block text-xs font-bold text-slate-700"
              >
                واحد (اختیاری)
              </label>
              <input
                id="transaction-unit"
                type="text"
                value={unit}
                onFocus={() => setShowUnitSuggestions(true)}
                onBlur={() => setTimeout(() => setShowUnitSuggestions(false), 150)}
                onChange={(event) => {
                  setUnit(event.target.value);
                  setShowUnitSuggestions(true);
                }}
                placeholder="کیلوگرم، عدد، بسته..."
                className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-normal focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-100"
              />
              {showUnitSuggestions && filteredUnits.length > 0 && (
                <div className="absolute z-20 mt-1 max-h-44 w-full overflow-y-auto divide-y rounded-xl border border-slate-200 bg-white shadow-lg">
                  {filteredUnits.map((suggestedUnit) => (
                    <button
                      key={suggestedUnit}
                      type="button"
                      onMouseDown={() => {
                        setUnit(suggestedUnit);
                        setShowUnitSuggestions(false);
                      }}
                      className={`w-full px-3 py-2 text-right text-xs hover:bg-emerald-50 cursor-pointer ${
                        unit === suggestedUnit ? 'bg-emerald-50 font-bold text-emerald-800' : 'text-slate-800'
                      }`}
                    >
                      {suggestedUnit}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {computedUnitPriceToman !== null && (
            <p className="text-xs font-medium text-emerald-800">
              قیمت هر {unit.trim() || 'واحد'}: {formatMoney(computedUnitPriceToman, formCurrency)}
            </p>
          )}
        </div>

        {error && (
          <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
            {error}
          </p>
        )}
        {success && (
          <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
            <CheckCircle2 className="ml-1.5 inline h-4 w-4" />
            {success}
          </p>
        )}

        <div className="flex flex-col gap-2 pt-1 sm:flex-row">
          <button
            type="submit"
            className="w-full sm:flex-1 min-h-11 py-2.5 inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 text-sm font-bold text-white hover:bg-emerald-800 cursor-pointer"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{editing ? 'ذخیره تغییرات' : 'ثبت تراکنش'}</span>
          </button>
          {!editing && rawSms && (
            <button
              type="button"
              onClick={() => save('pending')}
              className="w-full sm:w-auto min-h-11 py-2.5 rounded-xl border border-amber-400 bg-amber-50 px-4 text-xs font-bold text-amber-900 cursor-pointer"
            >
              ذخیره در معلق‌ها
            </button>
          )}
          {editing && (
            <button
              type="button"
              onClick={onCancelEdit}
              className="w-full sm:w-auto min-h-11 py-2.5 rounded-xl border border-slate-300 px-4 text-sm cursor-pointer"
            >
              انصراف
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
