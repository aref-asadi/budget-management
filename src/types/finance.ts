export type FixedAccountId = 'current' | 'savings';

export const FIXED_ACCOUNTS: Record<
  FixedAccountId,
  { id: FixedAccountId; label: string; color: string }
> = {
  current: { id: 'current', label: 'حساب جاری', color: '#10b981' },
  savings: { id: 'savings', label: 'حساب پس‌انداز', color: '#0ea5e9' },
};

export type CategoryType = 'expense' | 'income';

export interface Category {
  id: string;
  name: string;
  type: CategoryType;
  color: string;
  monthlyBudget?: number;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
}

export type TransactionType = 'expense' | 'income';
export type TransactionStatus = 'completed' | 'pending';

export interface Transaction {
  id: string;
  type: TransactionType;
  status: TransactionStatus;
  amount: number;
  date: string;
  accountId: FixedAccountId;
  categoryId?: string;
  description: string;
  rawSms?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ItemHistory {
  id: string;
  title: string;
  normalizedTitle: string;
  lastCategoryId?: string;
  lastAmount?: number;
  usageCount: number;
  lastUsedAt: string;
}

export interface AccountOpeningBalance {
  id: FixedAccountId;
  balance: number;
}
