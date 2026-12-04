import Dexie, { type EntityTable } from 'dexie';
import type {
  Account,
  AccountType,
  Category,
  CategoryType,
  ItemHistory,
  Transaction,
  TransactionStatus,
  TransactionType,
} from '../types/finance';
import { generateId, normalizePersianText } from '../utils/format';

export class HesabYarDB extends Dexie {
  accounts!: EntityTable<Account, 'id'>;
  categories!: EntityTable<Category, 'id'>;
  transactions!: EntityTable<Transaction, 'id'>;
  itemHistory!: EntityTable<ItemHistory, 'id'>;

  constructor() {
    super('HesabYarDB');
    this.version(1).stores({
      accounts: 'id, type, cardLast4, isArchived, syncStatus',
      categories: 'id, type, name, syncStatus',
      transactions: 'id, type, status, date, accountId, toAccountId, categoryId, syncStatus',
      itemHistory: 'id, &normalizedTitle, usageCount, lastUsedAt',
    });
  }
}

export const db = new HesabYarDB();

export const DEFAULT_UNITS = ['عدد', 'کیلوگرم', 'گرم', 'بسته', 'لیتر', 'بطری', 'جفت', 'متر', 'ساعت'];

const DEFAULT_CATEGORIES: { name: string; type: CategoryType; color: string }[] = [
  { name: 'خوراک و سوپرمارکت', type: 'expense', color: '#10b981' },
  { name: 'میوه و تره‌بار', type: 'expense', color: '#22c55e' },
  { name: 'رستوران و کافه', type: 'expense', color: '#f97316' },
  { name: 'حمل‌ونقل و سوخت', type: 'expense', color: '#3b82f6' },
  { name: 'قبوض و اینترنت', type: 'expense', color: '#6366f1' },
  { name: 'مسکن و اجاره', type: 'expense', color: '#8b5cf6' },
  { name: 'سلامت و دارو', type: 'expense', color: '#ef4444' },
  { name: 'پوشاک و خرید', type: 'expense', color: '#ec4899' },
  { name: 'اقساط و وام', type: 'expense', color: '#f59e0b' },
  { name: 'تفریح و سرگرمی', type: 'expense', color: '#14b8a6' },
  { name: 'سایر هزینه‌ها', type: 'expense', color: '#64748b' },
  { name: 'حقوق و دستمزد', type: 'income', color: '#059669' },
  { name: 'درآمد جانبی', type: 'income', color: '#0ea5e9' },
  { name: 'سود و بازگشت وجه', type: 'income', color: '#84cc16' },
  { name: 'سایر درآمدها', type: 'income', color: '#64748b' },
];

export async function seedInitialData(): Promise<void> {
  const now = new Date().toISOString();

  await db.transaction('rw', [db.categories, db.accounts], async () => {
    const categoryCount = await db.categories.count();
    if (categoryCount === 0) {
      await db.categories.bulkAdd(
        DEFAULT_CATEGORIES.map((cat) => ({
          id: generateId(),
          name: cat.name,
          type: cat.type,
          color: cat.color,
          isDefault: true,
          createdAt: now,
          updatedAt: now,
          syncStatus: 'local',
        }))
      );
    }

    const accountCount = await db.accounts.count();
    if (accountCount === 0) {
      await db.accounts.add({
        id: generateId(),
        name: 'کیف پول نقد',
        type: 'cash',
        initialBalance: 0,
        color: '#10b981',
        isArchived: false,
        createdAt: now,
        updatedAt: now,
        syncStatus: 'local',
      });
    }
  });
}

export async function createAccount(input: {
  name: string;
  bankName?: string;
  cardLast4?: string;
  type: AccountType;
  initialBalance: number;
  color: string;
}): Promise<Account> {
  const now = new Date().toISOString();
  const account: Account = {
    id: generateId(),
    name: input.name.trim(),
    bankName: input.bankName?.trim() || undefined,
    cardLast4: input.cardLast4?.trim() || undefined,
    type: input.type,
    initialBalance: input.initialBalance,
    color: input.color,
    isArchived: false,
    createdAt: now,
    updatedAt: now,
    syncStatus: 'local',
  };
  await db.accounts.add(account);
  return account;
}

export async function updateAccount(
  id: string,
  changes: Partial<
    Pick<Account, 'name' | 'bankName' | 'cardLast4' | 'type' | 'initialBalance' | 'color' | 'isArchived'>
  >
): Promise<void> {
  await db.accounts.update(id, {
    ...changes,
    updatedAt: new Date().toISOString(),
    syncStatus: 'local',
  });
}

