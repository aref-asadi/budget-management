import { db } from '../db/database';
import type {
  AccountOpeningBalance,
  Category,
  FixedAccountId,
  ItemHistory,
  Transaction,
  TransactionStatus,
  TransactionType,
} from '../types/finance';
import {
  formatJalaliDate,
  getCurrencyLabel,
  toDateOnly,
  toDisplayAmount,
  type CurrencyMode,
} from './format';

export interface BackupPayload {
  app: 'hesabyar';
  schemaVersion: 2;
  version: 2;
  exportedAt: string;
  data: {
    accountOpeningBalances: AccountOpeningBalance[];
    categories: Category[];
    transactions: Transaction[];
    itemHistory: ItemHistory[];
  };
}

type LegacyAccount = {
  id: string;
  name?: string;
  type?: string;
  initialBalance?: number;
};

type LegacyTransaction = {
  id: string;
  type?: string;
  status?: string;
  amount?: number;
  date?: string;
  accountId?: string;
  toAccountId?: string;
  categoryId?: string;
  quantity?: number;
  unit?: string;
  unitPrice?: number;
  rawSms?: string;
  createdAt?: string;
  updatedAt?: string;
  description?: string;
  note?: string;
  syncStatus?: string;
};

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
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
}

export async function exportBackupJson(): Promise<void> {
  const [accountOpeningBalances, categories, transactions, itemHistory] = await Promise.all([
    db.accountOpeningBalances.toArray(),
    db.categories.toArray(),
    db.transactions.toArray(),
    db.itemHistory.toArray(),
  ]);
  const payload: BackupPayload = {
    app: 'hesabyar',
    schemaVersion: 2,
    version: 2,
    exportedAt: new Date().toISOString(),
    data: { accountOpeningBalances, categories, transactions, itemHistory },
  };
  triggerDownload(
    new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' }),
    `hesabyar-backup-${getDateStamp()}.json`
  );
}

function resolveAccount(
  accountId: string | undefined,
  accounts: Map<string, LegacyAccount>
): FixedAccountId {
  if (accountId === 'current' || accountId === 'savings') return accountId;
  const account = accounts.get(accountId ?? '');
  return account?.type === 'savings' || /پس.?انداز|savings?/i.test(account?.name ?? '')
    ? 'savings'
    : 'current';
}

function normalizeTransaction(
  source: LegacyTransaction,
  accounts: Map<string, LegacyAccount>
): Transaction[] {
  if (!source.id || !Number.isFinite(Number(source.amount))) {
    throw new Error('یکی از تراکنش‌های فایل پشتیبان شناسه یا مبلغ معتبر ندارد.');
  }
  const date = toDateOnly(source.date ?? '');
  const accountId = resolveAccount(source.accountId, accounts);
  const status: TransactionStatus = source.status === 'pending' ? 'pending' : 'completed';
  const amount = Math.round(Number(source.amount));
  const quantity = source.quantity && Number(source.quantity) > 0 ? Number(source.quantity) : undefined;
  const unit = source.unit?.trim() || undefined;
  const unitPrice =
    source.unitPrice && Number(source.unitPrice) > 0
      ? Math.round(Number(source.unitPrice))
      : quantity
        ? Math.round(amount / quantity)
        : undefined;

  const common = {
    status,
    amount,
    date,
    rawSms: source.rawSms || undefined,
    createdAt: source.createdAt || new Date().toISOString(),
    updatedAt: source.updatedAt || new Date().toISOString(),
  };
  if (source.type === 'transfer') {
    const destinationAccountId = resolveAccount(source.toAccountId, accounts);
    if (destinationAccountId === accountId) return [];
    return [
      {
        ...common,
        id: `${source.id}-out`,
        type: 'expense',
        accountId,
        description: `${source.description?.trim() || 'انتقال'} (انتقال به ${destinationAccountId === 'savings' ? 'پس‌انداز' : 'جاری'})`,
      },
      {
        ...common,
        id: `${source.id}-in`,
        type: 'income',
        accountId: destinationAccountId,
        description: `${source.description?.trim() || 'انتقال'} (انتقال از ${accountId === 'savings' ? 'پس‌انداز' : 'جاری'})`,
      },
    ];
  }
  return [
    {
      ...common,
      id: source.id,
      type: source.type === 'income' ? 'income' : 'expense',
      accountId,
      categoryId: source.categoryId || undefined,
      description: source.description?.trim() || 'تراکنش بدون شرح',
      quantity,
      unit,
      unitPrice,
    },
  ];
}

