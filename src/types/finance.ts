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
  monthlyBudget?: number; // ذخیره داخلی بر حسب تومان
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
  amount: number; // ذخیره داخلی بر حسب تومان
  date: string; // فرمت YYYY-MM-DD
  accountId: FixedAccountId;
  categoryId?: string;
  description: string;
  quantity?: number;
  unit?: string;
  unitPrice?: number; // ذخیره داخلی بر حسب تومان
  rawSms?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ItemHistory {
  id: string;
  title: string;
  normalizedTitle: string;
  lastCategoryId?: string;
  lastUnit?: string;
  lastQuantity?: number;
  lastAmount?: number;
  lastUnitPrice?: number;
  usageCount: number;
  lastUsedAt: string;
}

export interface AccountOpeningBalance {
  id: FixedAccountId;
  balance: number; // ذخیره داخلی بر حسب تومان
}
