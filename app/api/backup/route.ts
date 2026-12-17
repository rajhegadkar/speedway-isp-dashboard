import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { getDb, reseedDatabase } from '@/lib/db';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// GET /api/backup - Export full database dump
export async function GET(request: Request) {
  const auth = requireAuth(request, { admin: true });
  if (auth instanceof NextResponse) return auth;

  try {
    const db = getDb();

    const data = {
      backupTimestamp: new Date().toISOString(),
      ispName: 'Speedway Broadband Services',
      version: '1.1.0',
      tables: {
        payment_groups: db.prepare('SELECT * FROM payment_groups').all(),
        internet_plans: db.prepare('SELECT * FROM internet_plans').all(),
        customers: db.prepare('SELECT * FROM customers').all(),
        invoices: db.prepare('SELECT * FROM invoices').all(),
        payments: db.prepare('SELECT * FROM payments').all(),
        expenses: db.prepare('SELECT * FROM expenses').all(),
        reminders: db.prepare('SELECT * FROM reminders').all(),
        system_settings: db.prepare('SELECT * FROM system_settings').all(),
        audit_logs: db.prepare('SELECT * FROM audit_logs').all(),
      }
    };

    return new Response(JSON.stringify(data, null, 2), {
      headers: {
        'Content-Type': 'application/json',
        'Content-Disposition': `attachment; filename="Speedway_Broadband_Backup_${new Date().toISOString().split('T')[0]}.json"`,
      },
    });
  } catch (error: any) {
    console.error('Error generating backup:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

// POST /api/backup - Reset or restore sample data
export async function POST(request: Request) {
  const auth = requireAuth(request, { admin: true });
  if (auth instanceof NextResponse) return auth;

  try {
    const body = await request.json();
    const { action } = body;
    const db = getDb();

    if (action === 'reset_demo') {
      if (process.env.SEED_DEMO_DATA === 'false' || process.env.ALLOW_DEMO_RESET === 'false') {
        return NextResponse.json({ success: false, error: 'Demo reset is disabled on this server' }, { status: 403 });
      }
      reseedDatabase(db);
      return NextResponse.json({ 
        success: true, 
        message: 'Database re-seeded successfully with default demonstration data and staff accounts' 
      });
    }

    return NextResponse.json({ success: false, error: 'Unsupported backup action' }, { status: 400 });
  } catch (error: any) {
    console.error('Error processing backup action:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
