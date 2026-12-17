import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { getTodayDateString, classifyDue, shiftMonth, formatMonthLabel } from '@/lib/billing-engine';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: Request) {
  const auth = requireAuth(request);
  if (auth instanceof NextResponse) return auth;

  try {
    const { searchParams } = new URL(request.url);
    const pgFilter = searchParams.get('pgId') || 'ALL';

    const db = getDb();
    const today = getTodayDateString();
    const currentYearMonth = today.substring(0, 7); // e.g. "2026-10"

    // Base condition for PG filtering
    const pgConditionCust = pgFilter !== 'ALL' ? 'AND c.pg_id = ?' : '';
    const pgConditionInv = pgFilter !== 'ALL' ? 'AND i.pg_id = ?' : '';
    const pgConditionPay = pgFilter !== 'ALL' ? 'AND p.pg_id = ?' : '';

    const custParams = pgFilter !== 'ALL' ? [pgFilter] : [];
    const invParams = pgFilter !== 'ALL' ? [pgFilter] : [];
    const payParams = pgFilter !== 'ALL' ? [pgFilter] : [];

    // 1. Clients Metrics
    const allClients = db.prepare(`
      SELECT c.*, pg.name as pg_name, pl.name as plan_name, pl.speed_mbps
      FROM customers c
      JOIN payment_groups pg ON c.pg_id = pg.id
      JOIN internet_plans pl ON c.plan_id = pl.id
      WHERE 1=1 ${pgConditionCust}
      ORDER BY c.next_due_date ASC
    `).all(...custParams) as any[];

    let totalActiveClients = 0;
    let totalInactiveClients = 0;
    let totalSuspendedClients = 0;
    let totalDueTodayClients = 0;
    let totalOverdueClients = 0;
    let totalPaidClientsThisMonth = 0;
    let totalUnpaidClients = 0;
    let clientsExpiringSoon = 0;
    let plansExpiringToday = 0;

    const overdue1to7: any[] = [];
    const overdue8to15: any[] = [];
    const overdue15Plus: any[] = [];
    const dueTodayList: any[] = [];
    const upcomingList: any[] = [];

    for (const c of allClients) {
      if (c.connection_status === 'ACTIVE') totalActiveClients++;
      if (c.connection_status === 'INACTIVE' || c.connection_status === 'DISCONNECTED') totalInactiveClients++;
      if (c.connection_status === 'SUSPENDED') totalSuspendedClients++;

      if (c.payment_status === 'PAID') {
        totalPaidClientsThisMonth++;
      } else {
        totalUnpaidClients++;
      }

      const { bucket, daysDiff: diff } = classifyDue(c.payment_status, c.payment_due_date, today);

      if (bucket === 'DUE_TODAY') {
        totalDueTodayClients++;
        dueTodayList.push({ ...c, daysOverdue: 0, daysDiff: 0 });
      } else if (bucket === 'DUE_SOON') {
        clientsExpiringSoon++;
        upcomingList.push({ ...c, daysOverdue: 0, daysDiff: diff });
      } else if (bucket === 'OVERDUE') {
        totalOverdueClients++;
        const absDiff = Math.abs(diff);
        const row = { ...c, daysOverdue: absDiff, daysDiff: diff };
        if (absDiff <= 7) overdue1to7.push(row);
        else if (absDiff <= 15) overdue8to15.push(row);
        else overdue15Plus.push(row);
      }

      // Plans expiring today (due today or billing start anniversary)
      if (diff === 0) {
        plansExpiringToday++;
      }
    }

    // 2. Financial Metrics from Invoices & Payments
    // Total monthly billing amount (invoices generated this month)
    const monthlyBillingQuery = db.prepare(`
      SELECT COALESCE(SUM(total_amount), 0) as totalBilled
      FROM invoices i
      WHERE i.invoice_date LIKE ? ${pgConditionInv}
    `).get(`${currentYearMonth}%`, ...invParams) as any;
    const totalMonthlyBillingAmount = monthlyBillingQuery?.totalBilled || 0;

    // Total collected this month
    const monthlyCollectionQuery = db.prepare(`
      SELECT COALESCE(SUM(amount_received), 0) as totalCollected
      FROM payments p
      WHERE p.payment_date LIKE ? ${pgConditionPay}
    `).get(`${currentYearMonth}%`, ...payParams) as any;
    const totalAmountCollectedThisMonth = monthlyCollectionQuery?.totalCollected || 0;

    // Total Outstanding Amount (from all unpaid or partial invoices)
    const outstandingQuery = db.prepare(`
      SELECT COALESCE(SUM(balance_due), 0) as totalOutstanding
      FROM invoices i
      WHERE i.balance_due > 0 ${pgConditionInv}
    `).get(...invParams) as any;
    const totalOutstandingAmount = outstandingQuery?.totalOutstanding || 0;

    // 3. PG-wise collection and performance report
    const pgsList = db.prepare(`
      SELECT * FROM payment_groups ORDER BY name ASC
    `).all() as any[];

    const pgCollectionStats = pgsList.map((pg: any) => {
      // Clients count for this PG
      const cStats = db.prepare(`
        SELECT 
          COUNT(*) as totalClients,
          SUM(CASE WHEN connection_status = 'ACTIVE' THEN 1 ELSE 0 END) as activeClients,
          SUM(CASE WHEN payment_status = 'PAID' THEN 1 ELSE 0 END) as paidClients,
          SUM(CASE WHEN payment_status != 'PAID' THEN 1 ELSE 0 END) as unpaidClients
        FROM customers
        WHERE pg_id = ?
      `).get(pg.id) as any;

      // Invoices sum for this PG this month
      const iStats = db.prepare(`
        SELECT 
          COALESCE(SUM(total_amount), 0) as billedAmount,
          COALESCE(SUM(balance_due), 0) as pendingAmount
        FROM invoices
        WHERE pg_id = ? AND invoice_date LIKE ?
      `).get(pg.id, `${currentYearMonth}%`) as any;

      // Payments sum for this PG this month
      const pStats = db.prepare(`
        SELECT COALESCE(SUM(amount_received), 0) as collectedAmount
        FROM payments
        WHERE pg_id = ? AND payment_date LIKE ?
      `).get(pg.id, `${currentYearMonth}%`) as any;

      const billed = iStats?.billedAmount || 0;
      const collected = pStats?.collectedAmount || 0;
      const collectionRate = billed > 0 ? Math.round((collected / billed) * 100) : 0;

      return {
        id: pg.id,
        name: pg.name,
        code: pg.code,
        area_location: pg.area_location,
        collector_name: pg.collector_name,
        collector_phone: pg.collector_phone,
        totalClients: cStats?.totalClients || 0,
        activeClients: cStats?.activeClients || 0,
        paidClients: cStats?.paidClients || 0,
        unpaidClients: cStats?.unpaidClients || 0,
        billedAmount: billed,
        collectedAmount: collected,
        pendingAmount: iStats?.pendingAmount || 0,
        collectionRate,
      };
    });

    // 4. Recent Payment Activity
    const recentPayments = db.prepare(`
      SELECT p.*, c.name as customer_name, c.mobile as customer_mobile, pg.name as pg_name
      FROM payments p
      JOIN customers c ON p.customer_id = c.id
      JOIN payment_groups pg ON p.pg_id = pg.id
      WHERE 1=1 ${pgConditionPay}
      ORDER BY p.created_at DESC, p.payment_date DESC
      LIMIT 8
    `).all(...payParams) as any[];

    // 5. Payment Methods Breakdown
    const paymentMethods = db.prepare(`
      SELECT payment_method, COUNT(*) as count, SUM(amount_received) as total
      FROM payments p
      WHERE 1=1 ${pgConditionPay}
      GROUP BY payment_method
    `).all(...payParams) as any[];

    // 6. 6-Month Collection Trend (real data: invoiced vs collected per month)
    const trendMonths = Array.from({ length: 6 }, (_, i) => shiftMonth(today, 5 - i));
    const billedByMonth = db.prepare(`
      SELECT SUBSTR(i.invoice_date, 1, 7) as ym, COALESCE(SUM(i.total_amount), 0) as total
      FROM invoices i
      WHERE i.invoice_date >= ? ${pgConditionInv}
      GROUP BY ym
    `).all(`${trendMonths[0]}-01`, ...invParams) as Array<{ ym: string; total: number }>;
    const collectedByMonth = db.prepare(`
      SELECT SUBSTR(p.payment_date, 1, 7) as ym, COALESCE(SUM(p.amount_received), 0) as total
      FROM payments p
      WHERE p.payment_date >= ? ${pgConditionPay}
      GROUP BY ym
    `).all(`${trendMonths[0]}-01`, ...payParams) as Array<{ ym: string; total: number }>;
    const monthlyTrend = trendMonths.map((ym) => ({
      month: formatMonthLabel(ym),
      yearMonth: ym,
      billed: Math.round(billedByMonth.find((r) => r.ym === ym)?.total || 0),
      collected: Math.round(collectedByMonth.find((r) => r.ym === ym)?.total || 0),
    }));

    return NextResponse.json({
      success: true,
      today,
      metrics: {
        totalActiveClients,
        totalInactiveClients,
        totalSuspendedClients,
        totalClientsDueToday: totalDueTodayClients,
        totalOverdueClients,
        totalPaidClientsThisMonth,
        totalUnpaidClients,
        totalMonthlyBillingAmount: Math.round(totalMonthlyBillingAmount * 100) / 100,
        totalAmountCollectedThisMonth: Math.round(totalAmountCollectedThisMonth * 100) / 100,
        totalOutstandingAmount: Math.round(totalOutstandingAmount * 100) / 100,
        clientsExpiringSoon,
        plansExpiringToday,
      },
      overdueBuckets: {
        overdue1to7,
        overdue8to15,
        overdue15Plus,
      },
      dueTodayList,
      upcomingList,
      pgCollectionStats,
      recentPayments,
      paymentMethods,
      monthlyTrend,
    });
  } catch (error: any) {
    console.error('Error fetching dashboard stats:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
