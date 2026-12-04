import { useEffect, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import {
  Cloud,
  CloudOff,
  Copy,
  Check,
  ChevronDown,
  ChevronUp,
  LogOut,
  RefreshCw,
  Users,
  KeyRound,
  UserPlus,
} from 'lucide-react';
import {
  clearLocalSupabaseConfig,
  getSupabaseClient,
  getSupabaseConfig,
  saveLocalSupabaseConfig,
} from '../services/supabaseClient';
import {
  createFamilyGroup,
  fetchUserFamilies,
  getLastSyncAt,
  getStoredFamilyId,
  joinFamilyByCode,
  setStoredFamilyId,
  syncWithSupabase,
  type FamilyGroup,
} from '../services/syncEngine';
import { formatJalaliDateTime, toPersianDigits } from '../utils/format';

interface CloudSyncSectionProps {
  isOnline: boolean;
  pendingLocalChanges: number;
}

export default function CloudSyncSection({
  isOnline,
  pendingLocalChanges,
}: CloudSyncSectionProps) {
  const [config, setConfig] = useState(() => getSupabaseConfig());
  const [urlInput, setUrlInput] = useState(config.url);
  const [keyInput, setKeyInput] = useState(config.anonKey);
  const [showAdvancedConfig, setShowAdvancedConfig] = useState(false);

  // Auth state
  const [user, setUser] = useState<User | null>(null);
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  // Family & Sync state
  const [families, setFamilies] = useState<FamilyGroup[]>([]);
  const [activeFamilyId, setActiveFamilyId] = useState<string | null>(() => getStoredFamilyId());
  const [newFamilyName, setNewFamilyName] = useState('');
  const [inviteCodeInput, setInviteCodeInput] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);

  const [syncing, setSyncing] = useState(false);
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(() => getLastSyncAt());
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  // بررسی نشست کاربر
  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      setUser(null);
      return;
    }

    supabase.auth.getUser().then(({ data }) => {
      setUser(data.user ?? null);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });

    return () => {
      listener.subscription.unsubscribe();
    };
  }, [config]);

  // دریافت لیست گروه‌های خانوادگی بعد از ورود
  useEffect(() => {
    if (!user) {
      setFamilies([]);
      return;
    }

    fetchUserFamilies()
      .then((list) => {
        setFamilies(list);
        if (list.length > 0) {
          const stored = getStoredFamilyId();
          const exists = list.some((f) => f.id === stored);
          const chosen = exists ? stored! : list[0].id;
          setActiveFamilyId(chosen);
          setStoredFamilyId(chosen);
        }
      })
      .catch((err) => {
        setStatusMsg({
          type: 'error',
          text: `خطا در دریافت گروه‌های خانوادگی: ${err instanceof Error ? err.message : ''}`,
        });
      });
  }, [user]);

  const activeFamily = families.find((f) => f.id === activeFamilyId) ?? null;

  const handleSaveConfig = (e: React.FormEvent) => {
    e.preventDefault();
    if (!urlInput.trim() || !keyInput.trim()) return;
    saveLocalSupabaseConfig(urlInput, keyInput);
    setConfig(getSupabaseConfig());
    setShowAdvancedConfig(false);
    setStatusMsg({ type: 'success', text: 'تنظیمات سرور همگام‌سازی ذخیره شد.' });
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = getSupabaseClient();
    if (!supabase) return;

    setAuthLoading(true);
    setStatusMsg(null);
    try {
      if (authMode === 'signup') {
        const { error } = await supabase.auth.signUp({ email: email.trim(), password });
        if (error) throw error;
        setStatusMsg({
          type: 'success',
          text: 'ثبت‌نام انجام شد. در صورت نیاز ایمیل خود را تایید و سپس وارد شوید.',
        });
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) throw error;
        setStatusMsg({ type: 'success', text: 'ورود با موفقیت انجام شد.' });
      }
      setPassword('');
    } catch (err) {
      setStatusMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'خطا در احراز هویت.',
      });
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    await supabase.auth.signOut();
    setUser(null);
    setFamilies([]);
    setActiveFamilyId(null);
    setStoredFamilyId(null);
  };

  const handleCreateFamily = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFamilyName.trim()) return;
    setStatusMsg(null);
    try {
      const created = await createFamilyGroup(newFamilyName);
      setFamilies((prev) => [...prev, created]);
      setActiveFamilyId(created.id);
      setNewFamilyName('');
      setStatusMsg({ type: 'success', text: `گروه «${created.name}» ساخته شد.` });
    } catch (err) {
      setStatusMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'خطا در ساخت گروه خانوادگی.',
      });
    }
  };

  const handleJoinFamily = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteCodeInput.trim()) return;
    setStatusMsg(null);
    try {
      const joined = await joinFamilyByCode(inviteCodeInput);
      setFamilies((prev) => (prev.some((f) => f.id === joined.id) ? prev : [...prev, joined]));
      setActiveFamilyId(joined.id);
      setInviteCodeInput('');
      setStatusMsg({ type: 'success', text: `به گروه «${joined.name}» پیوستید.` });
    } catch (err) {
      setStatusMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'کد دعوت معتبر نیست.',
      });
    }
  };

  const handleSyncNow = async () => {
    if (!activeFamilyId) return;
    setSyncing(true);
    setStatusMsg(null);
    try {
      const report = await syncWithSupabase(activeFamilyId);
      setLastSyncAt(report.syncedAt);
      setStatusMsg({
        type: 'success',
        text: `همگام‌سازی انجام شد (${toPersianDigits(report.pushed)} ارسال، ${toPersianDigits(
          report.pulled
        )} دریافت، ${toPersianDigits(report.deleted)} حذف).`,
      });
    } catch (err) {
      setStatusMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'خطا در همگام‌سازی.',
      });
    } finally {
      setSyncing(false);
    }
  };

  const handleCopyInviteCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
              user ? 'bg-sky-50 text-sky-600' : 'bg-slate-100 text-slate-600'
            }`}
          >
            {isOnline ? <Cloud className="w-5 h-5" /> : <CloudOff className="w-5 h-5" />}
          </span>
          <div>
            <h3 className="font-bold text-base text-slate-800">همگام‌سازی ابری و گروه خانوادگی</h3>
            <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
              برنامه بدون اینترنت کاملاً آفلاین کار می‌کند. در صورت اتصال به حساب ابری، اطلاعات شما
              بین دستگاه‌های مختلف و اعضای خانواده همگام می‌شود.
            </p>
          </div>
        </div>

        {pendingLocalChanges > 0 && user && (
          <span className="text-[11px] px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 shrink-0 font-medium">
            {toPersianDigits(pendingLocalChanges)} تغییر همگام‌نشده
          </span>
        )}
      </div>

      {statusMsg && (
        <div
          className={`text-xs px-4 py-2.5 rounded-xl border ${
            statusMsg.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {statusMsg.text}
        </div>
      )}

      {/* مرحله ۱: در صورت تنظیم‌نشدن سرور همگام‌سازی */}
      {config.source === 'none' ? (
        <div className="space-y-3 bg-slate-50 rounded-xl p-4">
          <p className="text-xs text-slate-600 leading-relaxed">
            همگام‌سازی ابری در این نسخه فعال نیست و تمام اطلاعات شما به‌صورت امن روی همین دستگاه
            ذخیره می‌شود.
          </p>

          <button
            type="button"
            onClick={() => setShowAdvancedConfig((prev) => !prev)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
          >
            {showAdvancedConfig ? (
              <ChevronUp className="w-4 h-4" />
            ) : (
              <ChevronDown className="w-4 h-4" />
            )}
            <span>تنظیمات پیشرفته اتصال سرور</span>
          </button>

          {showAdvancedConfig && (
            <form onSubmit={handleSaveConfig} className="space-y-3 pt-2 border-t border-slate-200">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="url"
                  required
                  dir="ltr"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="آدرس سرور (Project URL)"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-left"
                />
                <input
                  type="password"
                  required
                  dir="ltr"
                  value={keyInput}
                  onChange={(e) => setKeyInput(e.target.value)}
                  placeholder="کلید اتصال (Public Key)"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-left"
                />
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium cursor-pointer"
              >
                <KeyRound className="w-4 h-4" />
                <span>ذخیره تنظیمات اتصال</span>
              </button>
            </form>
          )}
        </div>
      ) : !user ? (
        /* مرحله ۲: ورود یا ثبت‌نام کاربر */
        <div className="space-y-3 bg-slate-50 rounded-xl p-4">
          <div className="flex items-center justify-between">
            <div className="inline-flex rounded-lg bg-slate-200/70 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setAuthMode('login')}
                className={`px-3 py-1 rounded-md font-medium cursor-pointer ${
                  authMode === 'login' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                ورود
              </button>
              <button
                type="button"
                onClick={() => setAuthMode('signup')}
                className={`px-3 py-1 rounded-md font-medium cursor-pointer ${
                  authMode === 'signup' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                ثبت‌نام
              </button>
            </div>

            {config.source === 'local' && (
              <button
                type="button"
                onClick={() => {
                  clearLocalSupabaseConfig();
                  setConfig(getSupabaseConfig());
                }}
                className="text-[11px] text-slate-500 hover:text-rose-600 underline cursor-pointer"
              >
                تغییر تنظیمات سرور
              </button>
            )}
          </div>

          <form onSubmit={handleAuthSubmit} className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <input
              type="email"
              required
              dir="ltr"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="email@example.com"
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-left"
            />
            <input
              type="password"
              required
              minLength={6}
              dir="ltr"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="رمز عبور (حداقل ۶ کاراکتر)"
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-left"
            />
            <button
              type="submit"
              disabled={authLoading || !isOnline}
              className="rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-xs font-bold px-4 py-2 cursor-pointer"
            >
              {authLoading
                ? 'در حال ارسال...'
                : authMode === 'login'
                  ? 'ورود به حساب'
                  : 'ساخت حساب جدید'}
            </button>
          </form>
        </div>
      ) : (
        /* مرحله ۳: مدیریت گروه خانوادگی و دکمه همگام‌سازی */
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 rounded-xl px-3.5 py-2.5 text-xs">
            <span className="text-slate-700">
              حساب متصل: <strong dir="ltr">{user.email}</strong>
            </span>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-1 text-rose-600 hover:text-rose-700 font-medium cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>خروج</span>
            </button>
          </div>

          {activeFamily ? (
            <div className="rounded-xl border border-sky-200 bg-sky-50/50 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-sky-700" />
                  <span className="text-xs font-bold text-slate-800">
                    گروه فعال: {activeFamily.name}
                  </span>
                  {families.length > 1 && (
                    <select
                      value={activeFamily.id}
                      onChange={(e) => {
                        setActiveFamilyId(e.target.value);
                        setStoredFamilyId(e.target.value);
                      }}
                      className="rounded-lg border border-sky-200 bg-white px-2 py-1 text-xs"
                    >
                      {families.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div className="flex items-center gap-1.5 text-xs">
                  <span className="text-slate-600">کد دعوت خانواده:</span>
                  <code className="px-2 py-0.5 rounded-md bg-white border border-sky-200 font-mono font-bold text-sky-900">
                    {activeFamily.invite_code}
                  </code>
                  <button
                    type="button"
                    onClick={() => handleCopyInviteCode(activeFamily.invite_code)}
                    className="p-1 rounded-md hover:bg-sky-100 text-sky-700 cursor-pointer"
                    title="کپی کد دعوت"
                  >
                    {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-sky-200/70">
                <span className="text-[11px] text-slate-600">
                  {lastSyncAt
                    ? `آخرین همگام‌سازی: ${formatJalaliDateTime(lastSyncAt)}`
                    : 'هنوز همگام‌سازی انجام نشده است'}
                </span>

                <button
                  type="button"
                  disabled={syncing || !isOnline}
                  onClick={handleSyncNow}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                >
                  <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
                  <span>{syncing ? 'در حال همگام‌سازی...' : 'همگام‌سازی الان'}</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <form
                onSubmit={handleCreateFamily}
                className="rounded-xl border border-slate-200 p-3.5 space-y-2.5"
              >
                <p className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-emerald-600" />
                  <span>ساخت گروه خانوادگی جدید</span>
                </p>
                <input
                  type="text"
                  required
                  value={newFamilyName}
                  onChange={(e) => setNewFamilyName(e.target.value)}
                  placeholder="مثلاً بودجه خانواده ما"
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                />
                <button
                  type="submit"
                  className="w-full py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium cursor-pointer"
                >
                  ساخت گروه و دریافت کد دعوت
                </button>
              </form>

              <form
                onSubmit={handleJoinFamily}
                className="rounded-xl border border-slate-200 p-3.5 space-y-2.5"
              >
                <p className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <UserPlus className="w-4 h-4 text-sky-600" />
                  <span>پیوستن به گروه با کد دعوت</span>
                </p>
                <input
                  type="text"
                  required
                  dir="ltr"
                  value={inviteCodeInput}
                  onChange={(e) => setInviteCodeInput(e.target.value)}
                  placeholder="کد ۶ کاراکتری"
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-left uppercase font-mono"
                />
                <button
                  type="submit"
                  className="w-full py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium cursor-pointer"
                >
                  عضویت در گروه
                </button>
              </form>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
