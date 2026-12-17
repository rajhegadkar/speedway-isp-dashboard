'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  Search,
  Filter,
  PlusCircle,
  CreditCard,
  FileText,
  RefreshCw,
  Wifi,
  Menu,
  X,
  Smartphone,
  Copy,
  Check,
  LayoutDashboard,
  Users,
  Building2,
  Send,
  BarChart3,
  Database,
  Sliders,
  LogOut,
  MoreHorizontal,
} from 'lucide-react';
import { useModalBehavior } from '@/lib/useModalBehavior';

interface NavbarProps {
  selectedPG: string;
  onSelectPG: (pgId: string) => void;
  pgList: Array<{ id: string; name: string; code: string }>;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onOpenRecordPayment: () => void;
  onOpenAddClient: () => void;
  onOpenBatchInvoice: () => void;
  onRefresh: () => void;
  isLoading: boolean;
  activeTab: string;
  setActiveTab: (tab: string) => void;
  dueTodayCount: number;
  overdueCount: number;
  networkUrl?: string;
  currentUser?: { id: string; username: string; name: string; role: string; assignedPGs?: Array<{ id: string; name: string; code: string }> } | null;
  onLogout?: () => void;
}

export const NAV_LINKS = [
  { id: 'dashboard', rail: 'Home', label: 'Dashboard', longLabel: 'Main Dashboard', icon: LayoutDashboard },
  { id: 'clients', rail: 'Clients', label: 'Clients', longLabel: 'Clients Directory', icon: Users },
  { id: 'pgs', rail: 'PGs', label: 'Payment Groups', longLabel: 'Payment Groups (PGs)', icon: Building2 },
  { id: 'invoices', rail: 'Invoices', label: 'Invoices', longLabel: 'Billing & Invoices', icon: FileText },
  { id: 'payments', rail: 'Ledger', label: 'Payments', longLabel: 'Payment Tracking', icon: CreditCard },
  { id: 'reminders', rail: 'Remind', label: 'Reminders', longLabel: 'Reminder Center', icon: Send },
  { id: 'reports', rail: 'Reports', label: 'Reports', longLabel: 'Reports & Analytics', icon: BarChart3 },
  { id: 'customize', rail: 'Settings', label: 'Settings', longLabel: 'Customize & Plans', icon: Sliders },
  { id: 'backup', rail: 'Backups', label: 'Backups', longLabel: 'Data & Backups', icon: Database },
] as const;

function initials(name?: string) {
  if (!name) return 'OP';
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] || '') + (parts[1]?.[0] || parts[0]?.[1] || '')).toUpperCase();
}

