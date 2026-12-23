import { useEffect, useMemo, useState } from 'react';
import { Check, Clock, Inbox as InboxIcon, Trash2 } from 'lucide-react';
import { deleteTransaction, searchItemHistory, updateTransaction } from '../db/database';
import type { Category, ItemHistory, Transaction } from '../types/finance';
import { FIXED_ACCOUNTS } from '../types/finance';
import { formatJalaliDate, formatToman, toPersianDigits } from '../utils/format';

interface InboxViewProps {
  transactions: Transaction[];
  categories: Category[];
  privacyMode: boolean;
}

export default function InboxView({ transactions, categories, privacyMode }: InboxViewProps) {
  const pendingTransactions = useMemo(
    () =>
      transactions
        .filter((transaction) => transaction.status === 'pending')
        .sort((a, b) => b.date.localeCompare(a.date)),
    [transactions]
  );
  const [activeId, setActiveId] = useState<string | null>(null);
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [suggestions, setSuggestions] = useState<ItemHistory[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    searchItemHistory(description, 5).then((items) => {
      if (!cancelled) setSuggestions(items);
    });
    return () => {
      cancelled = true;
    };
  }, [description]);

  const openEditor = (transaction: Transaction) => {
    setActiveId(transaction.id);
    setDescription(transaction.description === 'تراکنش بدون شرح' ? '' : transaction.description);
    setCategoryId(transaction.categoryId ?? '');
  };

  const completeTransaction = async (transaction: Transaction) => {
    await updateTransaction(transaction.id, {
      status: 'completed',
      description: description.trim() || transaction.description,
      categoryId: categoryId || undefined,
    });
    setActiveId(null);
  };

  if (!pendingTransactions.length) {
    return (
      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-xs">
        <InboxIcon className="mx-auto h-10 w-10 text-emerald-700" />
        <h3 className="text-lg font-bold text-slate-900">صندوق معلق‌ها خالی است</h3>
        <p className="text-base text-slate-600">تراکنش‌های پیامکیِ نیازمند بررسی در اینجا دیده می‌شوند.</p>
      </section>
    );
  }

  return (
    <section className="space-y-4">
      <h3 className="text-lg font-bold text-slate-900">
        تراکنش‌های در انتظار بررسی ({toPersianDigits(pendingTransactions.length)})
      </h3>
      {pendingTransactions.map((transaction) => {
        const categoriesForType = categories.filter((category) => category.type === transaction.type);
        const editing = activeId === transaction.id;
        return (
          <article key={transaction.id} className="space-y-3 rounded-2xl border border-amber-200 bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className={`text-lg font-bold ${transaction.type === 'income' ? 'text-emerald-700' : 'text-rose-700'} ${privacyMode ? 'blur-md' : ''}`}>
                  {transaction.type === 'income' ? '+' : '−'} {formatToman(transaction.amount)}
                </p>
                <p className="text-sm text-slate-700">
                  {transaction.description} · {FIXED_ACCOUNTS[transaction.accountId].label} ·{' '}
                  {formatJalaliDate(transaction.date)}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => (editing ? setActiveId(null) : openEditor(transaction))}
                  className="min-h-11 rounded-xl bg-emerald-700 px-4 text-sm font-bold text-white cursor-pointer"
                >
                  {editing ? 'بستن' : 'تکمیل'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(confirmDeleteId === transaction.id ? null : transaction.id)}
                  className="min-h-11 inline-flex items-center gap-2 rounded-xl border border-rose-300 px-4 text-sm font-medium text-rose-800 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" /> حذف
                </button>
              </div>
            </div>
            {transaction.rawSms && (
              <p className="whitespace-pre-line rounded-xl bg-slate-50 p-3 text-sm text-slate-700">{transaction.rawSms}</p>
            )}
            {confirmDeleteId === transaction.id && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900">
                <span>این تراکنش حذف شود؟</span>
                <div className="flex gap-2">
                  <button type="button" onClick={() => setConfirmDeleteId(null)} className="min-h-11 rounded-lg border bg-white px-3 cursor-pointer">انصراف</button>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteTransaction(transaction.id);
                      setConfirmDeleteId(null);
                    }}
                    className="min-h-11 rounded-lg bg-rose-700 px-3 font-bold text-white cursor-pointer"
                  >
                    بله، حذف شود
                  </button>
                </div>
              </div>
            )}
            {editing && (
              <div className="grid gap-3 border-t border-slate-100 pt-3 sm:grid-cols-2">
                <div className="relative">
                  <label className="mb-1 block text-sm font-medium text-slate-800">شرح کوتاه</label>
                  <input
                    value={description}
                    onFocus={() => setShowSuggestions(true)}
                    onBlur={() => setTimeout(() => setShowSuggestions(false), 150)}
                    onChange={(event) => {
                      setDescription(event.target.value);
                      setShowSuggestions(true);
                    }}
                    className="min-h-11 w-full rounded-xl border border-slate-300 px-3 text-base"
                    placeholder="شرح تراکنش"
                  />
                  {showSuggestions && suggestions.length > 0 && (
                    <div className="absolute z-10 mt-1 w-full divide-y rounded-xl border bg-white shadow-lg">
                      {suggestions.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onMouseDown={() => {
                            setDescription(item.title);
                            if (item.lastCategoryId) setCategoryId(item.lastCategoryId);
                          }}
                          className="min-h-11 w-full px-3 text-right text-sm hover:bg-emerald-50 cursor-pointer"
                        >
                          {item.title}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <label className="text-sm font-medium text-slate-800">
                  دسته‌بندی
                  <select
                    value={categoryId}
                    onChange={(event) => setCategoryId(event.target.value)}
                    className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-base"
                  >
                    <option value="">انتخاب دسته‌بندی</option>
                    {categoriesForType.map((category) => (
                      <option key={category.id} value={category.id}>{category.name}</option>
                    ))}
                  </select>
                </label>
                <button
                  type="button"
                  onClick={() => completeTransaction(transaction)}
                  className="min-h-11 inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 text-sm font-bold text-white cursor-pointer sm:col-span-2"
                >
                  <Check className="h-5 w-5" /> تأیید و تکمیل تراکنش
                </button>
              </div>
            )}
            {!editing && <span className="inline-flex items-center gap-1 text-sm text-amber-800"><Clock className="h-4 w-4" /> در انتظار بررسی</span>}
          </article>
        );
      })}
    </section>
  );
}
