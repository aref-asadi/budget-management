import { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  PlusCircle,
  Inbox,
  Wallet,
  Settings,
  Eye,
  EyeOff,
  Wifi,
  WifiOff,
} from 'lucide-react';

type TabId = 'dashboard' | 'add' | 'inbox' | 'accounts' | 'settings';

const NAV_ITEMS: { id: TabId; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'dashboard', label: 'داشبورد', icon: LayoutDashboard },
  { id: 'add', label: 'ثبت سریع', icon: PlusCircle },
  { id: 'inbox', label: 'معلق‌ها', icon: Inbox },
  { id: 'accounts', label: 'حساب‌ها', icon: Wallet },
  { id: 'settings', label: 'تنظیمات', icon: Settings },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('dashboard');
  const [privacyMode, setPrivacyMode] = useState(false);
  const [isOnline, setIsOnline] = useState(navigator.onLine);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const currentTab = NAV_ITEMS.find((item) => item.id === activeTab)!;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col md:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 md:flex-col bg-slate-900 text-slate-100 p-4 shrink-0">
        <div className="flex items-center gap-3 px-2 py-3 mb-6 border-b border-slate-800">
          <img src="/icon.svg" alt="حساب‌یار" className="w-9 h-9 rounded-xl" />
          <div>
            <h1 className="font-bold text-base leading-tight">حساب‌یار</h1>
            <p className="text-xs text-slate-400">مدیریت مالی شخصی و خانوادگی</p>
          </div>
        </div>

        <nav className="flex-1 space-y-1">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                onClick={() => setActiveTab(id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-emerald-500 text-white shadow-sm'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>

        <div className="pt-4 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400 px-2">
          <span className="flex items-center gap-1.5">
            {isOnline ? (
              <>
                <Wifi className="w-4 h-4 text-emerald-400" />
                آنلاین
              </>
            ) : (
              <>
                <WifiOff className="w-4 h-4 text-amber-400" />
                آفلاین (ذخیره محلی)
              </>
            )}
          </span>
          <span>نسخه ۰.۱</span>
        </div>
      </aside>

      {/* Main Area */}
      <div className="flex-1 flex flex-col min-w-0 pb-20 md:pb-0">
        {/* Top Header */}
        <header className="sticky top-0 z-10 bg-white/90 backdrop-blur border-b border-slate-200 px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <img src="/icon.svg" alt="حساب‌یار" className="w-7 h-7 rounded-lg md:hidden" />
            <h2 className="font-bold text-lg text-slate-800">{currentTab.label}</h2>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`md:hidden inline-flex items-center gap-1 text-xs px-2 py-1 rounded-full ${
                isOnline
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-amber-50 text-amber-700'
              }`}
            >
              {isOnline ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
              {isOnline ? 'آنلاین' : 'آفلاین'}
            </span>

            <button
              onClick={() => setPrivacyMode((prev) => !prev)}
              title={privacyMode ? 'نمایش مبالغ' : 'مخفی کردن مبالغ'}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              {privacyMode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              <span className="hidden sm:inline">
                {privacyMode ? 'حالت محرمانه فعال' : 'حالت محرمانه'}
              </span>
            </button>
          </div>
        </header>

        {/* Page Content Placeholder (Phase 1) */}
        <main className="flex-1 p-4 md:p-6 max-w-5xl w-full mx-auto space-y-6">
          <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
              <p className="text-xs text-slate-500 mb-1">موجودی کل حساب‌ها</p>
              <p
                className={`text-2xl font-bold text-slate-900 transition-all ${
                  privacyMode ? 'blur-md select-none' : ''
                }`}
              >
                ۰ تومان
              </p>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
              <p className="text-xs text-slate-500 mb-1">درآمد این ماه</p>
              <p
                className={`text-2xl font-bold text-emerald-600 transition-all ${
                  privacyMode ? 'blur-md select-none' : ''
                }`}
              >
                ۰ تومان
              </p>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
              <p className="text-xs text-slate-500 mb-1">هزینه این ماه</p>
              <p
                className={`text-2xl font-bold text-rose-600 transition-all ${
                  privacyMode ? 'blur-md select-none' : ''
                }`}
              >
                ۰ تومان
              </p>
            </div>
          </section>

          <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs">
            <h3 className="font-bold text-base text-slate-800 mb-2">
              فاز ۱ با موفقیت راه‌اندازی شد
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              پوسته PWA راست‌چین، پشتیبانی آفلاین و حالت محرمانه آماده است. در فاز بعدی
              دیتابیس محلی (Dexie.js) برای ذخیره حساب‌ها، تراکنش‌ها و تاریخچه ساجست هوشمند
              اضافه می‌شود.
            </p>
          </section>
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 bg-white border-t border-slate-200 px-2 py-1.5 flex items-center justify-around z-20">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              onClick={() => setActiveTab(id)}
              className={`flex flex-col items-center gap-1 px-2 py-1 rounded-xl text-[11px] font-medium transition-colors ${
                active ? 'text-emerald-600' : 'text-slate-500'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span>{label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