export default function Navbar({
  selectedPG,
  onSelectPG,
  pgList,
  searchQuery,
  onSearchChange,
  onOpenRecordPayment,
  onOpenAddClient,
  onRefresh,
  isLoading,
  activeTab,
  setActiveTab,
  dueTodayCount,
  overdueCount,
  networkUrl = '',
  currentUser,
  onLogout,
}: NavbarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showNetworkModal, setShowNetworkModal] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);

  useModalBehavior(mobileMenuOpen, () => setMobileMenuOpen(false));
  useModalBehavior(showNetworkModal, () => setShowNetworkModal(false));

  const reminderBadge = dueTodayCount + overdueCount;

  useEffect(() => {
    if (showSearch) searchRef.current?.focus();
  }, [showSearch]);

  // Close the user menu when clicking elsewhere
  useEffect(() => {
    if (!userMenuOpen) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) setUserMenuOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('touchstart', onDown);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('touchstart', onDown);
    };
  }, [userMenuOpen]);

  const handleCopyNetworkUrl = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(networkUrl);
      } else {
        // Fallback for plain-http LAN access where the Clipboard API is unavailable
        const ta = document.createElement('textarea');
        ta.value = networkUrl;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch (_) {}
  };

  const go = (tab: string) => {
    setActiveTab(tab);
    setMobileMenuOpen(false);
  };

  const displayUrl = networkUrl.replace(/^https?:\/\//, '');

  const pgSelect = (extraClass = '') => (
    <label className={`flex items-center bg-slate-50 border border-slate-200 rounded-xl pl-2.5 pr-1 h-10 hover:border-slate-300 focus-within:border-sky-500 focus-within:ring-2 focus-within:ring-sky-500/20 min-w-0 ${extraClass}`}>
      <Filter className="w-3.5 h-3.5 text-slate-500 mr-1.5 shrink-0" aria-hidden="true" />
      <span className="sr-only">Filter by payment group</span>
      <select
        value={selectedPG}
        onChange={(e) => onSelectPG(e.target.value)}
        className="bg-transparent text-xs font-bold text-slate-700 focus:outline-none cursor-pointer min-w-0 w-full truncate pr-1 h-full"
      >
        <option value="ALL">All PGs</option>
        {pgList.map((pg) => {
          const isAssigned = currentUser?.assignedPGs?.some((p) => p.id === pg.id);
          return (
            <option key={pg.id} value={pg.id}>
              {isAssigned ? `★ ${pg.name}` : pg.name}
            </option>
          );
        })}
      </select>
    </label>
  );

  const searchInput = (variant: 'desktop' | 'mobile') => (
    <div className="relative w-full">
      <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" aria-hidden="true" />
      <input
        ref={variant === 'mobile' ? searchRef : undefined}
        type="search"
        inputMode="search"
        enterKeyHint="search"
        autoComplete="off"
        aria-label="Search clients"
        placeholder={variant === 'desktop' ? 'Search name, ID, mobile, IP or PPPoE…' : 'Search clients…'}
        value={searchQuery}
        onChange={(e) => onSearchChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            onSearchChange('');
            setShowSearch(false);
          }
        }}
        className="w-full h-10 pl-10 pr-9 text-xs bg-slate-50 hover:bg-slate-100/80 focus:bg-white border border-slate-200 focus:border-sky-500 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500/20 transition-colors text-slate-900 placeholder-slate-400 font-medium [&::-webkit-search-cancel-button]:hidden"
      />
      {searchQuery && (
        <button
          type="button"
          onClick={() => onSearchChange('')}
          aria-label="Clear search"
          className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 flex items-center justify-center rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-200"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );

  const iconBtn =
    'inline-flex items-center justify-center w-10 h-10 shrink-0 rounded-xl border border-slate-200 text-slate-600 hover:text-sky-600 hover:bg-sky-50 active:bg-sky-100 transition-colors';

  return (
    <>
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/85 border-b border-slate-200 shadow-sm no-print pt-[env(safe-area-inset-top)]">
        <div className="h-14 sm:h-16 px-2.5 sm:px-5 lg:px-6 flex items-center gap-2 sm:gap-3">
          {/* Left: drawer button (phones) & brand */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="md:hidden inline-flex items-center justify-center w-10 h-10 shrink-0 text-slate-700 hover:text-sky-600 hover:bg-slate-100 rounded-xl"
            aria-label="Open navigation menu"
            aria-expanded={mobileMenuOpen}
          >
            <Menu className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('dashboard')}
            className="flex items-center gap-2.5 shrink-0 rounded-xl"
            aria-label="Go to dashboard"
          >
            <span className="flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-tr from-sky-600 to-blue-700 text-white shadow-md shadow-sky-500/20 shrink-0">
              <Wifi className="w-4 h-4 sm:w-5 sm:h-5" />
            </span>
            <span className="hidden sm:block text-left leading-tight">
              <span className="flex items-center gap-1.5">
                <span className="font-black text-slate-900 tracking-tight text-base lg:text-lg">SPEEDWAY</span>
                <span className="text-[10px] font-bold px-1.5 rounded-full bg-sky-100 text-sky-800 uppercase tracking-wider">ISP</span>
              </span>
              <span className="hidden xl:block text-[11px] font-medium text-slate-500">Billing & Client Operations</span>
            </span>
          </button>

          {/* Desktop search */}
          <div className="hidden lg:block flex-1 max-w-md mx-1">{searchInput('desktop')}</div>

          {/* Phone: PG selector takes the free space */}
          <div className="flex-1 min-w-0 sm:hidden">{pgSelect('w-full')}</div>
          <div className="hidden sm:block lg:hidden flex-1" />

          {/* Right cluster */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Search toggle (below lg) */}
            <button
              type="button"
              onClick={() => setShowSearch((v) => !v)}
              className={`lg:hidden ${iconBtn} ${showSearch || searchQuery ? 'bg-sky-50 text-sky-700 border-sky-200' : ''}`}
              aria-label={showSearch ? 'Hide search' : 'Search clients'}
              aria-expanded={showSearch}
            >
              <Search className="w-4 h-4" />
            </button>

            {/* Wi-Fi access badge (wide screens) */}
            {networkUrl && (
              <button
                type="button"
                onClick={() => setShowNetworkModal(true)}
                title="Open on phone / same network"
                className="hidden 2xl:flex items-center gap-1.5 h-10 px-3 bg-sky-50 hover:bg-sky-100 text-sky-800 rounded-xl border border-sky-200 text-xs font-semibold transition-colors"
              >
                <Smartphone className="w-3.5 h-3.5 text-sky-600" />
                <span className="font-mono text-[11px] max-w-[160px] truncate whitespace-nowrap">{displayUrl}</span>
              </button>
            )}

            {/* PG selector (tablet & desktop) */}
            <div className="hidden sm:block w-[150px] md:w-[180px] xl:w-[220px]">{pgSelect('w-full')}</div>

            {/* Refresh */}
            <button type="button" onClick={onRefresh} title="Refresh data" aria-label="Refresh data" disabled={isLoading} className={iconBtn}>
              <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin text-sky-600' : ''}`} />
            </button>

            {/* Quick actions (tablet & desktop; phones use the bottom bar) */}
            <button
              type="button"
              onClick={onOpenRecordPayment}
              className="hidden md:inline-flex items-center gap-1.5 h-10 px-3 lg:px-3.5 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white text-xs font-bold rounded-xl shadow-sm transition-colors"
            >
              <CreditCard className="w-4 h-4" />
              <span>Collect</span>
            </button>
            <button
              type="button"
              onClick={onOpenAddClient}
              className="hidden md:inline-flex items-center gap-1.5 h-10 px-3 lg:px-3.5 bg-sky-600 hover:bg-sky-700 active:bg-sky-800 text-white text-xs font-bold rounded-xl shadow-sm transition-colors"
            >
              <PlusCircle className="w-4 h-4" />
              <span className="hidden lg:inline">Add Client</span>
              <span className="lg:hidden">Add</span>
            </button>

            {/* User menu (tablet & desktop) */}
            {currentUser && (
              <div className="relative hidden md:block" ref={userMenuRef}>
                <button
                  type="button"
                  onClick={() => setUserMenuOpen((v) => !v)}
                  aria-haspopup="menu"
                  aria-expanded={userMenuOpen}
                  className="flex items-center gap-2 h-10 pl-1 pr-1 xl:pr-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 transition-colors"
                >
                  <span className="w-8 h-8 rounded-lg bg-slate-900 text-white font-extrabold text-[11px] flex items-center justify-center">
                    {initials(currentUser.name)}
                  </span>
                  <span className="hidden xl:block text-left text-xs leading-tight">
                    <span className="block font-bold text-slate-800 truncate max-w-[110px]">{currentUser.name}</span>
                    <span className="block text-[10px] uppercase font-bold text-sky-700">{currentUser.role}</span>
                  </span>
                </button>
                {userMenuOpen && (
                  <div role="menu" className="absolute right-0 mt-2 w-64 bg-white border border-slate-200 rounded-2xl shadow-xl p-2 z-40 animate-in fade-in zoom-in-95">
                    <div className="px-3 py-2 border-b border-slate-100 mb-1">
                      <p className="text-sm font-bold text-slate-900 truncate">{currentUser.name}</p>
                      <p className="text-[11px] text-slate-500">@{currentUser.username} • <span className="uppercase font-bold text-sky-700">{currentUser.role}</span></p>
                    </div>
                    {networkUrl && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setUserMenuOpen(false);
                          setShowNetworkModal(true);
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <Smartphone className="w-4 h-4 text-sky-600" />
                        Open on another device
                      </button>
                    )}
                    {onLogout && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setUserMenuOpen(false);
                          onLogout();
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-bold text-rose-600 hover:bg-rose-50"
                      >
                        <LogOut className="w-4 h-4" />
                        Sign out
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Search row (phones & tablets) */}
        {(showSearch || (searchQuery && activeTab === 'clients')) && (
          <div className="lg:hidden px-2.5 sm:px-5 pb-2.5 animate-in fade-in">{searchInput('mobile')}</div>
        )}
      </header>

      {/* Mobile slide-over drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex no-print" role="dialog" aria-modal="true" aria-label="Navigation">
          <div onClick={() => setMobileMenuOpen(false)} className="fixed inset-0 bg-slate-900/60 backdrop-blur-[2px] animate-in fade-in" />

          <div className="relative w-[300px] max-w-[86vw] h-full bg-slate-900 text-slate-200 flex flex-col shadow-2xl animate-in slide-in-from-left pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
            <div className="flex items-center justify-between px-4 h-14 border-b border-slate-800 shrink-0">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-sky-600 text-white flex items-center justify-center">
                  <Wifi className="w-4 h-4" />
                </div>
                <div className="leading-tight">
                  <span className="font-extrabold text-sm text-white block">SPEEDWAY</span>
                  <span className="text-[10px] text-slate-400">Broadband Services</span>
                </div>
              </div>
              <button type="button" onClick={() => setMobileMenuOpen(false)} aria-label="Close menu" className="w-10 h-10 flex items-center justify-center text-slate-400 hover:text-white rounded-lg">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-3 py-3">
              <div className="grid grid-cols-2 gap-2 mb-4">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenRecordPayment();
                  }}
                  className="h-11 rounded-xl bg-emerald-600 active:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                >
                  <CreditCard className="w-4 h-4" /> Collect
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenAddClient();
                  }}
                  className="h-11 rounded-xl bg-sky-600 active:bg-sky-700 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                >
                  <PlusCircle className="w-4 h-4" /> Add Client
                </button>
              </div>

              <nav className="space-y-1" aria-label="Main">
                {NAV_LINKS.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;
                  const badge = item.id === 'reminders' ? reminderBadge : 0;
                  return (
                    <button
                      type="button"
                      key={item.id}
                      data-tab={item.id}
                      onClick={() => go(item.id)}
                      aria-current={isActive ? 'page' : undefined}
                      className={`w-full flex items-center gap-3 px-3 min-h-[44px] rounded-xl text-sm font-semibold transition-colors ${
                        isActive ? 'bg-sky-600 text-white shadow-md shadow-sky-600/30' : 'text-slate-300 hover:text-white hover:bg-slate-800 active:bg-slate-800'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="flex-1 text-left">{item.longLabel}</span>
                      {badge > 0 && (
                        <span className="min-w-[22px] px-1.5 py-0.5 rounded-full bg-amber-400 text-slate-900 font-extrabold text-[11px] text-center">{badge}</span>
                      )}
                    </button>
                  );
                })}
              </nav>
            </div>

            <div className="px-3 pt-3 pb-3 border-t border-slate-800 text-xs space-y-2.5 shrink-0">
              {currentUser && (
                <div className="p-3 bg-slate-800/90 rounded-xl border border-slate-700/80 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-lg bg-sky-600 text-white font-extrabold text-xs flex items-center justify-center shrink-0">
                      {initials(currentUser.name)}
                    </div>
                    <div className="min-w-0">
                      <p className="font-bold text-white text-xs truncate">{currentUser.name}</p>
                      <span className="text-[10px] text-sky-400 font-semibold uppercase">{currentUser.role}</span>
                    </div>
                  </div>
                  {onLogout && (
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        onLogout();
                      }}
                      className="h-10 px-3 inline-flex items-center gap-1.5 text-rose-300 hover:text-rose-200 bg-rose-950/40 hover:bg-rose-950/70 rounded-lg font-bold"
                    >
                      <LogOut className="w-4 h-4" /> Sign out
                    </button>
                  )}
                </div>
              )}
              {networkUrl && (
                <div className="p-2.5 bg-slate-800/80 rounded-xl border border-slate-700">
                  <span className="text-[10px] text-slate-400 font-bold uppercase block mb-1">Open on other phones & tablets</span>
                  <div className="flex items-center gap-2">
                    <p className="flex-1 font-mono text-sky-400 text-[11px] truncate whitespace-nowrap">{networkUrl}</p>
                    <button
                      type="button"
                      onClick={handleCopyNetworkUrl}
                      className="h-9 px-3 bg-sky-600 hover:bg-sky-700 text-white rounded-lg font-bold text-[11px] flex items-center gap-1 shrink-0"
                    >
                      {copiedUrl ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedUrl ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Phone bottom tab bar */}
      <nav
        aria-label="Quick navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/85 border-t border-slate-200 no-print pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-5 h-16 max-w-lg mx-auto">
          {[
            { id: 'dashboard', label: 'Home', icon: LayoutDashboard },
            { id: 'clients', label: 'Clients', icon: Users },
          ].map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-tab={item.id}
                onClick={() => go(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors ${isActive ? 'text-sky-700' : 'text-slate-500 active:text-slate-800'}`}
              >
                <Icon className={`w-5 h-5 ${isActive ? 'stroke-[2.5]' : ''}`} />
                {item.label}
              </button>
            );
          })}

          <div className="flex items-center justify-center">
            <button
              type="button"
              onClick={onOpenRecordPayment}
              aria-label="Record a payment"
              className="-mt-6 w-14 h-14 rounded-2xl bg-emerald-600 active:bg-emerald-700 text-white shadow-lg shadow-emerald-600/40 ring-4 ring-white flex items-center justify-center"
            >
              <CreditCard className="w-6 h-6" />
            </button>
          </div>

          <button
            type="button"
            data-tab="reminders"
            onClick={() => go('reminders')}
            aria-current={activeTab === 'reminders' ? 'page' : undefined}
            className={`relative flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${activeTab === 'reminders' ? 'text-sky-700' : 'text-slate-500 active:text-slate-800'}`}
          >
            <span className="relative">
              <Send className={`w-5 h-5 ${activeTab === 'reminders' ? 'stroke-[2.5]' : ''}`} />
              {reminderBadge > 0 && (
                <span className="absolute -top-1.5 -right-2.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-extrabold flex items-center justify-center ring-2 ring-white">
                  {reminderBadge > 99 ? '99+' : reminderBadge}
                </span>
              )}
            </span>
            Remind
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="More sections"
            className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${
              !['dashboard', 'clients', 'reminders'].includes(activeTab) ? 'text-sky-700' : 'text-slate-500 active:text-slate-800'
            }`}
          >
            <MoreHorizontal className="w-5 h-5" />
            More
          </button>
        </div>
      </nav>

      {/* Network Access Dialog */}
      {showNetworkModal && (
        <div className="modal-overlay no-print" onClick={(e) => e.target === e.currentTarget && setShowNetworkModal(false)}>
          <div className="modal-panel max-w-sm" role="dialog" aria-modal="true" aria-labelledby="network-dialog-title">
            <div className="p-5">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-3">
                <div id="network-dialog-title" className="flex items-center gap-2 text-slate-900 font-extrabold text-sm">
                  <Smartphone className="w-4 h-4 text-sky-600" />
                  <span>Open on phone & other devices</span>
                </div>
                <button type="button" onClick={() => setShowNetworkModal(false)} aria-label="Close" className="w-9 h-9 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-600">
                  <X className="w-4 h-4" />
                </button>
              </div>

              <p className="text-xs text-slate-600 leading-relaxed mb-3">
                Any phone, tablet or laptop on the same Wi-Fi / office network can open the dashboard at this address:
              </p>

              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between gap-2 mb-4 font-mono text-sm font-bold text-sky-700 whitespace-nowrap">
                <span className="truncate">{networkUrl}</span>
                <button type="button" onClick={handleCopyNetworkUrl} className="w-9 h-9 flex items-center justify-center bg-sky-100 hover:bg-sky-200 text-sky-800 rounded-lg shrink-0 transition-colors" aria-label="Copy URL">
                  {copiedUrl ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                </button>
              </div>

              <button type="button" onClick={() => setShowNetworkModal(false)} className="w-full h-11 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl">
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
