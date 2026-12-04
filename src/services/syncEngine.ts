import { db, upsertItemHistory } from '../db/database';
import type { Account, Category, Transaction } from '../types/finance';
import { getSupabaseClient } from './supabaseClient';

export interface FamilyGroup {
  id: string;
  name: string;
  invite_code: string;
  created_by: string;
  created_at: string;
}

export interface FamilyMember {
  user_id: string;
  email: string;
  display_name: string;
  role: 'owner' | 'member';
  joined_at: string;
}

export interface SyncReport {
  pushed: number;
  pulled: number;
  deleted: number;
  syncedAt: string;
}

const ACTIVE_FAMILY_KEY = 'hesabyar_active_family_id';
const LAST_SYNC_KEY = 'hesabyar_last_sync_at';

function formatSupabaseError(message: string): string {
  if (message.toLowerCase().includes('permission denied')) {
    return `${message} — برای رفع این خطا، اسکریپت به‌روزرسانی‌شده supabase/schema.sql (بخش GRANT ها) را در SQL Editor داشبورد Supabase اجرا کنید.`;
  }
  return message;
}

export function getStoredFamilyId(): string | null {
  return localStorage.getItem(ACTIVE_FAMILY_KEY);
}

export function setStoredFamilyId(familyId: string | null): void {
  if (familyId) localStorage.setItem(ACTIVE_FAMILY_KEY, familyId);
  else localStorage.removeItem(ACTIVE_FAMILY_KEY);
}

export function getLastSyncAt(): string | null {
  return localStorage.getItem(LAST_SYNC_KEY);
}

export async function fetchUserFamilies(): Promise<FamilyGroup[]> {
  const supabase = getSupabaseClient();
  if (!supabase) return [];

  const { data, error } = await supabase
    .from('families')
    .select('id, name, invite_code, created_by, created_at')
    .order('created_at', { ascending: true });

  if (error) throw new Error(formatSupabaseError(error.message));
  return (data ?? []) as FamilyGroup[];
}

export async function fetchFamilyMembers(familyId: string): Promise<FamilyMember[]> {
  const supabase = getSupabaseClient();
  if (!supabase) return [];

  const { data, error } = await supabase.rpc('get_family_members', {
    target_family_id: familyId,
  });

  if (error) {
    // در صورت اجرا نشدن نسخه جدید schema.sql، از جدول family_members حداقل تعداد اعضا را برمی‌گردانیم
    const fallback = await supabase
      .from('family_members')
      .select('user_id, role, joined_at')
      .eq('family_id', familyId)
      .order('joined_at', { ascending: true });

    if (fallback.error) {
      throw new Error(formatSupabaseError(error.message));
    }

    return (fallback.data ?? []).map((row) => ({
      user_id: row.user_id as string,
      email: '',
      display_name: 'عضو گروه',
      role: row.role as 'owner' | 'member',
      joined_at: row.joined_at as string,
    }));
  }

  return (data ?? []) as FamilyMember[];
}

export async function createFamilyGroup(name: string): Promise<FamilyGroup> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('تنظیمات Supabase انجام نشده است.');

  const { data, error } = await supabase.rpc('create_family_group', {
    family_name: name.trim(),
  });

  if (error) throw new Error(formatSupabaseError(error.message));
  const family = data as FamilyGroup;
  setStoredFamilyId(family.id);
  return family;
}

export async function joinFamilyByCode(code: string): Promise<FamilyGroup> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('تنظیمات Supabase انجام نشده است.');

  const { data, error } = await supabase.rpc('join_family_by_code', {
    code: code.trim(),
  });

  if (error) throw new Error(formatSupabaseError(error.message));
  const family = data as FamilyGroup;
  setStoredFamilyId(family.id);
  return family;
}

export async function leaveFamilyGroup(familyId: string): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('تنظیمات Supabase انجام نشده است.');

  const { error } = await supabase.rpc('leave_family_group', {
    target_family_id: familyId,
  });

  if (error) throw new Error(formatSupabaseError(error.message));
  if (getStoredFamilyId() === familyId) {
    setStoredFamilyId(null);
  }
}

export async function removeFamilyMember(familyId: string, userId: string): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('تنظیمات Supabase انجام نشده است.');

  const { error } = await supabase.rpc('remove_family_member', {
    target_family_id: familyId,
    target_user_id: userId,
  });

  if (error) throw new Error(formatSupabaseError(error.message));
}

export async function regenerateInviteCode(familyId: string): Promise<string> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('تنظیمات Supabase انجام نشده است.');

  const { data, error } = await supabase.rpc('regenerate_invite_code', {
    target_family_id: familyId,
  });

  if (error) throw new Error(formatSupabaseError(error.message));
  return String(data);
}

