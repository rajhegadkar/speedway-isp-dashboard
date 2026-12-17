import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import {
  verifyPassword,
  hashPassword,
  isHashedPassword,
  createSessionToken,
  setSessionCookie,
  clearSessionCookie,
  getSession,
  clientKey,
  loginLockedFor,
  recordLoginFailure,
  clearLoginFailures,
  type Role,
} from '@/lib/auth';
import { writeAudit } from '@/lib/ids';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function loadAssignedPGs(db: ReturnType<typeof getDb>, userId: string, fullName: string) {
  try {
    return db.prepare(`
      SELECT id, name, code
      FROM payment_groups
      WHERE collector_user_id = ? OR (collector_name = ? AND collector_name != 'Unassigned')
      ORDER BY name ASC
    `).all(userId, fullName) as Array<{ id: string; name: string; code: string }>;
  } catch (_) {
    return [];
  }
}

function publicUser(db: ReturnType<typeof getDb>, user: any) {
  const assignedPGs = loadAssignedPGs(db, user.id, user.full_name);
  return {
    id: user.id,
    username: user.username,
    name: user.full_name,
    role: user.role,
    phone: user.phone || '',
    assignedPGs,
    defaultPG: assignedPGs[0]?.id || 'ALL',
  };
}

// GET /api/auth — returns the signed-in user (used to restore a session on page load)
export async function GET(request: Request) {
  const session = getSession(request);
  if (!session) {
    return NextResponse.json({ success: false, error: 'Not signed in' }, { status: 401 });
  }
  const db = getDb();
  const user = db.prepare('SELECT id, username, full_name, role, phone, is_active FROM users WHERE id = ?').get(session.id) as any;
  if (!user || !user.is_active) {
    const res = NextResponse.json({ success: false, error: 'Account is no longer active' }, { status: 401 });
    clearSessionCookie(res, request);
    return res;
  }
  return NextResponse.json({ success: true, user: publicUser(db, user) });
}

// POST /api/auth — sign in
export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const username = typeof body.username === 'string' ? body.username.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const remember = body.remember !== false;

    if (!username || !password) {
      return NextResponse.json({ success: false, error: 'Please enter both username and password' }, { status: 400 });
    }

    const key = clientKey(request, username);
    const lockedFor = loginLockedFor(key);
    if (lockedFor > 0) {
      return NextResponse.json(
        { success: false, error: `Too many failed attempts. Try again in ${Math.ceil(lockedFor / 60)} minute(s).` },
        { status: 429 }
      );
    }

    const db = getDb();
    const user = db.prepare(`
      SELECT id, username, password, full_name, role, phone, is_active
      FROM users
      WHERE LOWER(username) = LOWER(?)
    `).get(username) as any;

    // Older builds trimmed passwords before saving, so accept the trimmed form as well.
    const valid = !!user && (verifyPassword(password, user.password) || (password !== password.trim() && verifyPassword(password.trim(), user.password)));

    if (!valid) {
      recordLoginFailure(key);
      return NextResponse.json({ success: false, error: 'Invalid username or password' }, { status: 401 });
    }

    if (!user.is_active) {
      return NextResponse.json({ success: false, error: 'This account has been deactivated. Contact your administrator.' }, { status: 403 });
    }

    clearLoginFailures(key);

    // Upgrade any legacy plaintext password to a hash on successful sign-in.
    if (!isHashedPassword(user.password)) {
      try {
        db.prepare('UPDATE users SET password = ? WHERE id = ?').run(hashPassword(password), user.id);
      } catch (_) {}
    }

    writeAudit(db, user.full_name || user.username, 'LOGIN', 'USER_SESSION', user.id, 'Operator signed in');

    const role: Role = user.role === 'admin' ? 'admin' : 'staff';
    const { token, maxAge } = createSessionToken(
      { id: user.id, username: user.username, name: user.full_name, role },
      remember
    );

    const res = NextResponse.json({ success: true, user: publicUser(db, user) });
    setSessionCookie(res, request, token, maxAge);
    return res;
  } catch (error: any) {
    console.error('Error during login:', error);
    return NextResponse.json({ success: false, error: 'Sign-in failed. Please try again.' }, { status: 500 });
  }
}

// DELETE /api/auth — sign out
export async function DELETE(request: Request) {
  const session = getSession(request);
  if (session) {
    try {
      writeAudit(getDb(), session.name, 'LOGOUT', 'USER_SESSION', session.id, 'Operator signed out');
    } catch (_) {}
  }
  const res = NextResponse.json({ success: true });
  clearSessionCookie(res, request);
  return res;
}
