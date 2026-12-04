import { useState } from 'react';
import {
  Archive,
  ChevronDown,
  ChevronUp,
  CreditCard,
  Wallet,
  PiggyBank,
  Landmark,
  Plus,
  RotateCcw,
  Trash2,
  Pencil,
  Check,
  X,
} from 'lucide-react';
import type { Account, AccountType } from '../types/finance';
import { createAccount, deleteOrArchiveAccount, updateAccount } from '../db/database';
import {
  formatAmountInput,
  formatToman,
  parseNumericInput,
  toEnglishDigits,
  toPersianDigits,
} from '../utils/format';

interface AccountsViewProps {
  accounts: Account[];
  balances: Record<string, number>;
  privacyMode: boolean;
}

const ACCOUNT_TYPE_OPTIONS: { value: AccountType; label: string; icon: typeof CreditCard }[] = [
  { value: 'bank', label: 'کارت بانکی', icon: CreditCard },
  { value: 'cash', label: 'پول نقد', icon: Wallet },
  { value: 'savings', label: 'پس‌انداز', icon: PiggyBank },
  { value: 'other', label: 'سایر', icon: Landmark },
];

const COLOR_SWATCHES = [
  '#10b981',
  '#0ea5e9',
  '#6366f1',
  '#8b5cf6',
  '#f59e0b',
  '#ef4444',
  '#ec4899',
  '#334155',
];

