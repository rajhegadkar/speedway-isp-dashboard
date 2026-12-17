'use client';

import React from 'react';
import { Clock, Smartphone, LogOut } from 'lucide-react';
import { NAV_LINKS } from './Navbar';

interface SidebarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  dueTodayCount: number;
  overdueCount: number;
  networkUrl?: string;
  currentUser?: { id: string; username: string; name: string; role: string } | null;
  onLogout?: () => void;
  pulseLabel?: string;
}

/**
 * Tablet (md–xl): slim icon rail.  Large screens (xl+): full sidebar.
 * Sticky under the header so it never scrolls away with long pages.
 */
export default function Sidebar({
  activeTab,
  setActiveTab,
  dueTodayCount,
  overdueCount,
  networkUrl = '',
  currentUser,
  onLogout,
  pulseLabel = 'Action Pulse',
}: SidebarProps) {
  const reminderBadge = dueTodayCount + overdueCount;

  return (
    <aside className="hidden md:flex flex-col shrink-0 w-[76px] 2xl:w-64 bg-slate-900 text-slate-300 border-r border-slate-800 sticky top-16 h-[calc(100dvh-4rem)] no-print">
      {/* Quick Status Pill (full sidebar only) */}
      <div className="hidden 2xl:block p-4 border-b border-slate-800">
        <div className="bg-slate-800/80 rounded-xl p-3 border border-slate-700/60">
          <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
            <span className="font-semibold uppercase tracking-wider text-[10px]">{pulseLabel}</span>
            <Clock className="w-3.5 h-3.5 text-sky-400" />
          </div>
          <button type="button" onClick={() => setActiveTab('reminders')} className="w-full space-y-1.5 text-left">
            <span className="flex items-center justify-between text-xs font-semibold">
              <span className="text-amber-400 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-amber-400"></span>
                Due Today
              </span>
              <span className="px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-300 font-bold tabular-nums">{dueTodayCount}</span>
            </span>
            <span className="flex items-center justify-between text-xs font-semibold">
              <span className="text-rose-400 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-rose-400"></span>
                Overdue
              </span>
              <span className="px-2 py-0.5 rounded-md bg-rose-500/20 text-rose-300 font-bold tabular-nums">{overdueCount}</span>
            </span>
          </button>
        </div>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 p-2.5 2xl:p-3 space-y-1 overflow-y-auto scrollbar-none" aria-label="Main">
        {NAV_LINKS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          const badge = item.id === 'reminders' ? reminderBadge : 0;
          return (
            <button
              type="button"
              key={item.id}
              data-tab={item.id}
              onClick={() => setActiveTab(item.id)}
              title={item.longLabel}
              aria-label={item.longLabel}
              aria-current={isActive ? 'page' : undefined}
              className={`group relative w-full flex flex-col 2xl:flex-row items-center gap-1 2xl:gap-3 px-1 2xl:px-3.5 py-2 2xl:py-2.5 rounded-xl font-semibold transition-colors ${
                isActive ? 'bg-sky-600 text-white shadow-lg shadow-sky-600/30' : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/60'
              }`}
            >
              <span className="relative">
                <Icon className={`w-5 h-5 2xl:w-4 2xl:h-4 ${isActive ? 'text-white' : 'text-slate-400 group-hover:text-slate-100'}`} />
                {badge > 0 && (
                  <span className="2xl:hidden absolute -top-1.5 -right-2 min-w-[16px] h-4 px-1 rounded-full bg-amber-400 text-slate-900 text-[9px] font-extrabold flex items-center justify-center">
                    {badge > 99 ? '99+' : badge}
                  </span>
                )}
              </span>
              <span className="text-[10px] leading-tight 2xl:text-sm 2xl:leading-normal text-center 2xl:text-left truncate max-w-full 2xl:flex-1">
                <span className="2xl:hidden">{item.rail}</span>
                <span className="hidden 2xl:inline">{item.longLabel}</span>
              </span>
              {badge > 0 && (
                <span className="hidden 2xl:inline-flex ml-auto px-2 py-0.5 text-[11px] font-bold rounded-full bg-amber-100 text-amber-800 tabular-nums">{badge}</span>
              )}
            </button>
          );
        })}
      </nav>

      {/* User Profile & Sign Out */}
      {currentUser && (
        <div className="p-2 2xl:p-3 2xl:mx-3 mb-2 2xl:bg-slate-800/90 2xl:rounded-2xl 2xl:border 2xl:border-slate-700/80 flex flex-col 2xl:flex-row items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0" title={`${currentUser.name} (${currentUser.role})`}>
            <div className="w-9 h-9 2xl:w-8 2xl:h-8 rounded-xl bg-gradient-to-tr from-sky-600 to-blue-700 text-white font-black text-xs flex items-center justify-center shrink-0 shadow-md shadow-sky-600/20">
              {currentUser.name ? currentUser.name.slice(0, 2).toUpperCase() : 'OP'}
            </div>
            <div className="min-w-0 hidden 2xl:block">
              <p className="font-bold text-white text-xs truncate leading-tight">{currentUser.name}</p>
              <div className="flex items-center gap-1 mt-0.5">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
                <span className="text-[10px] text-sky-400 font-bold uppercase">{currentUser.role}</span>
              </div>
            </div>
          </div>

          {onLogout && (
            <button
              type="button"
              onClick={onLogout}
              className="w-10 h-10 2xl:w-8 2xl:h-8 flex items-center justify-center text-slate-400 hover:text-rose-400 hover:bg-slate-700/60 rounded-lg transition-colors"
              title="Sign out"
              aria-label="Sign out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          )}
        </div>
      )}

      {/* Footer Info: Local Network Link (full sidebar only) */}
      {networkUrl && (
        <div className="hidden 2xl:block p-4 border-t border-slate-800 text-[11px] text-slate-500 space-y-1.5">
          <div className="flex items-center gap-1.5 text-slate-400 font-bold">
            <Smartphone className="w-3.5 h-3.5 text-sky-400" />
            <span>Mobile & Wi-Fi URL</span>
          </div>
          <p className="font-mono text-sky-400 text-[10px] break-all">{networkUrl}</p>
          <p className="text-slate-600 text-[10px]">Speedway Broadband Services • v1.1</p>
        </div>
      )}
    </aside>
  );
}
