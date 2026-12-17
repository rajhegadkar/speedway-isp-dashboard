'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';

const VALID_TABS = ['dashboard', 'clients', 'pgs', 'invoices', 'payments', 'reminders', 'reports', 'customize', 'backup'];
import Navbar from '@/components/Navbar';
import Sidebar from '@/components/Sidebar';
import SummaryCards from '@/components/SummaryCards';
import OverdueTable from '@/components/OverdueTable';
import DueTodayWidget from '@/components/DueTodayWidget';
import PGComparisonWidget from '@/components/PGComparisonWidget';
import DueCalendarWidget from '@/components/DueCalendarWidget';
import RevenueChartWidget from '@/components/RevenueChartWidget';
import RecentPaymentsWidget from '@/components/RecentPaymentsWidget';

// Views
import ClientsView from '@/components/views/ClientsView';
import PGsView from '@/components/views/PGsView';
import InvoicesView from '@/components/views/InvoicesView';
import PaymentsView from '@/components/views/PaymentsView';
import RemindersView from '@/components/views/RemindersView';
import ReportsView from '@/components/views/ReportsView';
import BackupView from '@/components/views/BackupView';
import CustomizeView from '@/components/views/CustomizeView';

// Modals
import RecordPaymentModal from '@/components/modals/RecordPaymentModal';
import AddClientModal from '@/components/modals/AddClientModal';
import ClientDetailsModal from '@/components/modals/ClientDetailsModal';
import PrintInvoiceModal from '@/components/modals/PrintInvoiceModal';
import ReminderModal from '@/components/modals/ReminderModal';
import PGModal from '@/components/modals/PGModal';
import LoginPage from '@/components/LoginPage';
import { getTimeGreeting, TimeGreetingInfo } from '@/lib/billing-engine';
import { Send, CreditCard } from 'lucide-react';

