-- =========================================================
-- HesabYar (حساب‌یار) - Supabase PostgreSQL Schema & RLS
-- این اسکریپت را در بخش SQL Editor داشبورد Supabase اجرا کنید
-- =========================================================

-- 1. جدول گروه‌های خانوادگی
create table if not exists public.families (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  invite_code text unique not null,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

-- 2. جدول اعضای خانواده
create table if not exists public.family_members (
  family_id uuid not null references public.families(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  joined_at timestamptz not null default now(),
  primary key (family_id, user_id)
);

-- 3. جدول حساب‌ها و کارت‌های بانکی
create table if not exists public.accounts (
  id uuid primary key,
  family_id uuid not null references public.families(id) on delete cascade,
  name text not null,
  bank_name text,
  card_last4 text,
  type text not null check (type in ('bank', 'cash', 'savings', 'other')),
  initial_balance numeric not null default 0,
  color text not null default '#10b981',
  is_archived boolean not null default false,
  is_deleted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 4. جدول دسته‌بندی‌ها و بودجه
create table if not exists public.categories (
  id uuid primary key,
  family_id uuid not null references public.families(id) on delete cascade,
  name text not null,
  type text not null check (type in ('expense', 'income')),
  color text not null default '#10b981',
  monthly_budget numeric,
  is_default boolean not null default false,
  is_deleted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 5. جدول تراکنش‌ها
create table if not exists public.transactions (
  id uuid primary key,
  family_id uuid not null references public.families(id) on delete cascade,
  type text not null check (type in ('expense', 'income', 'transfer')),
  status text not null check (status in ('completed', 'pending')),
  amount numeric not null,
  date timestamptz not null,
  account_id uuid not null references public.accounts(id) on delete cascade,
  to_account_id uuid references public.accounts(id) on delete set null,
  category_id uuid references public.categories(id) on delete set null,
  description text not null default '',
  quantity numeric,
  unit text,
  unit_price numeric,
  raw_sms text,
  note text,
  is_deleted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ایندکس‌ها برای سرعت بالا در همگام‌سازی
create index if not exists idx_accounts_family_updated on public.accounts(family_id, updated_at);
create index if not exists idx_categories_family_updated on public.categories(family_id, updated_at);
create index if not exists idx_transactions_family_updated on public.transactions(family_id, updated_at);
create index if not exists idx_transactions_family_date on public.transactions(family_id, date desc);

-- =========================================================
-- توابع کمکی امنیت و مدیریت خانواده
-- =========================================================

create or replace function public.is_family_member(target_family_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1
    from public.family_members fm
    where fm.family_id = target_family_id
      and fm.user_id = auth.uid()
  );
$$;

-- ساخت گروه خانوادگی و عضویت خودکار سازنده به‌عنوان مالک
create or replace function public.create_family_group(family_name text)
returns public.families
language plpgsql
security definer
set search_path = public
as $$
declare
  new_code text;
  created_family public.families;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;

  new_code := upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6));

  insert into public.families (name, invite_code, created_by)
  values (trim(family_name), new_code, auth.uid())
  returning * into created_family;

  insert into public.family_members (family_id, user_id, role)
  values (created_family.id, auth.uid(), 'owner');

  return created_family;
end;
$$;

-- پیوستن به گروه خانوادگی با کد دعوت
create or replace function public.join_family_by_code(code text)
returns public.families
language plpgsql
security definer
set search_path = public
as $$
declare
  target_family public.families;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;

  select * into target_family
  from public.families
  where upper(invite_code) = upper(trim(code))
  limit 1;

  if target_family.id is null then
    raise exception 'کد دعوت معتبر نیست.';
  end if;

  insert into public.family_members (family_id, user_id, role)
  values (target_family.id, auth.uid(), 'member')
  on conflict (family_id, user_id) do nothing;

  return target_family;
end;
$$;

-- =========================================================
-- فعال‌سازی Row Level Security (RLS)
-- =========================================================

alter table public.families enable row level security;
alter table public.family_members enable row level security;
alter table public.accounts enable row level security;
alter table public.categories enable row level security;
alter table public.transactions enable row level security;

-- سیاست‌های جدول families
drop policy if exists "family_members_can_select_family" on public.families;
create policy "family_members_can_select_family"
  on public.families for select
  using (public.is_family_member(id));

-- سیاست‌های جدول family_members
drop policy if exists "family_members_can_select_members" on public.family_members;
create policy "family_members_can_select_members"
  on public.family_members for select
  using (public.is_family_member(family_id));

-- سیاست‌های جدول accounts
drop policy if exists "family_members_manage_accounts" on public.accounts;
create policy "family_members_manage_accounts"
  on public.accounts for all
  using (public.is_family_member(family_id))
  with check (public.is_family_member(family_id));

-- سیاست‌های جدول categories
drop policy if exists "family_members_manage_categories" on public.categories;
create policy "family_members_manage_categories"
  on public.categories for all
  using (public.is_family_member(family_id))
  with check (public.is_family_member(family_id));

-- سیاست‌های جدول transactions
drop policy if exists "family_members_manage_transactions" on public.transactions;
create policy "family_members_manage_transactions"
  on public.transactions for all
  using (public.is_family_member(family_id))
  with check (public.is_family_member(family_id));
