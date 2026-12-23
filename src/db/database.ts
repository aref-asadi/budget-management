import Dexie, { type EntityTable } from 'dexie';
import type {
  AccountOpeningBalance,
  Category,
  CategoryType,
  FixedAccountId,
  ItemHistory,
  Transaction,
  TransactionStatus,
  TransactionType,
} from '../types/finance';
import { generateId, normalizePersianText, toDateOnly } from '../utils/format';

export const DEFAULT_UNITS = ['عدد', 'کیلوگرم', 'گرم', 'بسته', 'لیتر', 'بطری', 'جفت', 'متر', 'ساعت'];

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
  description?: string;
  quantity?: number;
  unit?: string;
  unitPrice?: number;
  rawSms?: string;
  createdAt?: string;
  updatedAt?: string;
};

function isSavingsAccount(account?: LegacyAccount): boolean {
  return account?.type === 'savings' || /پس.?انداز|savings?/i.test(account?.name ?? '');
}

function asFixedAccountId(
  accountId: string | undefined,
  accountsById: Map<string, LegacyAccount>
): FixedAccountId {
  if (accountId === 'current' || accountId === 'savings') return accountId;
  return isSavingsAccount(accountsById.get(accountId ?? '')) ? 'savings' : 'current';
}

function migrateLegacyTransaction(
  legacy: LegacyTransaction,
  accountsById: Map<string, LegacyAccount>
): Transaction[] {
  const date = toDateOnly(legacy.date ?? new Date().toISOString());
  const sourceAccountId = asFixedAccountId(legacy.accountId, accountsById);
  const description = legacy.description?.trim() || 'تراکنش بدون شرح';
  const amount = Math.round(Number(legacy.amount) || 0);
  const quantity = legacy.quantity && legacy.quantity > 0 ? Number(legacy.quantity) : undefined;
  const unit = legacy.unit?.trim() || undefined;
  const unitPrice =
    legacy.unitPrice && legacy.unitPrice > 0
      ? Math.round(Number(legacy.unitPrice))
      : quantity
        ? Math.round(amount / quantity)
        : undefined;

  const common = {
    status: legacy.status === 'pending' ? ('pending' as const) : ('completed' as const),
    amount,
    date,
    categoryId: legacy.categoryId || undefined,
    quantity,
    unit,
    unitPrice,
    rawSms: legacy.rawSms || undefined,
    createdAt: legacy.createdAt || new Date().toISOString(),
    updatedAt: legacy.updatedAt || new Date().toISOString(),
  };

  if (legacy.type === 'transfer') {
    const destinationAccountId = asFixedAccountId(legacy.toAccountId, accountsById);
    if (destinationAccountId === sourceAccountId) return [];
    return [
      {
        id: `${legacy.id}-out`,
        ...common,
        type: 'expense',
        accountId: sourceAccountId,
        categoryId: undefined,
        quantity: undefined,
        unit: undefined,
        unitPrice: undefined,
        description: `${description} (انتقال به ${destinationAccountId === 'savings' ? 'پس‌انداز' : 'جاری'})`,
      },
      {
        id: `${legacy.id}-in`,
        ...common,
        type: 'income',
        accountId: destinationAccountId,
        categoryId: undefined,
        quantity: undefined,
        unit: undefined,
        unitPrice: undefined,
        description: `${description} (انتقال از ${sourceAccountId === 'savings' ? 'پس‌انداز' : 'جاری'})`,
      },
    ];
  }

  return [
    {
      id: legacy.id,
      ...common,
      type: legacy.type === 'income' ? 'income' : 'expense',
      accountId: sourceAccountId,
      description,
    },
  ];
}

export class HesabYarDB extends Dexie {
  categories!: EntityTable<Category, 'id'>;
  transactions!: EntityTable<Transaction, 'id'>;
  itemHistory!: EntityTable<ItemHistory, 'id'>;
  accountOpeningBalances!: EntityTable<AccountOpeningBalance, 'id'>;

