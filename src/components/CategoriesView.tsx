import { useState } from 'react';
import { Check, Pencil, Plus, Tag, Trash2, X } from 'lucide-react';
import type { Category, CategoryType } from '../types/finance';
import { createCategory, deleteCategory, updateCategory } from '../db/database';
import {
  formatAmountInput,
  formatMoney,
  fromInputAmount,
  getCurrencyLabel,
  parseNumericInput,
  toDisplayAmount,
  type CurrencyMode,
} from '../utils/format';

interface CategoriesViewProps {
  categories: Category[];
  privacyMode: boolean;
  currency: CurrencyMode;
}

const CATEGORY_COLORS = [
  '#10b981',
  '#3b82f6',
  '#f97316',
  '#8b5cf6',
  '#ef4444',
  '#ec4899',
  '#f59e0b',
  '#14b8a6',
  '#64748b',
];

export default function CategoriesView({ categories, privacyMode, currency }: CategoriesViewProps) {
  const [filterType, setFilterType] = useState<CategoryType>('expense');
  const [name, setName] = useState('');
  const [budget, setBudget] = useState('');
  const [color, setColor] = useState(CATEGORY_COLORS[0]);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editColor, setEditColor] = useState(CATEGORY_COLORS[0]);
  const [editBudget, setEditBudget] = useState('');

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const filtered = categories.filter((c) => c.type === filterType);
  const currencyLabel = getCurrencyLabel(currency);

  const showFeedback = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 3000);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const parsedBudget = fromInputAmount(parseNumericInput(budget), currency);
    await createCategory({
      name: name.trim(),
      type: filterType,
      color,
      monthlyBudget: filterType === 'expense' && parsedBudget > 0 ? parsedBudget : undefined,
    });
    setName('');
    setBudget('');
    showFeedback('دسته‌بندی جدید اضافه شد.');
  };

  const startEdit = (cat: Category) => {
    setConfirmDeleteId(null);
    setEditingId(cat.id);
    setEditName(cat.name);
    setEditColor(cat.color);
    setEditBudget(
      cat.monthlyBudget ? formatAmountInput(String(toDisplayAmount(cat.monthlyBudget, currency))) : ''
    );
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditName('');
    setEditBudget('');
  };

  const handleSaveEdit = async (cat: Category) => {
    if (!editName.trim()) return;
    const parsedBudget = fromInputAmount(parseNumericInput(editBudget), currency);
    await updateCategory(cat.id, {
      name: editName.trim(),
      color: editColor,
      monthlyBudget:
        cat.type === 'expense' ? (parsedBudget > 0 ? parsedBudget : undefined) : undefined,
    });
    cancelEdit();
    showFeedback('تغییرات دسته‌بندی ذخیره شد.');
  };

  const handleConfirmDelete = async (cat: Category) => {
    await deleteCategory(cat.id);
    setConfirmDeleteId(null);
    showFeedback(`دسته‌بندی «${cat.name}» حذف شد.`);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-bold text-base text-slate-800">دسته‌بندی‌ها و بودجه ماهانه</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            می‌توانید نام، رنگ و سقف بودجه ماهانه هر دسته‌بندی را ویرایش کنید یا دسته جدید بسازید.
          </p>
        </div>

        <div className="inline-flex rounded-xl bg-slate-200/70 p-1">
          <button
            type="button"
            onClick={() => {
              setFilterType('expense');
              cancelEdit();
              setConfirmDeleteId(null);
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              filterType === 'expense' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            هزینه‌ها
          </button>
          <button
            type="button"
            onClick={() => {
              setFilterType('income');
              cancelEdit();
              setConfirmDeleteId(null);
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              filterType === 'income' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            درآمدها
          </button>
        </div>
      </div>

      {feedback && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs px-4 py-2.5 rounded-xl">
          {feedback}
        </div>
      )}

      <form
        onSubmit={handleCreate}
        className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3"
      >
        <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-3">
          <div className="flex-1">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              نام دسته‌بندی جدید
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={filterType === 'expense' ? 'مثلاً آموزش و کتاب' : 'مثلاً اجاره ملک'}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          {filterType === 'expense' && (
            <div className="sm:w-52">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                سقف بودجه ماهانه ({currencyLabel})
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={budget}
                onChange={(e) => setBudget(formatAmountInput(e.target.value))}
                placeholder="اختیاری"
                dir="ltr"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-left focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          )}

          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>افزودن</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <span className="text-xs text-slate-500">رنگ:</span>
          {CATEGORY_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setColor(c)}
              style={{ backgroundColor: c }}
              className={`w-6 h-6 rounded-full flex items-center justify-center transition-transform cursor-pointer ${
                color === c ? 'ring-2 ring-offset-2 ring-slate-900 scale-110' : ''
              }`}
            >
              {color === c && <Check className="w-3 h-3 text-white" />}
            </button>
          ))}
        </div>
      </form>

      <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100 shadow-xs">
        {filtered.map((cat) => {
          const isEditing = editingId === cat.id;
          const isConfirmingDelete = confirmDeleteId === cat.id;

          return (
            <div key={cat.id} className="p-3 space-y-2.5">
              {isEditing ? (
                <div className="space-y-3 bg-slate-50/80 rounded-xl p-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        نام دسته‌بندی
                      </label>
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>

                    {cat.type === 'expense' && (
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          سقف بودجه ماهانه ({currencyLabel})
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          value={editBudget}
                          onChange={(e) => setEditBudget(formatAmountInput(e.target.value))}
                          placeholder="بدون سقف"
                          dir="ltr"
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm text-left focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] text-slate-500 ml-1">رنگ:</span>
                      {CATEGORY_COLORS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setEditColor(c)}
                          style={{ backgroundColor: c }}
                          className={`w-6 h-6 rounded-full flex items-center justify-center cursor-pointer ${
                            editColor === c ? 'ring-2 ring-offset-1 ring-slate-900 scale-110' : ''
                          }`}
                        >
                          {editColor === c && <Check className="w-3 h-3 text-white" />}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={cancelEdit}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 text-xs hover:bg-slate-100 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>انصراف</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSaveEdit(cat)}
                        className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>ذخیره</span>
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-7 h-7 rounded-lg flex items-center justify-center text-white shrink-0"
                      style={{ backgroundColor: cat.color }}
                    >
                      <Tag className="w-3.5 h-3.5" />
                    </span>
                    <div className="min-w-0">
                      <span className="font-medium text-sm text-slate-800 block truncate">
                        {cat.name}
                      </span>
                      {cat.type === 'expense' && cat.monthlyBudget && (
                        <p
                          className={`text-[11px] text-slate-500 ${
                            privacyMode ? 'blur-sm select-none' : ''
                          }`}
                        >
                          سقف ماهانه: {formatMoney(cat.monthlyBudget, currency)}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {cat.type === 'expense' && !cat.monthlyBudget && (
                      <button
                        type="button"
                        onClick={() => startEdit(cat)}
                        className="text-xs px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 cursor-pointer"
                      >
                        بودجه
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => startEdit(cat)}
                      title="ویرایش دسته‌بندی"
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>

                    {!cat.isDefault && (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(isConfirmingDelete ? null : cat.id)}
                        title="حذف دسته‌بندی"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              )}

              {isConfirmingDelete && (
                <div className="flex flex-wrap items-center justify-between gap-2 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2 text-xs text-rose-900">
                  <span>آیا از حذف دسته‌بندی «{cat.name}» مطمئن هستید؟</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="px-2.5 py-1 rounded-lg bg-white border border-rose-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      انصراف
                    </button>
                    <button
                      type="button"
                      onClick={() => handleConfirmDelete(cat)}
                      className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-medium cursor-pointer"
                    >
                      بله، حذف شود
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