export default function SpeedwayDashboardPage() {
  const [currentUser, setCurrentUser] = useState<{
    id: string;
    username: string;
    name: string;
    role: string;
    assignedPGs?: Array<{ id: string; name: string; code: string }>;
    defaultPG?: string;
  } | null>(null);
  const [isAuthChecking, setIsAuthChecking] = useState(true);

  const [activeTab, setActiveTabState] = useState('dashboard');
  const setActiveTab = useCallback((tab: string) => {
    setActiveTabState(tab);
    if (typeof window !== 'undefined') {
      if (window.location.hash.replace('#', '') !== tab) {
        window.history.pushState(null, '', tab === 'dashboard' ? window.location.pathname : `#${tab}`);
      }
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, []);
  const [selectedPG, setSelectedPG] = useState('ALL');
  const [clientFilter, setClientFilter] = useState<{
    filterType: string;
    dueDate?: string;
    label?: string;
  }>({ filterType: 'ALL' });
  const [globalSearch, setGlobalSearch] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  // Bumped after any data change made from a global modal so open views re-fetch.
  const [refreshToken, setRefreshToken] = useState(0);
  const bumpRefresh = () => setRefreshToken((n) => n + 1);

  // Stats data
  const [dashboardData, setDashboardData] = useState<any>(null);
  const [pgList, setPgList] = useState<any[]>([]);
  const [planList, setPlanList] = useState<any[]>([]);
  const [allClientsList, setAllClientsList] = useState<any[]>([]);

  // Modals state
  const [isRecordPaymentOpen, setIsRecordPaymentOpen] = useState(false);
  const [paymentPreselectedClient, setPaymentPreselectedClient] = useState<any>(null);

  const [isAddClientOpen, setIsAddClientOpen] = useState(false);
  const [isClientDetailsOpen, setIsClientDetailsOpen] = useState(false);
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);

  const [isPrintInvoiceOpen, setIsPrintInvoiceOpen] = useState(false);
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string | null>(null);

  const [isReminderOpen, setIsReminderOpen] = useState(false);
  const [reminderClient, setReminderClient] = useState<any>(null);
  const [reminderType, setReminderType] = useState<any>('DUE_TODAY');

  const [isAddPGOpen, setIsAddPGOpen] = useState(false);
  const [selectedPGToEdit, setSelectedPGToEdit] = useState<any>(null);
  const [networkUrl, setNetworkUrl] = useState('http://192.168.1.128:3000');
  const [timeGreeting, setTimeGreeting] = useState<TimeGreetingInfo>(() => getTimeGreeting());

  useEffect(() => {
    setTimeGreeting(getTimeGreeting());
    const interval = setInterval(() => {
      setTimeGreeting(getTimeGreeting());
    }, 30000);
    return () => clearInterval(interval);
  }, []);

  // 1. Session verification on mount (the httpOnly cookie is the source of truth)
  useEffect(() => {
    let cancelled = false;
    fetch('/api/auth', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (cancelled) return;
        if (json?.success && json.user) {
          setCurrentUser(json.user);
        } else {
          setCurrentUser(null);
        }
      })
      .catch(() => {
        if (!cancelled) setCurrentUser(null);
      })
      .finally(() => {
        if (!cancelled) setIsAuthChecking(false);
      });
    // Clean up user objects stored by older versions of the app
    try {
      localStorage.removeItem('speedway_isp_user');
      sessionStorage.removeItem('speedway_isp_user');
    } catch (_) {}
    return () => {
      cancelled = true;
    };
  }, []);

  // 1.0 If any API call reports an expired session, return to the sign-in screen.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const w = window as any;
    if (w.__speedwayFetchPatched) return;
    const originalFetch = window.fetch.bind(window);
    w.__speedwayFetchPatched = true;
    window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const res = await originalFetch(input, init);
      try {
        const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
        if (res.status === 401 && url.includes('/api/') && !url.includes('/api/auth')) {
          window.dispatchEvent(new CustomEvent('speedway:session-expired'));
        }
      } catch (_) {}
      return res;
    };
  }, []);

  useEffect(() => {
    const onExpired = () => setCurrentUser(null);
    window.addEventListener('speedway:session-expired', onExpired);
    return () => window.removeEventListener('speedway:session-expired', onExpired);
  }, []);

  // 1.0.1 Keep the active tab in the URL hash so refresh and the phone's back button work.
  useEffect(() => {
    const fromHash = () => {
      const h = window.location.hash.replace('#', '');
      setActiveTabState(h && VALID_TABS.includes(h) ? h : 'dashboard');
    };
    fromHash();
    window.addEventListener('hashchange', fromHash);
    window.addEventListener('popstate', fromHash);
    return () => {
      window.removeEventListener('hashchange', fromHash);
      window.removeEventListener('popstate', fromHash);
    };
  }, []);

  // 1.1 Auto-default staff to their assigned Payment Group
  useEffect(() => {
    if (currentUser?.role === 'staff' && currentUser?.assignedPGs && currentUser.assignedPGs.length > 0) {
      if (selectedPG === 'ALL') {
        setSelectedPG(currentUser.assignedPGs[0].id);
      }
    }
  }, [currentUser]);

  // 2. Fetch network IP
  useEffect(() => {
    fetch('/api/network')
      .then((res) => res.json())
      .then((json) => {
        if (json.success && json.networkUrl) setNetworkUrl(json.networkUrl);
      })
      .catch(() => {});
  }, []);

  // 3. Reactive fetch when authenticated and PG changes
  useEffect(() => {
    if (!currentUser) return;
    fetchDashboardStats();
    fetchPGs();
    fetchPlans();
    fetchClientsForOptions();
  }, [selectedPG, currentUser]);

  const handleLogout = () => {
    fetch('/api/auth', { method: 'DELETE' }).catch(() => {});
    setCurrentUser(null);
    setDashboardData(null);
    setActiveTab('dashboard');
  };

  const statsRequestRef = useRef(0);
  const fetchDashboardStats = async () => {
    const requestId = ++statsRequestRef.current;
    setIsLoading(true);
    try {
      const res = await fetch(`/api/dashboard/stats?pgId=${encodeURIComponent(selectedPG)}`, { cache: 'no-store' });
      const json = await res.json();
      // Ignore stale responses when the PG filter changes quickly
      if (json.success && requestId === statsRequestRef.current) {
        setDashboardData(json);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsLoading(false);
    }
  };

  const fetchPGs = async () => {
    try {
      const res = await fetch('/api/pgs');
      const json = await res.json();
      if (json.success) {
        setPgList(json.pgs);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const fetchPlans = async () => {
    try {
      const res = await fetch('/api/plans');
      const json = await res.json();
      if (json.success) {
        setPlanList(json.plans);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const fetchClientsForOptions = async () => {
    try {
      const res = await fetch('/api/clients');
      const json = await res.json();
      if (json.success) {
        setAllClientsList(json.clients);
      }
    } catch (e) {
      console.error(e);
    }
  };

  // Quick Action Handlers
  const handleOpenRecordPayment = (client?: any) => {
    setPaymentPreselectedClient(client || null);
    setIsRecordPaymentOpen(true);
  };

  const handleOpenReminder = (client: any, type: any = 'DUE_TODAY') => {
    setReminderClient(client);
    setReminderType(type);
    setIsReminderOpen(true);
  };

  const handleViewClient = (clientId: string) => {
    setSelectedClientId(clientId);
    setIsClientDetailsOpen(true);
  };

  const handlePrintInvoice = (invoiceId: string) => {
    setSelectedInvoiceId(invoiceId);
    setIsPrintInvoiceOpen(true);
  };

  const handlePaymentSuccess = (_res: any) => {
    fetchDashboardStats();
    fetchClientsForOptions();
    fetchPGs();
    bumpRefresh();
  };

  const metrics = dashboardData?.metrics || {
    totalActiveClients: 0,
    totalInactiveClients: 0,
    totalSuspendedClients: 0,
    totalClientsDueToday: 0,
    totalOverdueClients: 0,
    totalPaidClientsThisMonth: 0,
    totalUnpaidClients: 0,
    totalMonthlyBillingAmount: 0,
    totalAmountCollectedThisMonth: 0,
    totalOutstandingAmount: 0,
    clientsExpiringSoon: 0,
    plansExpiringToday: 0,
  };

  // 1. Loading state while checking session
  if (isAuthChecking) {
    return (
      <div className="min-h-dvh bg-slate-950 flex flex-col items-center justify-center text-white font-sans px-6 text-center">
        <div className="w-12 h-12 rounded-2xl bg-sky-600 flex items-center justify-center mb-4 shadow-xl shadow-sky-600/30">
          <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
        </div>
        <p className="text-sm font-bold tracking-tight text-slate-200">Speedway Broadband Services</p>
        <p className="text-xs text-slate-500 mt-1">Checking your session…</p>
      </div>
    );
  }

  // 2. If not signed in, show secure LoginPage
  if (!currentUser) {
    return (
      <LoginPage
        onLoginSuccess={(user) => {
          setCurrentUser(user as any);
        }}
        networkUrl={networkUrl}
      />
    );
  }

  const greetingTone =
    timeGreeting.period === 'morning'
      ? 'from-slate-900 via-sky-950 to-slate-900 border-slate-800'
      : timeGreeting.period === 'afternoon'
      ? 'from-slate-900 via-blue-950 to-slate-900 border-blue-900/60'
      : timeGreeting.period === 'evening'
      ? 'from-slate-900 via-indigo-950 to-slate-900 border-indigo-900/60'
      : 'from-slate-950 via-slate-900 to-slate-950 border-slate-800';

  return (
    <div className="min-h-dvh bg-slate-100/60 flex flex-col font-sans">
      {/* Top Navbar (+ mobile drawer & bottom tab bar) */}
      <Navbar
        selectedPG={selectedPG}
        onSelectPG={setSelectedPG}
        pgList={pgList}
        searchQuery={globalSearch}
        onSearchChange={(q) => {
          setGlobalSearch(q);
          if (q && activeTab !== 'clients') {
            setActiveTab('clients');
          }
        }}
        onOpenRecordPayment={() => handleOpenRecordPayment()}
        onOpenAddClient={() => setIsAddClientOpen(true)}
        onOpenBatchInvoice={() => setActiveTab('invoices')}
        onRefresh={() => {
          fetchDashboardStats();
          fetchPGs();
          fetchClientsForOptions();
        }}
        isLoading={isLoading}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        dueTodayCount={metrics.totalClientsDueToday}
        overdueCount={metrics.totalOverdueClients}
        networkUrl={networkUrl}
        currentUser={currentUser}
        onLogout={handleLogout}
      />

      {/* Main Body */}
      <div className="flex-1 flex min-h-0 no-print">
        {/* Left Sidebar (icon rail on tablets, full on large screens) */}
        <Sidebar
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          dueTodayCount={metrics.totalClientsDueToday}
          overdueCount={metrics.totalOverdueClients}
          networkUrl={networkUrl}
          currentUser={currentUser}
          onLogout={handleLogout}
          pulseLabel={timeGreeting.pulseLabel}
        />

        {/* Tab View Container */}
        <main
          id="main-content"
          className="flex-1 min-w-0 overflow-x-clip px-3 py-4 sm:px-5 sm:py-6 lg:px-8 pb-[calc(5.5rem+env(safe-area-inset-bottom))] md:pb-10"
        >
          <div key={activeTab} className="max-w-7xl mx-auto w-full space-y-4 sm:space-y-6 view-enter">

          {/* Main Dashboard Overview */}
          {activeTab === 'dashboard' && (
            <div className="space-y-4 sm:space-y-6">

              {/* Executive Time-Adaptive Greeting Banner */}
              <div className={`p-4 sm:p-6 rounded-2xl sm:rounded-3xl shadow-xl flex flex-col lg:flex-row lg:items-center justify-between gap-4 border text-white bg-gradient-to-r ${greetingTone}`}>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                    <span className="relative flex w-2.5 h-2.5 shrink-0">
                      <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-60 animate-ping"></span>
                      <span className="relative inline-flex w-2.5 h-2.5 rounded-full bg-emerald-400"></span>
                    </span>
                    <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-sky-400">
                      Operations Control
                    </span>
                    {timeGreeting.timeString && (
                      <span className="text-[10px] font-mono font-bold bg-white/10 text-slate-300 px-2 py-0.5 rounded-full border border-white/10">
                        {timeGreeting.timeString}
                      </span>
                    )}
                  </div>
                  <h1 className="text-lg sm:text-2xl font-black tracking-tight text-balance">
                    {timeGreeting.fullGreeting}
                  </h1>
                  <p className="text-xs sm:text-sm text-slate-300 mt-1 max-w-2xl text-pretty">
                    <strong className="text-amber-300 font-extrabold">{metrics.totalClientsDueToday} due today</strong> and{' '}
                    <strong className="text-rose-300 font-extrabold">{metrics.totalOverdueClients} overdue</strong> across {pgList.length} Payment Groups.
                  </p>
                </div>

                <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 lg:shrink-0">
                  <button
                    type="button"
                    onClick={() => setActiveTab('reminders')}
                    className="min-h-[44px] px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white font-bold text-xs sm:text-sm rounded-xl shadow-lg shadow-emerald-600/30 transition-colors flex items-center justify-center gap-2"
                  >
                    <Send className="w-4 h-4 shrink-0" />
                    <span>Send Reminders</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleOpenRecordPayment()}
                    className="min-h-[44px] px-4 py-2.5 bg-sky-600 hover:bg-sky-700 active:bg-sky-800 text-white font-bold text-xs sm:text-sm rounded-xl shadow-lg shadow-sky-600/30 transition-colors flex items-center justify-center gap-2"
                  >
                    <CreditCard className="w-4 h-4 shrink-0" />
                    <span>Record Collection</span>
                  </button>
                </div>
              </div>

              {/* Active Filter Notice */}
              {selectedPG !== 'ALL' && (
                <div className="p-3 sm:p-4 bg-sky-50 border border-sky-200 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2 text-sky-900 font-medium min-w-0">
                    <span className="w-2.5 h-2.5 rounded-full bg-sky-500 shrink-0"></span>
                    <span className="truncate">
                      Showing: <strong>{pgList.find(p => p.id === selectedPG)?.name || selectedPG}</strong>
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedPG('ALL')}
                    className="min-h-[36px] font-bold text-sky-700 hover:text-sky-900 bg-white px-3 py-1.5 rounded-lg border border-sky-200 shadow-sm self-start sm:self-auto transition-colors"
                  >
                    ✕ Show all branches
                  </button>
                </div>
              )}

              {/* 1. Summary Cards */}
              <section aria-label="Key metrics">
                <SummaryCards
                  metrics={metrics}
                  isLoading={!dashboardData}
                  onFilterClick={(filterKey, targetTab, label) => {
                    if (targetTab === 'invoices') {
                      setActiveTab('invoices');
                    } else if (targetTab === 'payments') {
                      setActiveTab('payments');
                    } else {
                      setClientFilter({
                        filterType: filterKey,
                        label: label || filterKey,
                      });
                      setActiveTab('clients');
                    }
                  }}
                />
              </section>

              {/* 2. Overdue Attention Table */}
              <section>
                <OverdueTable
                  overdueBuckets={dashboardData?.overdueBuckets || { overdue1to7: [], overdue8to15: [], overdue15Plus: [] }}
                  onOpenPayment={handleOpenRecordPayment}
                  onOpenReminder={handleOpenReminder}
                  onViewClient={handleViewClient}
                  onViewAllOverdue={(bucket) => {
                    const label =
                      bucket === 'OVERDUE_1_7'
                        ? 'Overdue 1–7 Days'
                        : bucket === 'OVERDUE_8_15'
                        ? 'Overdue 8–15 Days'
                        : bucket === 'OVERDUE_15_PLUS'
                        ? 'Critical Overdue >15 Days'
                        : 'Overdue Clients';
                    setClientFilter({
                      filterType: bucket || 'OVERDUE',
                      label,
                    });
                    setActiveTab('clients');
                  }}
                />
              </section>

              {/* 3. Grid: Due Today & PG Comparison */}
              <section className="grid grid-cols-1 xl:grid-cols-2 gap-4 sm:gap-6 items-start">
                <DueTodayWidget
                  dueTodayList={dashboardData?.dueTodayList || []}
                  upcomingList={dashboardData?.upcomingList || []}
                  onOpenPayment={handleOpenRecordPayment}
                  onOpenReminder={handleOpenReminder}
                  onViewClient={handleViewClient}
                  onViewAllDueToday={() => {
                    setClientFilter({
                      filterType: 'DUE_TODAY',
                      label: 'Due Today',
                    });
                    setActiveTab('clients');
                  }}
                />

                <PGComparisonWidget
                  pgStats={dashboardData?.pgCollectionStats || []}
                  onSelectPG={(pgId) => setSelectedPG(pgId)}
                  onViewClients={(pgId) => {
                    setSelectedPG(pgId);
                    const pgObj = pgList.find((p) => p.id === pgId);
                    setClientFilter({
                      filterType: 'ALL',
                      label: pgObj ? `Branch: ${pgObj.name}` : 'All Statuses',
                    });
                    setActiveTab('clients');
                  }}
                  selectedPG={selectedPG}
                />
              </section>

              {/* 4. Grid: Calendar Heatmap & Revenue Trend */}
              <section className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6 items-start">
                <DueCalendarWidget
                  today={dashboardData?.today}
                  allClients={allClientsList}
                  onDayClick={(day) => {
                    setClientFilter({
                      filterType: 'DUE_DATE',
                      dueDate: day,
                      label: `Due on ${day}`,
                    });
                    setActiveTab('clients');
                  }}
                />

                <RevenueChartWidget
                  trendData={dashboardData?.monthlyTrend || []}
                />
              </section>

              {/* 5. Live Receipts Feed */}
              <section>
                <RecentPaymentsWidget
                  payments={dashboardData?.recentPayments || []}
                  onViewCustomer={handleViewClient}
                />
              </section>

            </div>
          )}

          {/* Clients Tab */}
          {activeTab === 'clients' && (
            <ClientsView
              onOpenAddClient={() => setIsAddClientOpen(true)}
              onOpenRecordPayment={handleOpenRecordPayment}
              onOpenReminder={handleOpenReminder}
              onViewClient={handleViewClient}
              pgList={pgList}
              globalSearch={globalSearch}
              initialPG={selectedPG}
              initialFilterType={clientFilter.filterType}
              initialDueDate={clientFilter.dueDate}
              initialFilterLabel={clientFilter.label}
              onSelectPG={(pgId) => setSelectedPG(pgId)}
              currentUser={currentUser}
              refreshToken={refreshToken}
              onClearGlobalSearch={() => setGlobalSearch('')}
            />
          )}

          {/* Payment Groups Tab */}
          {activeTab === 'pgs' && (
            <PGsView
              onOpenAddPG={() => {
                setSelectedPGToEdit(null);
                setIsAddPGOpen(true);
              }}
              onEditPG={(pg) => {
                setSelectedPGToEdit(pg);
                setIsAddPGOpen(true);
              }}
              onFilterDashboard={(pgId) => {
                setSelectedPG(pgId);
                setActiveTab('dashboard');
              }}
              onViewClients={(pgId) => {
                setSelectedPG(pgId);
                const pgObj = pgList.find((p) => p.id === pgId);
                setClientFilter({
                  filterType: 'ALL',
                  label: pgObj ? `Branch: ${pgObj.name}` : 'All Statuses',
                });
                setActiveTab('clients');
              }}
              selectedPG={selectedPG}
              onSelectPG={(pgId) => setSelectedPG(pgId)}
              currentUser={currentUser}
              refreshToken={refreshToken}
            />
          )}

          {/* Invoices Tab */}
          {activeTab === 'invoices' && (
            <InvoicesView
              onPrintInvoice={handlePrintInvoice}
              onOpenRecordPayment={handleOpenRecordPayment}
              pgList={pgList}
              refreshToken={refreshToken}
            />
          )}

          {/* Payments Tab */}
          {activeTab === 'payments' && (
            <PaymentsView
              onOpenRecordPayment={() => handleOpenRecordPayment()}
              pgList={pgList}
              refreshToken={refreshToken}
            />
          )}

          {/* Reminders Tab */}
          {activeTab === 'reminders' && (
            <RemindersView
              onOpenReminderModal={handleOpenReminder}
              onOpenRecordPayment={handleOpenRecordPayment}
              pgList={pgList}
              refreshToken={refreshToken}
            />
          )}

          {/* Reports Tab */}
          {activeTab === 'reports' && (
            <ReportsView pgList={pgList} />
          )}

          {/* Customize & Settings Tab */}
          {activeTab === 'customize' && (
            <CustomizeView
              onOpenAddPG={() => {
                setSelectedPGToEdit(null);
                setIsAddPGOpen(true);
              }}
              onRefreshGlobalData={() => {
                fetchDashboardStats();
                fetchPGs();
                fetchPlans();
                fetchClientsForOptions();
              }}
              currentUser={currentUser}
              refreshToken={refreshToken}
            />
          )}

          {/* Backup Tab */}
          {activeTab === 'backup' && (
            <BackupView currentUser={currentUser} />
          )}

          </div>
        </main>
      </div>

      {/* Global Interactive Modals */}
      <RecordPaymentModal
        isOpen={isRecordPaymentOpen}
        onClose={() => {
          setIsRecordPaymentOpen(false);
          setPaymentPreselectedClient(null);
        }}
        preselectedClient={paymentPreselectedClient}
        clientsList={allClientsList}
        onPaymentSuccess={handlePaymentSuccess}
        currentUser={currentUser}
      />

      <AddClientModal
        isOpen={isAddClientOpen}
        onClose={() => setIsAddClientOpen(false)}
        pgList={pgList}
        planList={planList}
        onClientCreated={() => {
          fetchDashboardStats();
          fetchClientsForOptions();
          fetchPGs();
          bumpRefresh();
        }}
      />

      <ClientDetailsModal
        isOpen={isClientDetailsOpen}
        onClose={() => {
          setIsClientDetailsOpen(false);
          setSelectedClientId(null);
        }}
        clientId={selectedClientId}
        onOpenPayment={handleOpenRecordPayment}
        onOpenReminder={handleOpenReminder}
        onPrintInvoice={handlePrintInvoice}
        currentUser={currentUser}
        onClientStatusChanged={() => {
          fetchDashboardStats();
          fetchClientsForOptions();
          bumpRefresh();
        }}
      />

      <PrintInvoiceModal
        isOpen={isPrintInvoiceOpen}
        onClose={() => {
          setIsPrintInvoiceOpen(false);
          setSelectedInvoiceId(null);
        }}
        invoiceId={selectedInvoiceId}
      />

      <ReminderModal
        isOpen={isReminderOpen}
        onClose={() => {
          setIsReminderOpen(false);
          setReminderClient(null);
        }}
        client={reminderClient}
        initialType={reminderType}
        onReminderLogged={() => {
          fetchDashboardStats();
          bumpRefresh();
        }}
      />

      <PGModal
        isOpen={isAddPGOpen}
        onClose={() => {
          setIsAddPGOpen(false);
          setSelectedPGToEdit(null);
        }}
        pgToEdit={selectedPGToEdit}
        onSuccess={() => {
          fetchPGs();
          fetchDashboardStats();
          bumpRefresh();
        }}
      />
    </div>
  );
}