  constructor() {
    super('HesabYarDB');
    this.version(1).stores({
      accounts: 'id, type, cardLast4, isArchived, syncStatus',
      categories: 'id, type, name, syncStatus',
      transactions: 'id, type, status, date, accountId, toAccountId, categoryId, syncStatus',
      itemHistory: 'id, &normalizedTitle, usageCount, lastUsedAt',
    });
    this.version(2)
      .stores({
        accounts: null,
        categories: 'id, type, name',
        transactions: 'id, type, status, date, accountId, categoryId, createdAt',
        itemHistory: 'id, &normalizedTitle, usageCount, lastUsedAt',
        accountOpeningBalances: 'id',
      })
      .upgrade(async (tx) => {
        const oldAccounts = (await tx.table('accounts').toArray()) as LegacyAccount[];
        const accountsById = new Map(oldAccounts.map((account) => [account.id, account]));
        const openingBalances: Record<FixedAccountId, number> = { current: 0, savings: 0 };
        for (const account of oldAccounts) {
          const fixedId = asFixedAccountId(account.id, accountsById);
          openingBalances[fixedId] += Number(account.initialBalance) || 0;
        }

        const oldCategories = (await tx.table('categories').toArray()) as Array<
          Category & { syncStatus?: string }
        >;
        await tx
          .table('categories')
          .bulkPut(oldCategories.map(({ syncStatus: _syncStatus, ...category }) => category));

        const oldTransactions = (await tx.table('transactions').toArray()) as LegacyTransaction[];
        const migratedTransactions = oldTransactions.flatMap((transaction) =>
          migrateLegacyTransaction(transaction, accountsById)
        );
        await tx.table('transactions').clear();
        if (migratedTransactions.length) {
          await tx.table('transactions').bulkPut(migratedTransactions);
        }

        await tx.table('accountOpeningBalances').bulkPut([
          { id: 'current', balance: openingBalances.current },
          { id: 'savings', balance: openingBalances.savings },
        ]);
      });
  }
}

export const db = new HesabYarDB();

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
  if (await db.categories.count()) return;
  const now = new Date().toISOString();
  await db.categories.bulkAdd(
    DEFAULT_CATEGORIES.map((category) => ({
      ...category,
      id: generateId(),
      isDefault: true,
      createdAt: now,
      updatedAt: now,
    }))
  );
}

export function computeAccountBalances(
  openingBalances: AccountOpeningBalance[],
  transactions: Transaction[]
): Record<FixedAccountId, number> {
  const balances: Record<FixedAccountId, number> = { current: 0, savings: 0 };
  for (const openingBalance of openingBalances) {
    balances[openingBalance.id] = openingBalance.balance;
  }
  for (const transaction of transactions) {
    if (transaction.status !== 'completed') continue;
    const multiplier = transaction.type === 'income' ? 1 : -1;
    balances[transaction.accountId] += transaction.amount * multiplier;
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
  };
  await db.categories.add(category);
  return category;
}

export async function updateCategory(
  id: string,
  changes: Partial<Pick<Category, 'name' | 'color' | 'monthlyBudget'>>
): Promise<void> {
  await db.categories.update(id, { ...changes, updatedAt: new Date().toISOString() });
}

export async function deleteCategory(id: string): Promise<void> {
  await db.categories.delete(id);
}

export async function upsertItemHistory(input: {
  title: string;
  categoryId?: string;
  unit?: string;
  quantity?: number;
  amount?: number;
}): Promise<void> {
  const title = input.title.trim();
  if (!title) return;
  const normalizedTitle = normalizePersianText(title);
  const existing = await db.itemHistory.where('normalizedTitle').equals(normalizedTitle).first();
  const now = new Date().toISOString();
  const unitPrice =
    input.amount && input.quantity && input.quantity > 0
      ? Math.round(input.amount / input.quantity)
      : undefined;

  if (existing) {
    await db.itemHistory.update(existing.id, {
      title,
      lastCategoryId: input.categoryId ?? existing.lastCategoryId,
      lastUnit: input.unit?.trim() || existing.lastUnit,
      lastQuantity: input.quantity ?? existing.lastQuantity,
      lastAmount: input.amount ?? existing.lastAmount,
      lastUnitPrice: unitPrice ?? existing.lastUnitPrice,
      usageCount: existing.usageCount + 1,
      lastUsedAt: now,
    });
    return;
  }

  await db.itemHistory.add({
    id: generateId(),
    title,
    normalizedTitle,
    lastCategoryId: input.categoryId,
    lastUnit: input.unit?.trim() || undefined,
    lastQuantity: input.quantity,
    lastAmount: input.amount,
    lastUnitPrice: unitPrice,
    usageCount: 1,
    lastUsedAt: now,
  });
}

