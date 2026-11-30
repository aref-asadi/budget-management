export type SyncStatus = 'local' | 'synced' | 'pending_delete';

export type AccountType = 'bank' | 'cash' | 'savings' | 'other';

export interface Account {
  id: string;
  name: string;
  bankName?: string;
  cardLast4?: string;
  type: AccountType;
  initialBalance: number; // ذخیره داخلی بر حسب تومان
  color: string;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
  syncStatus: SyncStatus;
}

export type CategoryType = 'expense' | 'income';

export interface Category {
  id: string;
  name: string;
  type: CategoryType;
  color: string;
  monthlyBudget?: number; // سقف بودجه ماهانه بر حسب تومان (اختیاری)
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
  syncStatus: SyncStatus;
}

export type TransactionType = 'expense' | 'income' | 'transfer';
export type TransactionStatus = 'completed' | 'pending';

export interface Transaction {
  id: string;
  type: TransactionType;
  status: TransactionStatus;
  amount: number; // مبلغ کل بر حسب تومان
  date: string; // ISO 8601 (شامل تاریخ و ساعت)
  accountId: string;
  toAccountId?: string; // فقط برای انتقال بین حساب‌ها
  categoryId?: string;
  description: string;
  quantity?: number;
  unit?: string;
  unitPrice?: number; // محاسبه خودکار: amount / quantity
  rawSms?: string; // متن خام پیامک بانکی در صورت ثبت خودکار
  note?: string;
  createdAt: string;
  updatedAt: string;
  syncStatus: SyncStatus;
}

export interface ItemHistory {
  id: string;
  title: string; // شرح یکتا برای ساجست هوشمند
  normalizedTitle: string; // نرمال‌شده برای جستجوی سریع فارسی
  lastCategoryId?: string;
  lastUnit?: string;
  lastQuantity?: number;
  lastAmount?: number;
  lastUnitPrice?: number;
  usageCount: number;
  lastUsedAt: string;
}