interface RemoteAccountRow {
  id: string;
  family_id: string;
  name: string;
  bank_name: string | null;
  card_last4: string | null;
  type: Account['type'];
  initial_balance: number;
  color: string;
  is_archived: boolean;
  is_deleted: boolean;
  created_at: string;
  updated_at: string;
}

interface RemoteCategoryRow {
  id: string;
  family_id: string;
  name: string;
  type: Category['type'];
  color: string;
  monthly_budget: number | null;
  is_default: boolean;
  is_deleted: boolean;
  created_at: string;
  updated_at: string;
}

interface RemoteTransactionRow {
  id: string;
  family_id: string;
  type: Transaction['type'];
  status: Transaction['status'];
  amount: number;
  date: string;
  account_id: string;
  to_account_id: string | null;
  category_id: string | null;
  description: string;
  quantity: number | null;
  unit: string | null;
  unit_price: number | null;
  raw_sms: string | null;
  note: string | null;
  is_deleted: boolean;
  created_at: string;
  updated_at: string;
}

export async function syncWithSupabase(familyId: string): Promise<SyncReport> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('اتصال Supabase پیکربندی نشده است.');
  if (!navigator.onLine) throw new Error('دستگاه آفلاین است؛ همگام‌سازی پس از اتصال انجام می‌شود.');

  let pushed = 0;
  let pulled = 0;
  let deleted = 0;

  // =========================================================
  // 1. ارسال تغییرات محلی به ابر (Push) به ترتیب وابستگی جداول
  // =========================================================

  const dirtyAccounts = await db.accounts
    .filter((a) => a.syncStatus !== 'synced')
    .toArray();

  if (dirtyAccounts.length > 0) {
    const rows: RemoteAccountRow[] = dirtyAccounts.map((a) => ({
      id: a.id,
      family_id: familyId,
      name: a.name,
      bank_name: a.bankName ?? null,
      card_last4: a.cardLast4 ?? null,
      type: a.type,
      initial_balance: a.initialBalance,
      color: a.color,
      is_archived: a.isArchived,
      is_deleted: a.syncStatus === 'pending_delete',
      created_at: a.createdAt,
      updated_at: a.updatedAt,
    }));

    const { error } = await supabase.from('accounts').upsert(rows, { onConflict: 'id' });
    if (error) throw new Error(`خطا در ارسال حساب‌ها: ${formatSupabaseError(error.message)}`);

    for (const acc of dirtyAccounts) {
      if (acc.syncStatus === 'pending_delete') {
        await db.accounts.delete(acc.id);
        deleted += 1;
      } else {
        await db.accounts.update(acc.id, { syncStatus: 'synced' });
        pushed += 1;
      }
    }
  }

  const dirtyCategories = await db.categories
    .filter((c) => c.syncStatus !== 'synced')
    .toArray();

  if (dirtyCategories.length > 0) {
    const rows: RemoteCategoryRow[] = dirtyCategories.map((c) => ({
      id: c.id,
      family_id: familyId,
      name: c.name,
      type: c.type,
      color: c.color,
      monthly_budget: c.monthlyBudget ?? null,
      is_default: c.isDefault,
      is_deleted: c.syncStatus === 'pending_delete',
      created_at: c.createdAt,
      updated_at: c.updatedAt,
    }));

    const { error } = await supabase.from('categories').upsert(rows, { onConflict: 'id' });
    if (error) throw new Error(`خطا در ارسال دسته‌بندی‌ها: ${formatSupabaseError(error.message)}`);

    for (const cat of dirtyCategories) {
      if (cat.syncStatus === 'pending_delete') {
        await db.categories.delete(cat.id);
        deleted += 1;
      } else {
        await db.categories.update(cat.id, { syncStatus: 'synced' });
        pushed += 1;
      }
    }
  }

  const dirtyTransactions = await db.transactions
    .filter((t) => t.syncStatus !== 'synced')
    .toArray();

  if (dirtyTransactions.length > 0) {
    const rows: RemoteTransactionRow[] = dirtyTransactions.map((t) => ({
      id: t.id,
      family_id: familyId,
      type: t.type,
      status: t.status,
      amount: t.amount,
      date: t.date,
      account_id: t.accountId,
      to_account_id: t.toAccountId ?? null,
      category_id: t.categoryId ?? null,
      description: t.description,
      quantity: t.quantity ?? null,
      unit: t.unit ?? null,
      unit_price: t.unitPrice ?? null,
      raw_sms: t.rawSms ?? null,
      note: t.note ?? null,
      is_deleted: t.syncStatus === 'pending_delete',
      created_at: t.createdAt,
      updated_at: t.updatedAt,
    }));

    const { error } = await supabase.from('transactions').upsert(rows, { onConflict: 'id' });
    if (error) throw new Error(`خطا در ارسال تراکنش‌ها: ${formatSupabaseError(error.message)}`);

    for (const tx of dirtyTransactions) {
      if (tx.syncStatus === 'pending_delete') {
        await db.transactions.delete(tx.id);
        deleted += 1;
      } else {
        await db.transactions.update(tx.id, { syncStatus: 'synced' });
        pushed += 1;
      }
    }
  }

  // =========================================================
  // 2. دریافت تغییرات اعضای خانواده از ابر (Pull) با قانون آخرین ویرایش
  // =========================================================

  const [accRes, catRes, txRes] = await Promise.all([
    supabase.from('accounts').select('*').eq('family_id', familyId),
    supabase.from('categories').select('*').eq('family_id', familyId),
    supabase.from('transactions').select('*').eq('family_id', familyId),
  ]);

  if (accRes.error) throw new Error(`خطا در دریافت حساب‌ها: ${formatSupabaseError(accRes.error.message)}`);
  if (catRes.error) throw new Error(`خطا در دریافت دسته‌بندی‌ها: ${formatSupabaseError(catRes.error.message)}`);
  if (txRes.error) throw new Error(`خطا در دریافت تراکنش‌ها: ${formatSupabaseError(txRes.error.message)}`);

  const remoteAccounts = (accRes.data ?? []) as RemoteAccountRow[];
  for (const r of remoteAccounts) {
    const local = await db.accounts.get(r.id);
    if (r.is_deleted) {
      if (local) {
        await db.accounts.delete(r.id);
        deleted += 1;
      }
      continue;
    }
    if (!local || r.updated_at > local.updatedAt) {
      await db.accounts.put({
        id: r.id,
        name: r.name,
        bankName: r.bank_name ?? undefined,
        cardLast4: r.card_last4 ?? undefined,
        type: r.type,
        initialBalance: Number(r.initial_balance),
        color: r.color,
        isArchived: r.is_archived,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
        syncStatus: 'synced',
      });
      pulled += 1;
    }
  }

  const remoteCategories = (catRes.data ?? []) as RemoteCategoryRow[];
  for (const r of remoteCategories) {
    const local = await db.categories.get(r.id);
    if (r.is_deleted) {
      if (local) {
        await db.categories.delete(r.id);
        deleted += 1;
      }
      continue;
    }
    if (!local || r.updated_at > local.updatedAt) {
      await db.categories.put({
        id: r.id,
        name: r.name,
        type: r.type,
        color: r.color,
        monthlyBudget: r.monthly_budget !== null ? Number(r.monthly_budget) : undefined,
        isDefault: r.is_default,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
        syncStatus: 'synced',
      });
      pulled += 1;
    }
  }

  const remoteTransactions = (txRes.data ?? []) as RemoteTransactionRow[];
  for (const r of remoteTransactions) {
    const local = await db.transactions.get(r.id);
    if (r.is_deleted) {
      if (local) {
        await db.transactions.delete(r.id);
        deleted += 1;
      }
      continue;
    }
    if (!local || r.updated_at > local.updatedAt) {
      const mapped: Transaction = {
        id: r.id,
        type: r.type,
        status: r.status,
        amount: Number(r.amount),
        date: r.date,
        accountId: r.account_id,
        toAccountId: r.to_account_id ?? undefined,
        categoryId: r.category_id ?? undefined,
        description: r.description,
        quantity: r.quantity !== null ? Number(r.quantity) : undefined,
        unit: r.unit ?? undefined,
        unitPrice: r.unit_price !== null ? Number(r.unit_price) : undefined,
        rawSms: r.raw_sms ?? undefined,
        note: r.note ?? undefined,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
        syncStatus: 'synced',
      };
      await db.transactions.put(mapped);

      if (!local && mapped.status === 'completed' && mapped.type !== 'transfer' && mapped.description) {
        await upsertItemHistory({
          title: mapped.description,
          categoryId: mapped.categoryId,
          unit: mapped.unit,
          quantity: mapped.quantity,
          amount: mapped.amount,
        });
      }
      pulled += 1;
    }
  }

  const syncedAt = new Date().toISOString();
  localStorage.setItem(LAST_SYNC_KEY, syncedAt);
  return { pushed, pulled, deleted, syncedAt };
}
