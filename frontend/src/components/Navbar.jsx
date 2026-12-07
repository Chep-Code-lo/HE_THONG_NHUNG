import React from 'react';
import {
  Activity,
  Calculator,
  FileText,
  LogOut,
  Moon,
  Settings,
  Sun,
  Zap
} from 'lucide-react';

const NAV_ITEMS = [
  { id: 'overview', label: 'Tổng quan', icon: Activity },
  { id: 'billing', label: 'Tiền điện', icon: Calculator },
  { id: 'thresholds', label: 'Ngưỡng bảo vệ', icon: Settings },
  { id: 'reports', label: 'Báo cáo', icon: FileText }
];

export default function Navbar({
  device,
  isConnected,
  activeTab,
  onSelectTab,
  user,
  onLogout,
  theme,
  onToggleTheme
}) {
  const isOnline = isConnected && device?.status === 'online';

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 shadow-sm backdrop-blur-md transition-colors dark:border-slate-800 dark:bg-slate-900/95">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 lg:px-6">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-tr from-teal-800 to-teal-500 text-white shadow-md shadow-teal-700/20">
            <Zap className="h-5 w-5 fill-current" />
          </span>
          <div>
            <span className="text-lg font-black tracking-tight text-slate-900 dark:text-white sm:text-xl">
              POWER GUARDIAN
            </span>
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Giám sát và bảo vệ nguồn DC
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex h-9 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-bold dark:border-slate-700 dark:bg-slate-800 sm:text-sm">
            <span className="relative flex h-2.5 w-2.5">
              {isOnline && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />}
              <span className={`relative inline-flex h-2.5 w-2.5 rounded-full ${isOnline ? 'bg-emerald-500' : 'bg-rose-500'}`} />
            </span>
            <span className="text-slate-700 dark:text-slate-300">{isOnline ? 'Đang kết nối' : 'Offline'}</span>
          </div>

          <button
            type="button"
            onClick={onToggleTheme}
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-600 transition-colors hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
            title={theme === 'dark' ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}
          >
            {theme === 'dark' ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4 text-indigo-600" />}
          </button>

          <div className="flex items-center gap-2 border-l border-slate-200 pl-2 dark:border-slate-700">
            <div className="hidden text-right md:block">
              <p className="text-xs font-bold leading-tight text-slate-800 dark:text-slate-200">{user?.name || 'Quản trị viên'}</p>
              <p className="mt-0.5 text-[11px] leading-tight text-slate-500 dark:text-slate-400">Quản trị hệ thống</p>
            </div>
            <button
              type="button"
              onClick={onLogout}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-rose-600 transition-colors hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-400 dark:hover:bg-rose-900/60"
              title="Đăng xuất"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-7xl border-t border-slate-100 px-4 dark:border-slate-800/80 lg:px-6">
        <nav className="flex gap-1.5 overflow-x-auto py-2 scrollbar-none" aria-label="Điều hướng chính">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`inline-flex shrink-0 items-center justify-center gap-2 rounded-xl px-3.5 py-2 text-sm font-bold transition-all sm:px-4 ${
                  isActive
                    ? 'bg-teal-700 text-white shadow-md shadow-teal-900/10'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
