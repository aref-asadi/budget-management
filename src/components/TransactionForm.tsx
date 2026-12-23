import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, ClipboardPaste, MessageSquareText, Pencil, X } from 'lucide-react';
import {
  createTransaction,
  findDuplicateSmsTransaction,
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
  formatToman,
  getLocalToday,
  numberToPersianWords,
  parseNumericInput,
  rialToToman,
  toDateOnly,
} from '../utils/format';
import { getStoredCalendarMode } from '../utils/jalali';
import { parseBankSms, SAMPLE_BANK_SMS } from '../utils/smsParser';
import DateOnlyPicker from './DateOnlyPicker';

interface TransactionFormProps {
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

export default function TransactionForm({
  categories,
  initialSmsText,
  initialDate,
  editingTransaction,
  onClearInitialSms,
  onClearInitialDate,
  onCancelEdit,
  onSaved,
}: TransactionFormProps) {
  const [type, setType] = useState<TransactionType>('expense');
  const [accountId, setAccountId] = useState<FixedAccountId>('current');
  const [currency, setCurrency] = useState<'toman' | 'rial'>(() =>
    localStorage.getItem(DEFAULT_CURRENCY_KEY) === 'rial' ? 'rial' : 'toman'
  );
  const [amountInput, setAmountInput] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [date, setDate] = useState(getLocalToday());
  const [suggestions, setSuggestions] = useState<ItemHistory[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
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
  const amount = currency === 'rial'
    ? rialToToman(parseNumericInput(amountInput))
    : Math.round(parseNumericInput(amountInput));

  useEffect(() => {
    if (!editingTransaction) return;
    setType(editingTransaction.type);
    setAccountId(editingTransaction.accountId);
    setCurrency('toman');
    setAmountInput(formatAmountInput(String(editingTransaction.amount)));
    setDescription(editingTransaction.description);
    setCategoryId(editingTransaction.categoryId ?? '');
    setDate(toDateOnly(editingTransaction.date));
    setRawSms(editingTransaction.rawSms ?? '');
    setError('');
    setSuccess('');
  }, [editingTransaction]);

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
      setCurrency('toman');
      setAmountInput(formatAmountInput(String(parsed.amountToman)));
    }
    if (parsed.dateIso) setDate(parsed.dateIso);
    if (parsed.bankName) setDescription(`تراکنش ${parsed.bankName}`);
    setRawSms(text);
    setSmsMessage(
      parsed.amountToman
        ? `مبلغ ${formatToman(parsed.amountToman)} و نوع ${parsed.type === 'income' ? 'درآمد' : 'هزینه'} شناسایی شد.`
        : 'مبلغ پیامک شناسایی نشد؛ اطلاعات را دستی بررسی کنید.'
    );
    findDuplicateSmsTransaction({
      rawSms: text,
      amountToman: parsed.amountToman,
      type: parsed.type,
      dateIso: parsed.dateIso,
    }).then((duplicate) => {
      if (duplicate) setSmsMessage(`این پیامک احتمالاً تکراری است: ${duplicate.description}، ${formatToman(duplicate.amount)}.`);
    });
  };

  const selectSuggestion = (item: ItemHistory) => {
    setDescription(item.title);
    if (item.lastCategoryId && filteredCategories.some((category) => category.id === item.lastCategoryId)) {
      setCategoryId(item.lastCategoryId);
    }
    setShowSuggestions(false);
  };