export default function AccountsView({ accounts, balances, privacyMode }: AccountsViewProps) {
  const [showForm, setShowForm] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [bankName, setBankName] = useState('');
  const [cardLast4, setCardLast4] = useState('');
  const [type, setType] = useState<AccountType>('bank');
  const [initialBalance, setInitialBalance] = useState('');
  const [color, setColor] = useState(COLOR_SWATCHES[0]);
  const [feedback, setFeedback] = useState<string | null>(null);

  const activeAccounts = accounts.filter((a) => !a.isArchived);
  const archivedAccounts = accounts.filter((a) => a.isArchived);

  const resetForm = () => {
    setName('');
    setBankName('');
    setCardLast4('');
    setType('bank');
    setInitialBalance('');
    setColor(COLOR_SWATCHES[0]);
    setEditingId(null);
    setShowForm(false);
  };

  const startEdit = (acc: Account) => {
    setConfirmDeleteId(null);
    setEditingId(acc.id);
    setName(acc.name);
    setBankName(acc.bankName ?? '');
    setCardLast4(acc.cardLast4 ?? '');
    setType(acc.type);
    setInitialBalance(
      acc.initialBalance ? formatAmountInput(String(acc.initialBalance)) : ''
    );
    setColor(acc.color);
    setShowForm(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const cleanLast4 = toEnglishDigits(cardLast4).replace(/\D/g, '').slice(0, 4);
    const parsedBalance = parseNumericInput(initialBalance);

    if (editingId) {
      await updateAccount(editingId, {
        name: name.trim(),
        bankName: bankName.trim() || undefined,
        cardLast4: cleanLast4 || undefined,
        type,
        initialBalance: parsedBalance,
        color,
      });
      setFeedback('تغییرات حساب ذخیره شد.');
    } else {
      await createAccount({
        name: name.trim(),
        bankName: bankName.trim() || undefined,
        cardLast4: cleanLast4 || undefined,
        type,
        initialBalance: parsedBalance,
        color,
      });
      setFeedback('حساب جدید با موفقیت اضافه شد.');
    }

    resetForm();
    setTimeout(() => setFeedback(null), 3000);
  };

  const handleDelete = async (acc: Account) => {
    const result = await deleteOrArchiveAccount(acc.id);
    setConfirmDeleteId(null);
    setFeedback(
      result === 'archived'
        ? `حساب «${acc.name}» به دلیل داشتن تراکنش بایگانی شد (از بخش حساب‌های بایگانی‌شده قابل بازگردانی است).`
        : `حساب «${acc.name}» حذف شد.`
    );
    setTimeout(() => setFeedback(null), 4000);
  };

  const handleRestore = async (acc: Account) => {
    await updateAccount(acc.id, { isArchived: false });
    setFeedback(`حساب «${acc.name}» با موفقیت بازگردانی شد.`);
    setTimeout(() => setFeedback(null), 3000);
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="font-bold text-base text-slate-800">حساب‌ها و کارت‌های بانکی</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            ثبت ۴ رقم آخر کارت باعث می‌شود پیامک‌های بانکی به‌صورت خودکار به حساب درست وصل شوند.
          </p>
        </div>

        <button
          onClick={() => {
            if (showForm) resetForm();
            else setShowForm(true);
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium transition-colors cursor-pointer shrink-0"
        >
          {showForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          <span>{showForm ? 'بستن فرم' : 'افزودن حساب'}</span>
        </button>
      </div>

      {feedback && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs px-4 py-2.5 rounded-xl">
          {feedback}
        </div>
      )}

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4"
        >
          <h4 className="font-bold text-sm text-slate-800">
            {editingId ? 'ویرایش حساب' : 'تعریف حساب جدید'}
          </h4>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                عنوان حساب *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="مثلاً کارت حقوق ملت"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">نوع حساب</label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as AccountType)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                {ACCOUNT_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                نام بانک (اختیاری)
              </label>
              <input
                type="text"
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                placeholder="مثلاً ملت، سامان، بلوبانک"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                ۴ رقم آخر کارت (برای تشخیص پیامک)
              </label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={4}
                value={cardLast4}
                onChange={(e) => setCardLast4(e.target.value)}
                placeholder="مثلاً 4821"
                dir="ltr"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-left focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                موجودی اولیه (تومان)
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={initialBalance}
                onChange={(e) => setInitialBalance(formatAmountInput(e.target.value))}
                placeholder="۰"
                dir="ltr"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-left focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">رنگ کارت</label>
              <div className="flex items-center gap-2 pt-1">
                {COLOR_SWATCHES.map((swatch) => (
                  <button
                    key={swatch}
                    type="button"
                    onClick={() => setColor(swatch)}
                    style={{ backgroundColor: swatch }}
                    className={`w-7 h-7 rounded-full flex items-center justify-center transition-transform cursor-pointer ${
                      color === swatch ? 'ring-2 ring-offset-2 ring-slate-900 scale-110' : ''
                    }`}
                  >
                    {color === swatch && <Check className="w-3.5 h-3.5 text-white" />}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={resetForm}
              className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              انصراف
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium cursor-pointer"
            >
              {editingId ? 'ذخیره تغییرات' : 'ثبت حساب'}
            </button>
          </div>
        </form>
      )}

      {/* Active Accounts Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {activeAccounts.map((acc) => {
          const TypeMeta =
            ACCOUNT_TYPE_OPTIONS.find((opt) => opt.value === acc.type) ?? ACCOUNT_TYPE_OPTIONS[0];
          const Icon = TypeMeta.icon;
          const balance = balances[acc.id] ?? acc.initialBalance;
          const isConfirming = confirmDeleteId === acc.id;

          return (
            <div
              key={acc.id}
              className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-col justify-between gap-4 relative overflow-hidden"
            >
              <div
                className="absolute top-0 inset-x-0 h-1.5"
                style={{ backgroundColor: acc.color }}
              />

              <div className="flex items-start justify-between gap-2 pt-1">
                <div className="flex items-center gap-3">
                  <div
                    className="w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0"
                    style={{ backgroundColor: acc.color }}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="font-bold text-sm text-slate-800">{acc.name}</h4>
                    <p className="text-xs text-slate-500">
                      {acc.bankName ? `${acc.bankName} • ` : ''}
                      {TypeMeta.label}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => startEdit(acc)}
                    title="ویرایش"
                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(isConfirming ? null : acc.id)}
                    title="حذف یا بایگانی"
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {isConfirming && (
                <div className="bg-rose-50 border border-rose-200 rounded-xl p-2.5 text-xs text-rose-900 space-y-2">
                  <p>حساب «{acc.name}» حذف یا بایگانی شود؟</p>
                  <div className="flex items-center justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="px-2.5 py-1 rounded-lg bg-white border border-rose-200 text-slate-700 cursor-pointer"
                    >
                      انصراف
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(acc)}
                      className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-medium cursor-pointer"
                    >
                      تایید
                    </button>
                  </div>
                </div>
              )}

              <div className="flex items-end justify-between pt-2 border-t border-slate-100">
                <div>
                  <p className="text-[11px] text-slate-400">موجودی فعلی</p>
                  <p
                    className={`text-lg font-bold text-slate-900 transition-all ${
                      privacyMode ? 'blur-md select-none' : ''
                    }`}
                  >
                    {formatToman(balance)}
                  </p>
                </div>

                {acc.cardLast4 && (
                  <span
                    dir="ltr"
                    className="text-xs font-mono bg-slate-100 text-slate-600 px-2 py-0.5 rounded-md"
                  >
                    •••• {toPersianDigits(acc.cardLast4)}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* بخش مدیریت و بازگردانی حساب‌های بایگانی‌شده */}
      {archivedAccounts.length > 0 && (
        <section className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <button
            type="button"
            onClick={() => setShowArchived((prev) => !prev)}
            className="w-full px-4 py-3.5 flex items-center justify-between text-right hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center">
                <Archive className="w-4 h-4" />
              </span>
              <div>
                <h4 className="font-bold text-sm text-slate-800">
                  حساب‌های بایگانی‌شده ({toPersianDigits(archivedAccounts.length)})
                </h4>
                <p className="text-[11px] text-slate-500">
                  حساب‌هایی که تراکنش داشته‌اند برای حفظ سوابق مالی بایگانی شده‌اند و قابل بازگردانی
                  هستند.
                </p>
              </div>
            </div>
            {showArchived ? (
              <ChevronUp className="w-4 h-4 text-slate-400" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-400" />
            )}
          </button>

          {showArchived && (
            <div className="border-t border-slate-100 divide-y divide-slate-100">
              {archivedAccounts.map((acc) => {
                const balance = balances[acc.id] ?? acc.initialBalance;
                return (
                  <div
                    key={acc.id}
                    className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 bg-slate-50/50"
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className="w-3 h-3 rounded-full shrink-0 opacity-70"
                        style={{ backgroundColor: acc.color }}
                      />
                      <div>
                        <p className="text-sm font-medium text-slate-700">{acc.name}</p>
                        <p className="text-[11px] text-slate-500">
                          {acc.bankName ? `${acc.bankName} • ` : ''}
                          موجودی:{' '}
                          <span className={privacyMode ? 'blur-xs select-none' : ''}>
                            {formatToman(balance)}
                          </span>
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleRestore(acc)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-300 hover:border-emerald-500 hover:text-emerald-700 text-xs font-medium text-slate-700 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>بازگردانی حساب</span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