export async function importBackupJson(
  rawText: string,
  mode: 'merge' | 'replace'
): Promise<{ categories: number; transactions: number; itemHistory: number }> {
  let parsed: {
    app?: string;
    version?: number;
    schemaVersion?: number;
    data?: Record<string, unknown>;
  };
  try {
    parsed = JSON.parse(rawText) as typeof parsed;
  } catch {
    throw new Error('فایل انتخاب‌شده ساختار JSON معتبر ندارد.');
  }
  const schemaVersion = parsed.schemaVersion ?? parsed.version;
  if (
    parsed.app !== 'hesabyar' ||
    !parsed.data ||
    (schemaVersion !== 1 && schemaVersion !== 2)
  ) {
    throw new Error('این فایل متعلق به پشتیبان نسخه ۱ یا ۲ حساب‌یار نیست.');
  }

  const data = parsed.data;
  const oldAccounts = Array.isArray(data.accounts) ? (data.accounts as LegacyAccount[]) : [];
  const accountsById = new Map(oldAccounts.map((account) => [account.id, account]));
  const rawTransactions = Array.isArray(data.transactions)
    ? (data.transactions as LegacyTransaction[])
    : [];
  const transactions = rawTransactions.flatMap((transaction) =>
    normalizeTransaction(transaction, accountsById)
  );
  const categories = Array.isArray(data.categories)
    ? (data.categories as Array<Category & { syncStatus?: string }>).map(
        ({ syncStatus: _syncStatus, ...category }) => category
      )
    : [];
  const itemHistory = Array.isArray(data.itemHistory)
    ? (data.itemHistory as ItemHistory[]).map((item) => ({
        id: item.id,
        title: item.title,
        normalizedTitle: item.normalizedTitle,
        lastCategoryId: item.lastCategoryId,
        lastUnit: item.lastUnit,
        lastQuantity: item.lastQuantity,
        lastAmount: item.lastAmount,
        lastUnitPrice: item.lastUnitPrice,
        usageCount: item.usageCount,
        lastUsedAt: item.lastUsedAt,
      }))
    : [];

  const openingBalances: Record<FixedAccountId, number> = { current: 0, savings: 0 };
  if (Array.isArray(data.accountOpeningBalances)) {
    for (const balance of data.accountOpeningBalances as AccountOpeningBalance[]) {
      if (balance.id === 'current' || balance.id === 'savings') {
        openingBalances[balance.id] = Number(balance.balance) || 0;
      }
    }
  } else {
    for (const account of oldAccounts) {
      openingBalances[resolveAccount(account.id, accountsById)] +=
        Number(account.initialBalance) || 0;
    }
  }

  await db.transaction(
    'rw',
    [db.accountOpeningBalances, db.categories, db.transactions, db.itemHistory],
    async () => {
      if (mode === 'replace') {
        await Promise.all([
          db.accountOpeningBalances.clear(),
          db.categories.clear(),
          db.transactions.clear(),
          db.itemHistory.clear(),
        ]);
      }
      await Promise.all([
        db.accountOpeningBalances.bulkPut([
          { id: 'current', balance: openingBalances.current },
          { id: 'savings', balance: openingBalances.savings },
        ]),
        categories.length ? db.categories.bulkPut(categories) : Promise.resolve(),
        transactions.length ? db.transactions.bulkPut(transactions) : Promise.resolve(),
        itemHistory.length ? db.itemHistory.bulkPut(itemHistory) : Promise.resolve(),
      ]);
    }
  );

  return {
    categories: categories.length,
    transactions: transactions.length,
    itemHistory: itemHistory.length,
  };
}

function escapeCsvCell(value: string | number | undefined | null): string {
  const text = value === undefined || value === null ? '' : String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function exportTransactionsCsv(
  transactions: Transaction[],
  categories: Category[],
  currency: CurrencyMode = 'toman'
): void {
  const categoryMap = Object.fromEntries(categories.map((category) => [category.id, category.name]));
  const typeLabel: Record<TransactionType, string> = { expense: 'هزینه', income: 'درآمد' };
  const unitLabel = getCurrencyLabel(currency);
  const headers = [
    'تاریخ شمسی',
    'تاریخ میلادی',
    'نوع',
    'وضعیت',
    `مبلغ (${unitLabel})`,
    'حساب',
    'دسته‌بندی',
    'شرح',
    'مقدار',
    'واحد',
    `قیمت واحد (${unitLabel})`,
  ];
  const rows = [...transactions]
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((transaction) => [
      formatJalaliDate(transaction.date),
      transaction.date,
      typeLabel[transaction.type],
      transaction.status === 'pending' ? 'معلق' : 'تکمیل‌شده',
      toDisplayAmount(transaction.amount, currency),
      transaction.accountId === 'current' ? 'جاری' : 'پس‌انداز',
      transaction.categoryId ? categoryMap[transaction.categoryId] ?? '' : '',
      transaction.description,
      transaction.quantity ?? '',
      transaction.unit ?? '',
      transaction.unitPrice ? toDisplayAmount(transaction.unitPrice, currency) : '',
    ]);
  const csvContent =
    '\uFEFF' + [headers, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
  triggerDownload(
    new Blob([csvContent], { type: 'text/csv;charset=utf-8;' }),
    `hesabyar-transactions-${getDateStamp()}.csv`
  );
}