export async function deleteOrArchiveAccount(id: string): Promise<'deleted' | 'archived'> {
  const linkedCount = await db.transactions
    .where('accountId')
    .equals(id)
    .or('toAccountId')
    .equals(id)
    .filter((tx) => tx.syncStatus !== 'pending_delete')
    .count();

  if (linkedCount > 0) {
    await updateAccount(id, { isArchived: true });
    return 'archived';
  }

  const existing = await db.accounts.get(id);
  if (existing?.syncStatus === 'synced') {
    await db.accounts.update(id, {
      syncStatus: 'pending_delete',
      updatedAt: new Date().toISOString(),
    });
  } else {
    await db.accounts.delete(id);
  }
  return 'deleted';
}

export function computeAccountBalances(
  accounts: Account[],
  transactions: Transaction[]
): Record<string, number> {
  const balances: Record<string, number> = {};
  for (const acc of accounts) {
    if (acc.syncStatus === 'pending_delete') continue;
    balances[acc.id] = acc.initialBalance;
  }

  for (const tx of transactions) {
    if (tx.syncStatus === 'pending_delete') continue;
    if (tx.type === 'income') {
      if (tx.accountId in balances) balances[tx.accountId] += tx.amount;
    } else if (tx.type === 'expense') {
      if (tx.accountId in balances) balances[tx.accountId] -= tx.amount;
    } else if (tx.type === 'transfer') {
      if (tx.accountId in balances) balances[tx.accountId] -= tx.amount;
      if (tx.toAccountId && tx.toAccountId in balances) {
        balances[tx.toAccountId] += tx.amount;
      }
    }
  }

  return balances;
}

export async function createCategory(input: {
  name: string;
  type: CategoryType;
  color: string;
  monthlyBudget?: number;
}): Promise<Category> {
  const now = new Date().toISOString();
  const category: Category = {
    id: generateId(),
    name: input.name.trim(),
    type: input.type,
    color: input.color,
    monthlyBudget: input.monthlyBudget && input.monthlyBudget > 0 ? input.monthlyBudget : undefined,
    isDefault: false,
    createdAt: now,
    updatedAt: now,
    syncStatus: 'local',
  };
  await db.categories.add(category);
  return category;
}

export async function updateCategory(
  id: string,
  changes: Partial<Pick<Category, 'name' | 'color' | 'monthlyBudget'>>
): Promise<void> {
  await db.categories.update(id, {
    ...changes,
    updatedAt: new Date().toISOString(),
    syncStatus: 'local',
  });
}

export async function deleteCategory(id: string): Promise<void> {
  const existing = await db.categories.get(id);
  if (existing?.syncStatus === 'synced') {
    await db.categories.update(id, {
      syncStatus: 'pending_delete',
      updatedAt: new Date().toISOString(),
    });
  } else {
    await db.categories.delete(id);
  }
}

export async function upsertItemHistory(input: {
  title: string;
  categoryId?: string;
  unit?: string;
  quantity?: number;
  amount?: number;
}): Promise<void> {
  const cleanTitle = input.title.trim();
  if (!cleanTitle) return;

  const normalized = normalizePersianText(cleanTitle);
  const now = new Date().toISOString();
  const unitPrice =
    input.amount && input.quantity && input.quantity > 0
      ? Math.round(input.amount / input.quantity)
      : undefined;

  const existing = await db.itemHistory.where('normalizedTitle').equals(normalized).first();

  if (existing) {
    await db.itemHistory.update(existing.id, {
      title: cleanTitle,
      lastCategoryId: input.categoryId ?? existing.lastCategoryId,
      lastUnit: input.unit?.trim() || existing.lastUnit,
      lastQuantity: input.quantity ?? existing.lastQuantity,
      lastAmount: input.amount ?? existing.lastAmount,
      lastUnitPrice: unitPrice ?? existing.lastUnitPrice,
      usageCount: existing.usageCount + 1,
      lastUsedAt: now,
    });
  } else {
    await db.itemHistory.add({
      id: generateId(),
      title: cleanTitle,
      normalizedTitle: normalized,
      lastCategoryId: input.categoryId,
      lastUnit: input.unit?.trim() || undefined,
      lastQuantity: input.quantity,
      lastAmount: input.amount,
      lastUnitPrice: unitPrice,
      usageCount: 1,
      lastUsedAt: now,
    });
  }
}

export async function searchItemHistory(query: string, limit = 6): Promise<ItemHistory[]> {
  const normalized = normalizePersianText(query);
  const all = await db.itemHistory.orderBy('usageCount').reverse().toArray();
  if (!normalized) {
    return all.slice(0, limit);
  }
  return all.filter((item) => item.normalizedTitle.includes(normalized)).slice(0, limit);
}

export async function getSuggestedUnits(): Promise<string[]> {
  const items = await db.itemHistory.orderBy('usageCount').reverse().toArray();
  const seen = new Set<string>();
  const result: string[] = [];

  for (const item of items) {
    const unit = item.lastUnit?.trim();
    if (unit && !seen.has(unit)) {
      seen.add(unit);
      result.push(unit);
    }
  }
  for (const def of DEFAULT_UNITS) {
    if (!seen.has(def)) {
      seen.add(def);
      result.push(def);
    }
  }
  return result;
}