  const save = async (status: TransactionStatus) => {
    setError('');
    setSuccess('');
    if (amount <= 0) {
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
      amount,
      date,
      accountId,
      categoryId: categoryId || undefined,
      description: description.trim(),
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
    setDate(getLocalToday());
    setRawSms('');
    setSmsText('');
    setSmsMessage('');
    setSuccess(status === 'pending' ? 'تراکنش در صندوق معلق‌ها ذخیره شد.' : 'تراکنش با موفقیت ثبت شد.');
    onSaved?.(status);
  };

  return (
    <div className="space-y-4">
      {!editing && (
        <details className="rounded-2xl border border-indigo-200 bg-white p-4">
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-base font-bold text-indigo-900">
            <MessageSquareText className="h-5 w-5" /> خواندن پیامک بانکی
          </summary>
          <div className="space-y-3 pt-3">
            <textarea
              value={smsText}
              onChange={(event) => setSmsText(event.target.value)}
              placeholder="متن پیامک را اینجا وارد کنید"
              rows={3}
              className="w-full rounded-xl border border-slate-300 p-3 text-base"
            />
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => applySms(smsText)} className="min-h-11 rounded-xl bg-indigo-700 px-4 text-sm font-bold text-white cursor-pointer">تحلیل پیامک</button>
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
                className="min-h-11 inline-flex items-center gap-2 rounded-xl border border-slate-300 px-4 text-sm cursor-pointer"
              >
                <ClipboardPaste className="h-4 w-4" /> چسباندن پیامک
              </button>
              <button type="button" onClick={() => { setSmsText(SAMPLE_BANK_SMS); applySms(SAMPLE_BANK_SMS); }} className="min-h-11 rounded-xl border border-slate-300 px-4 text-sm cursor-pointer">پیامک نمونه</button>
            </div>
            {smsMessage && <p className="text-sm text-indigo-900">{smsMessage}</p>}
          </div>
        </details>
      )}

      {editing && (
        <div className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          <span className="inline-flex items-center gap-2"><Pencil className="h-4 w-4" /> در حال ویرایش تراکنش</span>
          <button type="button" onClick={onCancelEdit} className="min-h-11 inline-flex items-center gap-2 rounded-lg bg-white px-3 cursor-pointer"><X className="h-4 w-4" /> انصراف</button>
        </div>
      )}

      <form
        onSubmit={(event) => {
          event.preventDefault();
          save('completed');
        }}
        className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
      >
        <fieldset>
          <legend className="mb-2 text-base font-bold text-slate-900">نوع تراکنش</legend>
          <div className="grid grid-cols-2 gap-3">
            {(['expense', 'income'] as const).map((transactionType) => (
              <button
                key={transactionType}
                type="button"
                onClick={() => {
                  setType(transactionType);
                  setCategoryId('');
                }}
                className={`min-h-12 rounded-xl border-2 text-base font-bold cursor-pointer ${
                  type === transactionType
                    ? transactionType === 'income'
                      ? 'border-emerald-700 bg-emerald-700 text-white'
                      : 'border-rose-700 bg-rose-700 text-white'
                    : 'border-slate-300 bg-white text-slate-800'
                }`}
              >
                {transactionType === 'income' ? 'درآمد' : 'هزینه'}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className="mb-2 text-base font-bold text-slate-900">حساب</legend>
          <div className="grid grid-cols-2 gap-3">
            {(['current', 'savings'] as const).map((fixedAccountId) => (
              <button
                key={fixedAccountId}
                type="button"
                onClick={() => setAccountId(fixedAccountId)}
                className={`min-h-12 rounded-xl border-2 text-base font-bold cursor-pointer ${
                  accountId === fixedAccountId
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-300 bg-white text-slate-800'
                }`}
              >
                {fixedAccountId === 'current' ? 'جاری' : 'پس‌انداز'}
              </button>
            ))}
          </div>
        </fieldset>

        <div>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="transaction-amount" className="text-base font-bold text-slate-900">مبلغ</label>
            <div className="inline-flex min-h-11 rounded-xl bg-slate-100 p-1">
              {(['toman', 'rial'] as const).map((unit) => (
                <button
                  key={unit}
                  type="button"
                  onClick={() => {
                    setCurrency(unit);
                    localStorage.setItem(DEFAULT_CURRENCY_KEY, unit);
                  }}
                  className={`rounded-lg px-4 text-sm font-medium cursor-pointer ${currency === unit ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-700'}`}
                >
                  {unit === 'toman' ? 'تومان' : 'ریال'}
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
            placeholder={currency === 'rial' ? 'مثلاً ۲٬۵۰۰٬۰۰۰' : 'مثلاً ۲۵۰٬۰۰۰'}
            dir="ltr"
            className="min-h-14 w-full rounded-xl border border-slate-300 px-4 text-left text-xl font-bold focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-200"
          />
          {amount > 0 && (
            <p className="mt-1 text-sm font-medium text-emerald-800">{numberToPersianWords(amount)} تومان</p>
          )}
        </div>

        <div className="relative">
          <label htmlFor="transaction-description" className="mb-2 block text-base font-bold text-slate-900">شرح کوتاه</label>
          <input
            id="transaction-description"
            value={description}
            onFocus={() => setShowSuggestions(true)}
            onBlur={() => setTimeout(() => setShowSuggestions(false), 150)}
            onChange={(event) => {
              setDescription(event.target.value);
              setShowSuggestions(true);
            }}
            placeholder="مثلاً نانوایی یا حقوق"
            className="min-h-12 w-full rounded-xl border border-slate-300 px-4 text-base focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-200"
          />
          {showSuggestions && suggestions.length > 0 && (
            <div className="absolute z-20 mt-1 w-full divide-y rounded-xl border border-slate-200 bg-white shadow-lg">
              {suggestions.map((item) => (
                <button key={item.id} type="button" onMouseDown={() => selectSuggestion(item)} className="min-h-11 w-full px-4 text-right text-base hover:bg-emerald-50 cursor-pointer">
                  {item.title}
                </button>
              ))}
            </div>
          )}
        </div>

        <label className="block text-base font-bold text-slate-900">
          دسته‌بندی
          <select
            value={categoryId}
            onChange={(event) => setCategoryId(event.target.value)}
            className="mt-2 min-h-12 w-full rounded-xl border border-slate-300 bg-white px-4 text-base"
          >
            <option value="">انتخاب دسته‌بندی</option>
            {filteredCategories.map((category) => (
              <option key={category.id} value={category.id}>{category.name}</option>
            ))}
          </select>
        </label>

        <DateOnlyPicker
          label="تاریخ"
          value={new Date(`${date}T12:00:00`)}
          onChange={(selectedDate) => setDate(toDateOnly(selectedDate))}
          mode={getStoredCalendarMode()}
        />

        {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-base text-rose-800">{error}</p>}
        {success && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-base text-emerald-800"><CheckCircle2 className="mr-2 inline h-5 w-5" />{success}</p>}
        <div className="flex flex-col gap-3 sm:flex-row">
          <button type="submit" className="min-h-12 flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 text-base font-bold text-white hover:bg-emerald-800 cursor-pointer">
            <CheckCircle2 className="h-5 w-5" /> {editing ? 'ذخیره تغییرات' : 'ثبت تراکنش'}
          </button>
          {!editing && rawSms && (
            <button type="button" onClick={() => save('pending')} className="min-h-12 rounded-xl border border-amber-400 bg-amber-50 px-5 text-base font-bold text-amber-900 cursor-pointer">
              ذخیره در معلق‌ها
            </button>
          )}
          {editing && <button type="button" onClick={onCancelEdit} className="min-h-12 rounded-xl border border-slate-300 px-5 text-base cursor-pointer">انصراف</button>}
        </div>
      </form>
    </div>
  );
}
