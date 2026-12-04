import { useEffect, useMemo, useState } from 'react';
import { Check, Clock, Inbox as InboxIcon, Trash2 } from 'lucide-react';
import type { Account, Category, ItemHistory, Transaction } from '../types/finance';
import {
  deleteTransaction,
  getSuggestedUnits,
  searchItemHistory,
  updateTransaction,
} from '../db/database';
import {
  formatJalaliDateTime,
  formatToman,
  parseNumericInput,
  toPersianDigits,
} from '../utils/format';

interface InboxViewProps {
  transactions: Transaction[];
  accounts: Account[];
  categories: Category[];
  privacyMode: boolean;
}

export default function InboxView({
  transactions,
  accounts,
  categories,
  privacyMode,
}: InboxViewProps) {
  const pendingTransactions = useMemo(
    () =>
      transactions
        .filter((tx) => tx.status === 'pending' && tx.syncStatus !== 'pending_delete')
        .sort((a, b) => b.date.localeCompare(a.date)),
    [transactions]
  );

  const accountMap = useMemo(
    () => Object.fromEntries(accounts.map((a) => [a.id, a])),
    [accounts]
  );

  const [activeId, setActiveId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [quantityInput, setQuantityInput] = useState('');
  const [unit, setUnit] = useState('');
  const [suggestions, setSuggestions] = useState<ItemHistory[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [unitSuggestions, setUnitSuggestions] = useState<string[]>([]);

  useEffect(() => {
    getSuggestedUnits().then(setUnitSuggestions);
  }, []);

  useEffect(() => {
    if (!activeId) return;
    let cancelled = false;
    searchItemHistory(description, 5).then((items) => {
      if (!cancelled) setSuggestions(items);
    });
    return () => {
      cancelled = true;
    };
  }, [description, activeId]);

  const openEditor = (tx: Transaction) => {
    setConfirmDeleteId(null);
    setActiveId(tx.id);
    setDescription(tx.description === 'تراکنش بدون شرح' ? '' : tx.description);
    setCategoryId(tx.categoryId ?? '');
    setQuantityInput(tx.quantity ? String(tx.quantity) : '');
    setUnit(tx.unit ?? '');
  };

  const handleComplete = async (tx: Transaction) => {
    const qty = parseNumericInput(quantityInput);
    await updateTransaction(tx.id, {
      status: 'completed',
      description: description.trim() || tx.description,
      categoryId: categoryId || undefined,
      quantity: qty > 0 ? qty : undefined,
      unit: unit.trim() || undefined,
    });
    setActiveId(null);
    getSuggestedUnits().then(setUnitSuggestions);
  };

  if (pendingTransactions.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-3 shadow-xs">
        <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
          <InboxIcon className="w-6 h-6" />
        </div>
        <h3 className="font-bold text-base text-slate-800">صندوق معلق‌ها خالی است</h3>
        <p className="text-xs text-slate-500 max-w-sm mx-auto leading-relaxed">
          هر زمان تراکنشی را با گزینه «بعداً مشخص می‌کنم» یا از طریق پیامک بانکی ذخیره کنید، اینجا
          منتظر دسته‌بندی سریع شما می‌ماند.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-bold text-base text-slate-800">
            تراکنش‌های در انتظار تعیین تکلیف ({toPersianDigits(pendingTransactions.length)})
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            روی هر مورد بزنید تا سریع شرح و دسته‌بندی آن را مشخص کنید.
          </p>
        </div>
      </div>

      <div className="space-y-3">
        {pendingTransactions.map((tx) => {
          const isEditing = activeId === tx.id;
          const isConfirmingDelete = confirmDeleteId === tx.id;
          const acc = accountMap[tx.accountId];
          const availableCategories = categories.filter(
            (c) => c.type === (tx.type === 'income' ? 'income' : 'expense')
          );

          return (
            <div
              key={tx.id}
              className="bg-white rounded-2xl border border-amber-200/80 shadow-xs overflow-hidden"
            >
              <div className="p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0 mt-0.5">
                    <Clock className="w-5 h-5" />
                  </span>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`text-base font-bold ${
                          tx.type === 'income' ? 'text-emerald-600' : 'text-rose-600'
                        } ${privacyMode ? 'blur-md select-none' : ''}`}
                      >
                        {tx.type === 'income' ? '+' : '−'} {formatToman(tx.amount)}
                      </span>
                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                        {acc?.name ?? 'حساب نامشخص'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      {tx.description} • {formatJalaliDateTime(tx.date)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => (isEditing ? setActiveId(null) : openEditor(tx))}
                    className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium cursor-pointer"
                  >
                    {isEditing ? 'بستن' : 'تکمیل سریع'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(isConfirmingDelete ? null : tx.id)}
                    title="حذف"
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {isConfirmingDelete && (
                <div className="mx-4 mb-3 px-3 py-2 rounded-xl bg-rose-50 border border-rose-200 flex flex-wrap items-center justify-between gap-2 text-xs text-rose-900">
                  <span>این تراکنش معلق حذف شود؟</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="px-2.5 py-1 rounded-lg bg-white border border-rose-200 text-slate-700 cursor-pointer"
                    >
                      انصراف
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteTransaction(tx.id);
                        setConfirmDeleteId(null);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-medium cursor-pointer"
                    >
                      بله، حذف شود
                    </button>
                  </div>
                </div>
              )}

              {tx.rawSms && (
                <div className="mx-4 mb-3 p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-[11px] text-slate-600 whitespace-pre-line">
                  {tx.rawSms}
                </div>
              )}

              {isEditing && (
                <div className="px-4 pb-4 pt-3 border-t border-slate-100 bg-slate-50/60 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="relative">
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        شرح تراکنش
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
                        placeholder="این تراکنش برای چه بود؟"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                      {showSuggestions && suggestions.length > 0 && (
                        <div className="absolute z-20 mt-1 inset-x-0 bg-white rounded-xl border border-slate-200 shadow-lg divide-y divide-slate-100">
                          {suggestions.map((item) => (
                            <button
                              key={item.id}
                              type="button"
                              onMouseDown={() => {
                                setDescription(item.title);
                                if (item.lastCategoryId) setCategoryId(item.lastCategoryId);
                                if (item.lastUnit) setUnit(item.lastUnit);
                                if (item.lastQuantity && !quantityInput) {
                                  setQuantityInput(String(item.lastQuantity));
                                }
                                setShowSuggestions(false);
                              }}
                              className="w-full px-3 py-2 text-right text-xs hover:bg-emerald-50 flex items-center justify-between cursor-pointer"
                            >
                              <span className="font-medium text-slate-800">{item.title}</span>
                              {item.lastUnit && (
                                <span className="text-slate-400">واحد: {item.lastUnit}</span>
                              )}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    {tx.type !== 'transfer' && (
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          دسته‌بندی
                        </label>
                        <select
                          value={categoryId}
                          onChange={(e) => setCategoryId(e.target.value)}
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        >
                          <option value="">انتخاب دسته‌بندی...</option>
                          {availableCategories.map((cat) => (
                            <option key={cat.id} value={cat.id}>
                              {cat.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>

                  {tx.type !== 'transfer' && (
                    <div className="space-y-2">
                      <div className="grid grid-cols-2 gap-3">
                        <input
                          type="text"
                          inputMode="decimal"
                          value={quantityInput}
                          onChange={(e) => setQuantityInput(e.target.value)}
                          placeholder="مقدار (اختیاری)"
                          dir="ltr"
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs text-left"
                        />
                        <input
                          type="text"
                          value={unit}
                          onChange={(e) => setUnit(e.target.value)}
                          placeholder="واحد (مثلاً کیلوگرم، عدد)"
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs"
                        />
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {unitSuggestions.slice(0, 6).map((u) => (
                          <button
                            key={u}
                            type="button"
                            onClick={() => setUnit(u)}
                            className={`px-2 py-0.5 rounded-md text-[11px] cursor-pointer ${
                              unit === u
                                ? 'bg-emerald-600 text-white'
                                : 'bg-white border border-slate-200 text-slate-600'
                            }`}
                          >
                            {u}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => handleComplete(tx)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                    >
                      <Check className="w-4 h-4" />
                      <span>تایید و تکمیل تراکنش</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
