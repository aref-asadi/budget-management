import { useRef, useState } from 'react';
import { Download, FileSpreadsheet, ShieldCheck, Upload } from 'lucide-react';
import type { Account, Category, Transaction } from '../types/finance';
import {
  exportBackupJson,
  exportTransactionsCsv,
  importBackupJson,
} from '../utils/backup';
import { toPersianDigits } from '../utils/format';

interface BackupSectionProps {
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
}

export default function BackupSection({
  accounts,
  categories,
  transactions,
}: BackupSectionProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [restoreMode, setRestoreMode] = useState<'merge' | 'replace'>('merge');
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const handleExportJson = async () => {
    await exportBackupJson();
    setMessage({ type: 'success', text: 'فایل پشتیبان کامل (JSON) دانلود شد.' });
  };

  const handleExportCsv = () => {
    exportTransactionsCsv(transactions, accounts, categories);
    setMessage({
      type: 'success',
      text: 'خروجی اکسل (CSV با پشتیبانی کامل فارسی) دانلود شد.',
    });
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const text = await file.text();
      const stats = await importBackupJson(text, restoreMode);
      setMessage({
        type: 'success',
        text: `بازیابی انجام شد: ${toPersianDigits(stats.accounts)} حساب، ${toPersianDigits(
          stats.categories
        )} دسته‌بندی و ${toPersianDigits(stats.transactions)} تراکنش.`,
      });
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'خطا در خواندن فایل پشتیبان.',
      });
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
      <div className="flex items-start gap-3">
        <span className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
          <ShieldCheck className="w-5 h-5" />
        </span>
        <div>
          <h3 className="font-bold text-base text-slate-800">پشتیبان‌گیری و خروجی اکسل</h3>
          <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
            چون اطلاعات روی دستگاه شما ذخیره می‌شود، هر از گاهی فایل JSON پشتیبان بگیرید تا در
            صورت پاک شدن کش مرورگر یا تغییر گوشی، تمام سوابق قابل بازیابی باشد.
          </p>
        </div>
      </div>

      {message && (
        <div
          className={`text-xs px-4 py-2.5 rounded-xl border ${
            message.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {message.text}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={handleExportJson}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium cursor-pointer"
        >
          <Download className="w-4 h-4" />
          <span>دانلود بکاپ کامل (JSON)</span>
        </button>

        <button
          type="button"
          onClick={handleExportCsv}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium cursor-pointer"
        >
          <FileSpreadsheet className="w-4 h-4" />
          <span>خروجی اکسل تراکنش‌ها (CSV)</span>
        </button>
      </div>

      <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-slate-600">
          <span>حالت بازیابی:</span>
          <label className="inline-flex items-center gap-1 cursor-pointer">
            <input
              type="radio"
              name="restoreMode"
              checked={restoreMode === 'merge'}
              onChange={() => setRestoreMode('merge')}
            />
            <span>ادغام با فعلی</span>
          </label>
          <label className="inline-flex items-center gap-1 cursor-pointer">
            <input
              type="radio"
              name="restoreMode"
              checked={restoreMode === 'replace'}
              onChange={() => setRestoreMode('replace')}
            />
            <span>جایگزینی کامل</span>
          </label>
        </div>

        <div>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-medium cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            <span>بازیابی از فایل JSON</span>
          </button>
        </div>
      </div>
    </section>
  );
}
