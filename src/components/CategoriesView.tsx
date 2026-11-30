import { useState } from 'react';
import { Plus, Trash2, Tag } from 'lucide-react';
import type { Category, CategoryType } from '../types/finance';
import { createCategory, deleteCategory, updateCategory } from '../db/database';
import { formatToman, parseNumericInput } from '../utils/format';

interface CategoriesViewProps {
  categories: Category[];
  privacyMode: boolean;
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

export default function CategoriesView({ categories, privacyMode }: CategoriesViewProps) {
  const [filterType, setFilterType] = useState<CategoryType>('expense');
  const [name, setName] = useState('');
  const [budget, setBudget] = useState('');
  const [color, setColor] = useState(CATEGORY_COLORS[0]);
  const [editingBudgetId, setEditingBudgetId] = useState<string | null>(null);
  const [editingBudgetVal, setEditingBudgetVal] = useState('');

  const filtered = categories.filter((c) => c.type === filterType);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const parsedBudget = parseNumericInput(budget);
    await createCategory({
      name: name.trim(),
      type: filterType,
      color,
      monthlyBudget: filterType === 'expense' && parsedBudget > 0 ? parsedBudget : undefined,
    });
    setName('');
    setBudget('');
  };

  const handleSaveBudget = async (id: string) => {
    const parsed = parseNumericInput(editingBudgetVal);
    await updateCategory(id, { monthlyBudget: parsed > 0 ? parsed : undefined });
    setEditingBudgetId(null);
    setEditingBudgetVal('');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-bold text-base text-slate-800">دسته‌بندی‌ها و بودجه ماهانه</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            سقف بودجه ماهانه هر دسته‌بندی هزینه را مشخص کنید تا در داشبورد هشدار بگیرید.
          </p>
        </div>

        <div className="inline-flex rounded-xl bg-slate-200/70 p-1">
          <button
            onClick={() => setFilterType('expense')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              filterType === 'expense' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            هزینه‌ها
          </button>
          <button
            onClick={() => setFilterType('income')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              filterType === 'income' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            درآمدها
          </button>
        </div>
      </div>

      {/* Add Category Form */}
      <form
        onSubmit={handleCreate}
        className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-col sm:flex-row items-stretch sm:items-end gap-3"
      >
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
          <div className="sm:w-48">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              سقف بودجه ماهانه (تومان)
            </label>
            <input
              type="text"
              inputMode="numeric"
              value={budget}
              onChange={(e) => setBudget(e.target.value)}
              placeholder="اختیاری"
              dir="ltr"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-left focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
        )}

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">رنگ</label>
          <div className="flex items-center gap-1.5 py-1.5">
            {CATEGORY_COLORS.slice(0, 5).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setColor(c)}
                style={{ backgroundColor: c }}
                className={`w-6 h-6 rounded-full cursor-pointer ${
                  color === c ? 'ring-2 ring-offset-1 ring-slate-900' : ''
                }`}
              />
            ))}
          </div>
        </div>

        <button
          type="submit"
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>افزودن</span>
        </button>
      </form>

      {/* Categories List */}
      <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100 shadow-xs">
        {filtered.map((cat) => (
          <div
            key={cat.id}
            className="p-3.5 flex flex-wrap items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3">
              <span
                className="w-8 h-8 rounded-xl flex items-center justify-center text-white shrink-0"
                style={{ backgroundColor: cat.color }}
              >
                <Tag className="w-4 h-4" />
              </span>
              <span className="font-medium text-sm text-slate-800">{cat.name}</span>
            </div>

            <div className="flex items-center gap-3">
              {cat.type === 'expense' && (
                <>
                  {editingBudgetId === cat.id ? (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        inputMode="numeric"
                        value={editingBudgetVal}
                        onChange={(e) => setEditingBudgetVal(e.target.value)}
                        placeholder="تومان"
                        dir="ltr"
                        className="w-28 rounded-lg border border-slate-300 px-2 py-1 text-xs text-left"
                      />
                      <button
                        onClick={() => handleSaveBudget(cat.id)}
                        className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-xs cursor-pointer"
                      >
                        ثبت
                      </button>
                      <button
                        onClick={() => setEditingBudgetId(null)}
                        className="px-2 py-1 rounded-lg bg-slate-100 text-slate-600 text-xs cursor-pointer"
                      >
                        لغو
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => {
                        setEditingBudgetId(cat.id);
                        setEditingBudgetVal(cat.monthlyBudget ? String(cat.monthlyBudget) : '');
                      }}
                      className="text-xs px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                    >
                      {cat.monthlyBudget ? (
                        <span className={privacyMode ? 'blur-sm select-none' : ''}>
                          بودجه: {formatToman(cat.monthlyBudget)}
                        </span>
                      ) : (
                        'تعیین بودجه'
                      )}
                    </button>
                  )}
                </>
              )}

              {!cat.isDefault && (
                <button
                  onClick={() => deleteCategory(cat.id)}
                  title="حذف دسته‌بندی"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