export async function findDuplicateSmsTransaction(input: {
  rawSms?: string;
  amountToman?: number | null;
  type?: TransactionType;
  dateIso?: string;
}): Promise<Transaction | null> {
  const normalizedSms = input.rawSms ? normalizePersianText(input.rawSms) : '';
  const targetTime = input.dateIso ? new Date(input.dateIso).getTime() : null;

  const existing = await db.transactions
    .filter((tx) => tx.syncStatus !== 'pending_delete')
    .toArray();

  // ۱. تطابق دقیق متن پیامک خام
  if (normalizedSms) {
    const exactMatch = existing.find(
      (tx) => tx.rawSms && normalizePersianText(tx.rawSms) === normalizedSms
    );
    if (exactMatch) return exactMatch;
  }

  // ۲. تطابق مبلغ + نوع + زمان نزدیک (تا ۳ دقیقه اختلاف)
  if (input.amountToman && input.amountToman > 0 && targetTime && Number.isFinite(targetTime)) {
    const nearMatch = existing.find((tx) => {
      if (tx.amount !== input.amountToman) return false;
      if (input.type && tx.type !== input.type) return false;
      const txTime = new Date(tx.date).getTime();
      return Number.isFinite(txTime) && Math.abs(txTime - targetTime) <= 3 * 60 * 1000;
    });
    if (nearMatch) return nearMatch;
  }

  return null;
}

export async function createTransaction(input: {
  type: TransactionType;
  status: TransactionStatus;
  amount: number;
  date: string;
  accountId: string;
  toAccountId?: string;
  categoryId?: string;
  description: string;
  quantity?: number;
  unit?: string;
  rawSms?: string;
  note?: string;
}): Promise<Transaction> {
  const now = new Date().toISOString();
  const quantity = input.quantity && input.quantity > 0 ? input.quantity : undefined;
  const unitPrice = quantity ? Math.round(input.amount / quantity) : undefined;
  const cleanDescription = input.description.trim();

  const tx: Transaction = {
    id: generateId(),
    type: input.type,
    status: input.status,
    amount: Math.round(input.amount),
    date: input.date || now,
    accountId: input.accountId,
    toAccountId: input.type === 'transfer' ? input.toAccountId : undefined,
    categoryId: input.type === 'transfer' ? undefined : input.categoryId || undefined,
    description: cleanDescription,
    quantity,
    unit: input.unit?.trim() || undefined,
    unitPrice,
    rawSms: input.rawSms?.trim() || undefined,
    note: input.note?.trim() || undefined,
    createdAt: now,
    updatedAt: now,
    syncStatus: 'local',
  };

  await db.transactions.add(tx);

  if (tx.status === 'completed' && tx.type !== 'transfer' && cleanDescription) {
    await upsertItemHistory({
      title: cleanDescription,
      categoryId: tx.categoryId,
      unit: tx.unit,
      quantity: tx.quantity,
      amount: tx.amount,
    });
  }

  return tx;
}

export async function updateTransaction(
  id: string,
  changes: Partial<
    Pick<
      Transaction,
      | 'type'
      | 'status'
      | 'amount'
      | 'date'
      | 'accountId'
      | 'toAccountId'
      | 'categoryId'
      | 'description'
      | 'quantity'
      | 'unit'
      | 'note'
    >
  >
): Promise<void> {
  const existing = await db.transactions.get(id);
  if (!existing) return;

  const nextAmount = changes.amount ?? existing.amount;
  const nextQuantity =
    changes.quantity !== undefined
      ? changes.quantity > 0
        ? changes.quantity
        : undefined
      : existing.quantity;
  const unitPrice = nextQuantity ? Math.round(nextAmount / nextQuantity) : undefined;
  const nextDescription = (changes.description ?? existing.description).trim();
  const nextStatus = changes.status ?? existing.status;
  const nextType = changes.type ?? existing.type;
  const nextCategoryId = changes.categoryId !== undefined ? changes.categoryId : existing.categoryId;
  const nextUnit = changes.unit !== undefined ? changes.unit.trim() || undefined : existing.unit;

  await db.transactions.update(id, {
    ...changes,
    description: nextDescription,
    quantity: nextQuantity,
    unit: nextUnit,
    unitPrice,
    updatedAt: new Date().toISOString(),
    syncStatus: 'local',
  });

  if (nextStatus === 'completed' && nextType !== 'transfer' && nextDescription) {
    await upsertItemHistory({
      title: nextDescription,
      categoryId: nextCategoryId,
      unit: nextUnit,
      quantity: nextQuantity,
      amount: nextAmount,
    });
  }
}

export async function deleteTransaction(id: string): Promise<void> {
  const existing = await db.transactions.get(id);
  if (existing?.syncStatus === 'synced') {
    await db.transactions.update(id, {
      syncStatus: 'pending_delete',
      updatedAt: new Date().toISOString(),
    });
  } else {
    await db.transactions.delete(id);
  }
}
