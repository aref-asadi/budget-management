import { db } from '../db/database';
import type { Account, Category, ItemHistory, Transaction } from '../types/finance';
import { formatJalaliDateTime } from './format';

export interface BackupPayload {
  app: 'hesabyar';
  version: number;
  exportedAt: string;
  data: {
    accounts: Account[];
    categories: Category[];
    transactions: Transaction[];
    itemHistory: ItemHistory[];
  };
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function getDateStamp(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export async function exportBackupJson(): Promise<void> {
  const [accounts, categories, transactions, itemHistory] = await Promise.all([
    db.accounts.toArray(),
    db.categories.toArray(),
    db.transactions.toArray(),
    db.itemHistory.toArray(),
  ]);

  const payload: BackupPayload = {
    app: 'hesabyar',
    version: 1,
    exportedAt: new Date().toISOString(),
    data: {
      accounts,
      categories,
      transactions,
      itemHistory,
    },
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  triggerDownload(blob, `hesabyar-backup-${getDateStamp()}.json`);
}

export async function importBackupJson(
  rawText: string,
  mode: 'merge' | 'replace'
): Promise<{ accounts: number; categories: number; transactions: number; itemHistory: number }> {
  let parsed: BackupPayload;
  try {
    parsed = JSON.parse(rawText) as BackupPayload;
  } catch {
    throw new Error('فایل انتخاب‌شده ساختار JSON معتبر ندارد.');
  }

  if (!parsed || parsed.app !== 'hesabyar' || !parsed.data) {
    throw new Error('این فایل متعلق به پشتیبان حساب‌یار نیست.');
  }

  const accounts = Array.isArray(parsed.data.accounts) ? parsed.data.accounts : [];
  const categories = Array.isArray(parsed.data.categories) ? parsed.data.categories : [];
  const transactions = Array.isArray(parsed.data.transactions) ? parsed.data.transactions : [];
  const itemHistory = Array.isArray(parsed.data.itemHistory) ? parsed.data.itemHistory : [];

  await db.transaction(
    'rw',
    [db.accounts, db.categories, db.transactions, db.itemHistory],
    async () => {
      if (mode === 'replace') {
        await Promise.all([
          db.accounts.clear(),
          db.categories.clear(),
          db.transactions.clear(),
          db.itemHistory.clear(),
        ]);
      }

      if (accounts.length > 0) await db.accounts.bulkPut(accounts);
      if (categories.length > 0) await db.categories.bulkPut(categories);
      if (transactions.length > 0) await db.transactions.bulkPut(transactions);
      if (itemHistory.length > 0) await db.itemHistory.bulkPut(itemHistory);
    }
  );

  return {
    accounts: accounts.length,
    categories: categories.length,
    transactions: transactions.length,
    itemHistory: itemHistory.length,
  };
}

function escapeCsvCell(value: string | number | undefined | null): string {
  const str = value === undefined || value === null ? '' : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportTransactionsCsv(
  transactions: Transaction[],
  accounts: Account[],
  categories: Category[]
): void {
  const accountMap = Object.fromEntries(accounts.map((a) => [a.id, a.name]));
  const categoryMap = Object.fromEntries(categories.map((c) => [c.id, c.name]));

  const typeLabel: Record<Transaction['type'], string> = {
    expense: 'هزینه',
    income: 'درآمد',
    transfer: 'انتقال بین حساب‌ها',
  };

  const statusLabel: Record<Transaction['status'], string> = {
    completed: 'تکمیل‌شده',
    pending: 'معلق',
  };

  const headers = [
    'تاریخ شمسی',
    'تاریخ میلادی',
    'نوع',
    'وضعیت',
    'مبلغ (تومان)',
    'حساب مبدا',
    'حساب مقصد',
    'دسته‌بندی',
    'شرح',
    'مقدار',
    'واحد',
    'قیمت واحد (تومان)',
    'یادداشت',
  ];

  const sorted = [...transactions]
    .filter((tx) => tx.syncStatus !== 'pending_delete')
    .sort((a, b) => b.date.localeCompare(a.date));

  const rows = sorted.map((tx) => [
    formatJalaliDateTime(tx.date),
    tx.date,
    typeLabel[tx.type],
    statusLabel[tx.status],
    tx.amount,
    accountMap[tx.accountId] ?? '',
    tx.toAccountId ? accountMap[tx.toAccountId] ?? '' : '',
    tx.categoryId ? categoryMap[tx.categoryId] ?? '' : '',
    tx.description,
    tx.quantity ?? '',
    tx.unit ?? '',
    tx.unitPrice ?? '',
    tx.note ?? '',
  ]);

  const csvContent =
    '\uFEFF' +
    [headers, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  triggerDownload(blob, `hesabyar-transactions-${getDateStamp()}.csv`);
}
