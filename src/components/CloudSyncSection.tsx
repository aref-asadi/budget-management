import { useEffect, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import {
  Cloud,
  CloudOff,
  Copy,
  Check,
  ChevronDown,
  ChevronUp,
  Crown,
  KeyRound,
  Link2,
  LogOut,
  Plus,
  RefreshCw,
  RotateCw,
  UserMinus,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  clearLocalSupabaseConfig,
  getSupabaseClient,
  getSupabaseConfig,
  saveLocalSupabaseConfig,
} from '../services/supabaseClient';
import {
  createFamilyGroup,
  fetchFamilyMembers,
  fetchUserFamilies,
  getLastSyncAt,
  getStoredFamilyId,
  joinFamilyByCode,
  leaveFamilyGroup,
  regenerateInviteCode,
  removeFamilyMember,
  setStoredFamilyId,
  syncWithSupabase,
  type FamilyGroup,
  type FamilyMember,
} from '../services/syncEngine';
import { formatJalaliDate, formatJalaliDateTime, toPersianDigits } from '../utils/format';

interface CloudSyncSectionProps {
  isOnline: boolean;
  pendingLocalChanges: number;
  initialInviteCode?: string;
  onClearInitialInviteCode?: () => void;
}

export default function CloudSyncSection({
  isOnline,
  pendingLocalChanges,
  initialInviteCode,
  onClearInitialInviteCode,
}: CloudSyncSectionProps) {
  const [config, setConfig] = useState(() => getSupabaseConfig());
  const [urlInput, setUrlInput] = useState(config.url);
  const [keyInput, setKeyInput] = useState(config.anonKey);
  const [showAdvancedConfig, setShowAdvancedConfig] = useState(false);

  // Auth state
  const [user, setUser] = useState<User | null>(null);
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  // Family & Sync state
  const [families, setFamilies] = useState<FamilyGroup[]>([]);
  const [activeFamilyId, setActiveFamilyId] = useState<string | null>(() => getStoredFamilyId());
  const [members, setMembers] = useState<FamilyMember[]>([]);
  const [loadingMembers, setLoadingMembers] = useState(false);

  const [showCreateJoinPanel, setShowCreateJoinPanel] = useState(false);
  const [newFamilyName, setNewFamilyName] = useState('');
  const [inviteCodeInput, setInviteCodeInput] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);

  const [syncing, setSyncing] = useState(false);
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(() => getLastSyncAt());
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  // اگر لینک دعوت (?invite=CODE) باز شده باشد، کد را پر و پنل عضویت را باز می‌کنیم
  useEffect(() => {
    if (initialInviteCode && initialInviteCode.trim()) {
      setInviteCodeInput(initialInviteCode.trim().toUpperCase());
      setShowCreateJoinPanel(true);
      onClearInitialInviteCode?.();
    }
  }, [initialInviteCode, onClearInitialInviteCode]);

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

  const loadFamilies = async () => {
    try {
      const list = await fetchUserFamilies();
      setFamilies(list);
      if (list.length > 0) {
        const stored = getStoredFamilyId();
        const exists = list.some((f) => f.id === stored);
        const chosen = exists ? stored! : list[0].id;
        setActiveFamilyId(chosen);
        setStoredFamilyId(chosen);
      } else {
        setActiveFamilyId(null);
        setStoredFamilyId(null);
      }
    } catch (err) {
      setStatusMsg({
        type: 'error',
        text: `خطا در دریافت گروه‌های خانوادگی: ${err instanceof Error ? err.message : ''}`,
      });
    }
  };

  // دریافت لیست گروه‌های خانوادگی بعد از ورود
  useEffect(() => {
    if (!user) {
      setFamilies([]);
      setMembers([]);
      return;
    }
    loadFamilies();
  }, [user]);

  // دریافت لیست اعضای گروه فعال
  useEffect(() => {
    if (!user || !activeFamilyId) {
      setMembers([]);
      return;
    }
    setLoadingMembers(true);
    fetchFamilyMembers(activeFamilyId)
      .then(setMembers)
      .catch(() => setMembers([]))
      .finally(() => setLoadingMembers(false));
  }, [user, activeFamilyId]);

  const activeFamily = families.find((f) => f.id === activeFamilyId) ?? null;
  const myMemberRecord = members.find((m) => m.user_id === user?.id);
  const isOwner =
    myMemberRecord?.role === 'owner' ||
    (activeFamily !== null && activeFamily.created_by === user?.id);

  const inviteLink = activeFamily
    ? `${window.location.origin}/?invite=${activeFamily.invite_code}`
    : '';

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
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo: window.location.origin,
            data: displayName.trim() ? { display_name: displayName.trim() } : undefined,
          },
        });
        if (error) throw error;

        if (data.session) {
          setStatusMsg({
            type: 'success',
            text: 'حساب شما ساخته شد و با موفقیت وارد شدید.',
          });
        } else {
          setStatusMsg({
            type: 'success',
            text: 'ثبت‌نام انجام شد. در صورتی که تایید ایمیل در سرور فعال است، روی لینک ارسال‌شده به ایمیلتان بزنید تا مستقیم به همین سایت هدایت شوید.',
          });
        }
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
    setMembers([]);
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
      setShowCreateJoinPanel(false);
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
      setShowCreateJoinPanel(false);
      setStatusMsg({ type: 'success', text: `با موفقیت عضو گروه «${joined.name}» شدید.` });
    } catch (err) {
      setStatusMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'کد دعوت معتبر نیست.',
      });
    }
  };

  const handleLeaveFamily = async () => {
    if (!activeFamily) return;
    setStatusMsg(null);
    try {
      await leaveFamilyGroup(activeFamily.id);
      const remaining = families.filter((f) => f.id !== activeFamily.id);
      setFamilies(remaining);
      const nextId = remaining[0]?.id ?? null;
      setActiveFamilyId(nextId);
      setStoredFamilyId(nextId);
      setConfirmLeave(false);
      setStatusMsg({ type: 'success', text: `از گروه «${activeFamily.name}» خارج شدید.` });
    } catch (err) {
      setStatusMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'خطا در خروج از گروه.',
      });
    }
  };

  const handleRemoveMember = async (member: FamilyMember) => {
    if (!activeFamily) return;
    setStatusMsg(null);
    try {
      await removeFamilyMember(activeFamily.id, member.user_id);
      setMembers((prev) => prev.filter((m) => m.user_id !== member.user_id));
      setStatusMsg({
        type: 'success',
        text: `«${member.display_name || member.email}» از گروه حذف شد.`,
      });
    } catch (err) {
      setStatusMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'خطا در حذف عضو.',
      });
    }
  };

  const handleRegenerateCode = async () => {
    if (!activeFamily) return;
    setStatusMsg(null);
    try {
      const newCode = await regenerateInviteCode(activeFamily.id);
      setFamilies((prev) =>
        prev.map((f) => (f.id === activeFamily.id ? { ...f, invite_code: newCode } : f))
      );
      setStatusMsg({ type: 'success', text: 'کد و لینک دعوت جدید تولید شد.' });
    } catch (err) {
      setStatusMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'خطا در تغییر کد دعوت.',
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

  const handleCopy = async (text: string, kind: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(text);
      if (kind === 'code') {
        setCopiedCode(true);
        setTimeout(() => setCopiedCode(false), 2000);
      } else {
        setCopiedLink(true);
        setTimeout(() => setCopiedLink(false), 2000);
      }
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
              برنامه بدون اینترنت کاملاً آفلاین کار می‌کند. با ورود به حساب ابری می‌توانید گروه
              خانوادگی بسازید یا عضو شوید و هزینه‌ها را همگام کنید.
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
          className={`text-xs px-4 py-2.5 rounded-xl border leading-relaxed ${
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
          {inviteCodeInput && (
            <div className="bg-sky-50 border border-sky-200 text-sky-900 text-xs px-3 py-2 rounded-xl">
              شما با کد دعوت <strong className="font-mono">{inviteCodeInput}</strong> وارد شده‌اید؛
              پس از ورود یا ثبت‌نام می‌توانید بلافاصله به گروه بپیوندید.
            </div>
          )}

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
                ثبت‌نام سریع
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

          <form onSubmit={handleAuthSubmit} className="space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {authMode === 'signup' && (
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="نام نمایشی (مثلاً علی)"
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                />
              )}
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
              {authMode === 'login' && (
                <button
                  type="submit"
                  disabled={authLoading || !isOnline}
                  className="rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-xs font-bold px-4 py-2 cursor-pointer"
                >
                  {authLoading ? 'در حال ورود...' : 'ورود به حساب'}
                </button>
              )}
            </div>

            {authMode === 'signup' && (
              <button
                type="submit"
                disabled={authLoading || !isOnline}
                className="w-full sm:w-auto rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold px-5 py-2 cursor-pointer"
              >
                {authLoading ? 'در حال ثبت‌نام...' : 'ساخت حساب و ورود'}
              </button>
            )}
          </form>
        </div>
      ) : (
        /* مرحله ۳: وضعیت عضویت، لیست اعضا، لینک دعوت، ساخت/عضویت و همگام‌سازی */
        <div className="space-y-4">
          {/* نوار وضعیت حساب متصل */}
          <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 rounded-xl px-3.5 py-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-2 text-slate-700">
              <span>حساب متصل:</span>
              <strong dir="ltr">{user.email}</strong>
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                  activeFamily
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-slate-200 text-slate-600'
                }`}
              >
                {activeFamily
                  ? `عضو ${toPersianDigits(families.length)} گروه`
                  : 'عضو هیچ گروهی نیستید'}
              </span>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-1 text-rose-600 hover:text-rose-700 font-medium cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>خروج</span>
            </button>
          </div>

          {/* کارت وضعیت گروه فعال */}
          {activeFamily && (
            <div className="rounded-2xl border border-sky-200 bg-sky-50/40 p-4 space-y-4">
              {/* هدر گروه + سوییچ بین گروه‌ها + دکمه گروه جدید/عضویت */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Users className="w-4 h-4 text-sky-700" />
                  <span className="text-sm font-bold text-slate-800">{activeFamily.name}</span>
                  <span
                    className={`inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full font-bold ${
                      isOwner
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-sky-100 text-sky-800'
                    }`}
                  >
                    {isOwner && <Crown className="w-3 h-3" />}
                    {isOwner ? 'مالک گروه' : 'عضو گروه'}
                  </span>
                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-white border border-sky-200 text-slate-600">
                    {toPersianDigits(members.length || 1)} نفر عضو
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {families.length > 1 && (
                    <select
                      value={activeFamily.id}
                      onChange={(e) => {
                        setActiveFamilyId(e.target.value);
                        setStoredFamilyId(e.target.value);
                        setConfirmLeave(false);
                      }}
                      className="rounded-lg border border-sky-200 bg-white px-2.5 py-1 text-xs"
                    >
                      {families.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name}
                        </option>
                      ))}
                    </select>
                  )}

                  <button
                    type="button"
                    onClick={() => setShowCreateJoinPanel((prev) => !prev)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-sky-200 hover:bg-sky-50 text-sky-800 text-xs font-medium cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>ساخت یا عضویت در گروه دیگر</span>
                  </button>
                </div>
              </div>

              {/* باکس کد و لینک دعوت */}
              <div className="bg-white rounded-xl border border-sky-200/80 p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="text-slate-500">کد دعوت:</span>
                    <code className="px-2.5 py-1 rounded-lg bg-slate-100 font-mono font-bold text-slate-900 tracking-wider">
                      {activeFamily.invite_code}
                    </code>
                    <button
                      type="button"
                      onClick={() => handleCopy(activeFamily.invite_code, 'code')}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] cursor-pointer"
                    >
                      {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedCode ? 'کپی شد' : 'کپی کد'}</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleCopy(inviteLink, 'link')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-medium cursor-pointer"
                    >
                      {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Link2 className="w-3.5 h-3.5" />}
                      <span>{copiedLink ? 'لینک کپی شد' : 'کپی لینک دعوت'}</span>
                    </button>

                    {isOwner && (
                      <button
                        type="button"
                        onClick={handleRegenerateCode}
                        title="تولید کد دعوت جدید"
                        className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-slate-800 hover:bg-slate-50 cursor-pointer"
                      >
                        <RotateCw className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <p dir="ltr" className="text-[11px] font-mono text-slate-400 truncate text-left">
                  {inviteLink}
                </p>
              </div>

              {/* لیست اعضای گروه */}
              <div className="bg-white rounded-xl border border-sky-200/80 overflow-hidden">
                <div className="px-3 py-2 bg-slate-50 border-b border-slate-100 flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-700">
                    اعضای گروه ({toPersianDigits(members.length)})
                  </span>
                  {loadingMembers && <span className="text-[11px] text-slate-400">در حال بارگذاری...</span>}
                </div>

                {members.length === 0 ? (
                  <p className="p-3 text-xs text-slate-400 text-center">
                    لیست اعضا در دسترس نیست.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {members.map((m) => {
                      const isMe = m.user_id === user.id;
                      return (
                        <div
                          key={m.user_id}
                          className="px-3 py-2.5 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-medium text-slate-800 truncate">
                                {m.display_name || m.email || 'عضو گروه'}
                              </span>
                              {isMe && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 font-medium">
                                  شما
                                </span>
                              )}
                              {m.role === 'owner' && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 font-medium">
                                  مالک
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-400 truncate mt-0.5">
                              {m.email ? <span dir="ltr">{m.email}</span> : null}
                              {m.email ? ' • ' : ''}
                              عضویت: {formatJalaliDate(m.joined_at)}
                            </p>
                          </div>

                          {isOwner && !isMe && (
                            <button
                              type="button"
                              onClick={() => handleRemoveMember(m)}
                              title="حذف از گروه"
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer shrink-0"
                            >
                              <UserMinus className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* نوار همگام‌سازی و خروج از گروه */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-sky-200/70">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="text-[11px] text-slate-600">
                    {lastSyncAt
                      ? `آخرین همگام‌سازی: ${formatJalaliDateTime(lastSyncAt)}`
                      : 'هنوز همگام‌سازی انجام نشده است'}
                  </span>

                  {!confirmLeave ? (
                    <button
                      type="button"
                      onClick={() => setConfirmLeave(true)}
                      className="text-[11px] text-rose-600 hover:underline cursor-pointer"
                    >
                      خروج از این گروه
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-[11px]">
                      <span className="text-rose-700 font-medium">مطمئن هستید؟</span>
                      <button
                        type="button"
                        onClick={handleLeaveFamily}
                        className="px-2 py-0.5 rounded bg-rose-600 text-white cursor-pointer"
                      >
                        بله
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmLeave(false)}
                        className="px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-600 cursor-pointer"
                      >
                        انصراف
                      </button>
                    </span>
                  )}
                </div>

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
          )}

          {/* فرم‌های ساخت گروه جدید و پیوستن با کد دعوت (همیشه قابل دسترسی) */}
          {(!activeFamily || showCreateJoinPanel) && (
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
                  ساخت گروه و دریافت لینک دعوت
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