export async function searchItemHistory(query: string, limit = 6): Promise<ItemHistory[]> {
  const normalized = normalizePersianText(query);
  const all = await db.itemHistory.orderBy('usageCount').reverse().toArray();
  return (normalized ? all.filter((item) => item.normalizedTitle.includes(normalized)) : all).slice(
    0,
    limit
  );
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
  const existing = await db.transactions.toArray();
  const normalizedSms = input.rawSms ? normalizePersianText(input.rawSms) : '';
  if (normalizedSms) {
    const exactMatch = existing.find(
      (transaction) => transaction.rawSms && normalizePersianText(transaction.rawSms) === normalizedSms
    );
    if (exactMatch) return exactMatch;
  }

  if (!input.amountToman || input.amountToman <= 0 || !input.dateIso) return null;
  const date = toDateOnly(input.dateIso);
  return (
    existing.find(
      (transaction) =>
        transaction.amount === input.amountToman &&
        (!input.type || transaction.type === input.type) &&
        transaction.date === date
    ) ?? null
  );
}

export async function createTransaction(input: {
  type: TransactionType;
  status: TransactionStatus;
  amount: number;
  date: string;
  accountId: FixedAccountId;
  categoryId?: string;
  description: string;
  quantity?: number;
  unit?: string;
  rawSms?: string;
}): Promise<Transaction> {
  const now = new Date().toISOString();
  const amount = Math.round(input.amount);
  const quantity = input.quantity && input.quantity > 0 ? input.quantity : undefined;
  const unit = input.unit?.trim() || undefined;
  const unitPrice = quantity ? Math.round(amount / quantity) : undefined;

  const transaction: Transaction = {
    id: generateId(),
    type: input.type,
    status: input.status,
    amount,
    date: toDateOnly(input.date),
    accountId: input.accountId,
    categoryId: input.categoryId || undefined,
    description: input.description.trim(),
    quantity,
    unit,
    unitPrice,
    rawSms: input.rawSms?.trim() || undefined,
    createdAt: now,
    updatedAt: now,
  };
  await db.transactions.add(transaction);
  if (transaction.status === 'completed') {
    await upsertItemHistory({
      title: transaction.description,
      categoryId: transaction.categoryId,
      unit: transaction.unit,
      quantity: transaction.quantity,
      amount: transaction.amount,
    });
  }
  return transaction;
}

export async function updateTransaction(
  id: string,
  changes: Partial<
    Pick<
      Transaction,
      'type' | 'status' | 'amount' | 'date' | 'accountId' | 'categoryId' | 'description' | 'quantity' | 'unit'
    >
  >
): Promise<void> {
  const existing = await db.transactions.get(id);
  if (!existing) return;

  const nextAmount = changes.amount !== undefined ? Math.round(changes.amount) : existing.amount;
  const hasQuantityChange = 'quantity' in changes;
  const nextQuantity = hasQuantityChange
    ? changes.quantity && changes.quantity > 0
      ? changes.quantity
      : undefined
    : existing.quantity;
  const hasUnitChange = 'unit' in changes;
  const nextUnit = hasUnitChange ? changes.unit?.trim() || undefined : existing.unit;
  const nextUnitPrice = nextQuantity ? Math.round(nextAmount / nextQuantity) : undefined;

  const { date, description, quantity: _q, unit: _u, ...otherChanges } = changes;
  const updated: Partial<Transaction> = {
    ...otherChanges,
    ...(date === undefined ? {} : { date: toDateOnly(date) }),
    ...(description === undefined ? {} : { description: description.trim() }),
    ...(changes.amount !== undefined ? { amount: nextAmount } : {}),
    ...(hasQuantityChange ? { quantity: nextQuantity } : {}),
    ...(hasUnitChange ? { unit: nextUnit } : {}),
    ...(hasQuantityChange || changes.amount !== undefined ? { unitPrice: nextUnitPrice } : {}),
    updatedAt: new Date().toISOString(),
  };

  await db.transactions.update(id, updated);
  if ((changes.status ?? existing.status) === 'completed') {
    await upsertItemHistory({
      title: updated.description ?? existing.description,
      categoryId: 'categoryId' in changes ? changes.categoryId : existing.categoryId,
      unit: nextUnit,
      quantity: nextQuantity,
      amount: nextAmount,
    });
  }
}

export async function deleteTransaction(id: string): Promise<void> {
  await db.transactions.delete(id);
}
