import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { getDb, refreshCustomerStatuses } from '@/lib/db';
import { nextSequentialId, writeAudit, money } from '@/lib/ids';
import { getTodayDateString, calculateNextDueDate } from '@/lib/billing-engine';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// GET /api/payments - List payments with filters
export async function GET(request: Request) {
  const auth = requireAuth(request);
  if (auth instanceof NextResponse) return auth;

  try {
    const { searchParams } = new URL(request.url);
    const pgId = searchParams.get('pgId') || 'ALL';
    const method = searchParams.get('method') || 'ALL';
    const customerId = searchParams.get('customerId') || '';
    const query = searchParams.get('q') || '';

    const db = getDb();
    let sql = `
      SELECT 
        p.*,
        c.name as customer_name,
        c.mobile as customer_mobile,
        pg.name as pg_name,
        pg.code as pg_code,
        i.billing_period,
        i.total_amount as invoice_total
      FROM payments p
      JOIN customers c ON p.customer_id = c.id
      JOIN payment_groups pg ON p.pg_id = pg.id
      LEFT JOIN invoices i ON p.invoice_id = i.id
      WHERE 1=1
    `;
    const params: any[] = [];

    if (pgId !== 'ALL') {
      sql += ` AND p.pg_id = ?`;
      params.push(pgId);
    }

    if (method !== 'ALL') {
      sql += ` AND p.payment_method = ?`;
      params.push(method);
    }

    if (customerId) {
      sql += ` AND p.customer_id = ?`;
      params.push(customerId);
    }

    if (query) {
      sql += ` AND (p.id LIKE ? OR p.transaction_ref LIKE ? OR c.name LIKE ? OR c.mobile LIKE ?)`;
      const q = `%${query}%`;
      params.push(q, q, q, q);
    }

    sql += ` ORDER BY p.payment_date DESC, p.created_at DESC`;

    const payments = db.prepare(sql).all(...params) as any[];

    return NextResponse.json({ success: true, count: payments.length, payments });
  } catch (error: any) {
    console.error('Error fetching payments:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

// POST /api/payments - Record Payment with complete billing balance update & due date rollover
export async function POST(request: Request) {
  const auth = requireAuth(request);
  if (auth instanceof NextResponse) return auth;

  try {
    const body = await request.json();
    const { customer_id, invoice_id, payment_date, payment_method, transaction_ref, collected_by, notes } = body;
    const amount = money(body.amount_received);

    if (!customer_id || !(amount > 0)) {
      return NextResponse.json({ success: false, error: 'Customer and a valid payment amount are required' }, { status: 400 });
    }
    if (amount > 10_000_000) {
      return NextResponse.json({ success: false, error: 'Payment amount looks incorrect. Please check the value.' }, { status: 400 });
    }

    const db = getDb();
    const today = getTodayDateString();
    const now = new Date().toISOString();
    const payDate = typeof payment_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(payment_date) ? payment_date : today;
    if (payDate > today) {
      return NextResponse.json({ success: false, error: 'Payment date cannot be in the future' }, { status: 400 });
    }

    const customer = db.prepare(`SELECT * FROM customers WHERE id = ?`).get(customer_id) as any;
    if (!customer) {
      return NextResponse.json({ success: false, error: 'Customer not found' }, { status: 404 });
    }

    // Determine invoice to apply payment (must belong to this customer)
    let targetInvoice: any = null;
    if (invoice_id) {
      targetInvoice = db.prepare(`SELECT * FROM invoices WHERE id = ? AND customer_id = ?`).get(invoice_id, customer_id) as any;
      if (!targetInvoice) {
        return NextResponse.json({ success: false, error: 'Selected invoice does not belong to this customer' }, { status: 400 });
      }
    } else {
      targetInvoice = db.prepare(`
        SELECT * FROM invoices
        WHERE customer_id = ? AND balance_due > 0.005
        ORDER BY due_date ASC, invoice_date ASC LIMIT 1
      `).get(customer_id) as any;
    }

    const collector = (typeof collected_by === 'string' && collected_by.trim()) || auth.name;
    const method = ['Cash', 'UPI', 'Bank Transfer', 'Card', 'Cheque', 'Other'].includes(payment_method) ? payment_method : (payment_method || 'UPI');

    db.exec('BEGIN IMMEDIATE TRANSACTION;');
    try {
      const paymentId = nextSequentialId(db, 'payments', `RCP-${payDate.slice(0, 4)}-`, 4);

      db.prepare(`
        INSERT INTO payments (
          id, invoice_id, customer_id, pg_id, amount_received, payment_date,
          payment_method, transaction_ref, collected_by, notes, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        paymentId,
        targetInvoice?.id || null,
        customer_id,
        customer.pg_id,
        amount,
        payDate,
        method,
        (typeof transaction_ref === 'string' && transaction_ref.trim()) || `TXN-${Date.now().toString().slice(-6)}`,
        collector,
        (typeof notes === 'string' && notes.trim()) || '',
        now
      );

      // Update invoice balance
      let newInvoiceStatus = 'PAID';
      if (targetInvoice) {
        const updatedPaid = money((targetInvoice.amount_paid || 0) + amount);
        const newBalance = Math.max(0, money(targetInvoice.total_amount - updatedPaid));
        newInvoiceStatus = newBalance <= 0 ? 'PAID' : updatedPaid > 0 ? 'PARTIAL' : 'UNPAID';
        db.prepare(`UPDATE invoices SET amount_paid = ?, balance_due = ?, payment_status = ? WHERE id = ?`)
          .run(updatedPaid, newBalance, newInvoiceStatus, targetInvoice.id);
      }

      // Remaining dues for the customer
      const remaining = db.prepare(`
        SELECT COALESCE(SUM(balance_due), 0) as totalBal
        FROM invoices WHERE customer_id = ? AND balance_due > 0.005
      `).get(customer_id) as any;

      let newCustPaymentStatus = 'PAID';
      let nextDueDate = customer.payment_due_date || customer.next_due_date || today;

      if (money(remaining?.totalBal) > 0) {
        newCustPaymentStatus = 'PARTIAL';
      } else {
        // Fully paid: advance the due date by exactly one billing cycle, keeping the anchor day.
        nextDueDate = calculateNextDueDate(nextDueDate, customer.billing_cycle, customer.custom_cycle_days);
      }

      let newConnectionStatus = customer.connection_status;
      if (['SUSPENDED', 'PAYMENT_DUE', 'OVERDUE'].includes(customer.connection_status)) {
        newConnectionStatus = 'ACTIVE';
      }

      db.prepare(`
        UPDATE customers SET
          payment_status = ?, connection_status = ?, last_payment_date = ?,
          next_due_date = ?, payment_due_date = ?, updated_at = ?
        WHERE id = ?
      `).run(newCustPaymentStatus, newConnectionStatus, payDate, nextDueDate, nextDueDate, now, customer_id);

      db.exec('COMMIT;');

      writeAudit(
        db,
        auth.name,
        'PAYMENT_RECORDED',
        'PAYMENT',
        paymentId,
        `Recorded ₹${amount} via ${method} for ${customer.name} (${customer_id}), collected by ${collector}. Invoice: ${targetInvoice?.id || 'Advance/Direct'}. Next due: ${nextDueDate}`
      );
      refreshCustomerStatuses(db, true);

      return NextResponse.json({
        success: true,
        message: `Payment of ₹${amount} recorded successfully. Receipt #${paymentId}`,
        paymentId,
        invoiceId: targetInvoice?.id,
        invoiceStatus: newInvoiceStatus,
        nextDueDate,
      });
    } catch (err: any) {
      try { db.exec('ROLLBACK;'); } catch (_) {}
      throw err;
    }
  } catch (error: any) {
    console.error('Error recording payment:', error);
    return NextResponse.json({ success: false, error: error.message || 'Failed to record payment' }, { status: 500 });
  }
}
