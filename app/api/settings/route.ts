import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { uniqueId } from '@/lib/ids';
import { getDb, getSystemSettings, updateSystemSetting } from '@/lib/db';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// GET /api/settings - Fetch all system and company settings
export async function GET(request: Request) {
  const auth = requireAuth(request);
  if (auth instanceof NextResponse) return auth;

  try {
    const settings = getSystemSettings();
    return NextResponse.json({ success: true, settings });
  } catch (error: any) {
    console.error('Error fetching settings:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

// POST /api/settings - Update system settings
export async function POST(request: Request) {
  const auth = requireAuth(request, { admin: true });
  if (auth instanceof NextResponse) return auth;

  try {
    const body = await request.json();
    const db = getDb();
    const now = new Date().toISOString();

    const changed: string[] = [];
    for (const [key, value] of Object.entries(body || {})) {
      if (!/^[a-z0-9_]{2,64}$/.test(key)) continue;
      if (typeof value === 'string' || typeof value === 'number') {
        updateSystemSetting(key, String(value).slice(0, 2000), db);
        changed.push(key);
      }
    }

    // Audit log
    db.prepare(`
      INSERT INTO audit_logs (id, user_name, action, entity_type, entity_id, details, created_at)
      VALUES (?, ?, 'SETTINGS_UPDATED', 'SETTINGS', 'SYSTEM_SETTINGS', ?, ?)
    `).run(
      uniqueId('AUD'), auth.name,
      `Updated system settings: ${changed.join(', ')}`,
      now
    );

    const updatedSettings = getSystemSettings(db);
    return NextResponse.json({
      success: true,
      message: 'Settings updated successfully',
      settings: updatedSettings,
    });
  } catch (error: any) {
    console.error('Error updating settings:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
