// Server-side authentication helpers: password hashing, signed session cookies
// and per-route access guards. Node runtime only (uses node:crypto).
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { NextResponse } from 'next/server';

export const SESSION_COOKIE = 'speedway_session';
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days ("remember this device")
const SHORT_SESSION_TTL_SECONDS = 60 * 60 * 12; // 12 hours

export type Role = 'admin' | 'staff';

export interface SessionUser {
  id: string;
  username: string;
  name: string;
  role: Role;
}

interface SessionPayload extends SessionUser {
  exp: number; // unix seconds
}

export { hashPassword, verifyPassword, isHashedPassword } from './password';

/* ------------------------------------------------------------------ */
/* Session signing                                                     */
/* ------------------------------------------------------------------ */

let cachedSecret: Buffer | null = null;

function getSecret(): Buffer {
  if (cachedSecret) return cachedSecret;
  const fromEnv = process.env.SESSION_SECRET;
  if (fromEnv && fromEnv.length >= 16) {
    cachedSecret = Buffer.from(fromEnv);
    return cachedSecret;
  }
  // Fall back to a random secret persisted next to the database so sessions survive restarts.
  const dir = path.join(process.cwd(), 'data');
  const file = path.join(dir, '.session-secret');
  try {
    if (fs.existsSync(file)) {
      const existing = fs.readFileSync(file, 'utf8').trim();
      if (existing.length >= 32) {
        cachedSecret = Buffer.from(existing);
        return cachedSecret;
      }
    }
    fs.mkdirSync(dir, { recursive: true });
    const generated = crypto.randomBytes(48).toString('base64url');
    fs.writeFileSync(file, generated, { mode: 0o600 });
    cachedSecret = Buffer.from(generated);
  } catch {
    // Read-only filesystem: use a per-process secret (sessions reset on restart).
    cachedSecret = crypto.randomBytes(48);
  }
  return cachedSecret;
}

function sign(data: string): string {
  return crypto.createHmac('sha256', getSecret()).update(data).digest('base64url');
}

export function createSessionToken(user: SessionUser, remember: boolean): { token: string; maxAge: number } {
  const maxAge = remember ? SESSION_TTL_SECONDS : SHORT_SESSION_TTL_SECONDS;
  const payload: SessionPayload = { ...user, exp: Math.floor(Date.now() / 1000) + maxAge };
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return { token: `${body}.${sign(body)}`, maxAge };
}

export function readSessionToken(token: string | undefined | null): SessionUser | null {
  if (!token) return null;
  const [body, sig] = token.split('.');
  if (!body || !sig) return null;
  const expected = sign(body);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as SessionPayload;
    if (!payload.exp || payload.exp < Math.floor(Date.now() / 1000)) return null;
    return { id: payload.id, username: payload.username, name: payload.name, role: payload.role };
  } catch {
    return null;
  }
}

function readCookie(request: Request, name: string): string | null {
  const header = request.headers.get('cookie');
  if (!header) return null;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    if (part.slice(0, idx).trim() === name) return decodeURIComponent(part.slice(idx + 1).trim());
  }
  return null;
}

export function getSession(request: Request): SessionUser | null {
  return readSessionToken(readCookie(request, SESSION_COOKIE));
}

function isSecureRequest(request: Request): boolean {
  const proto = request.headers.get('x-forwarded-proto');
  if (proto) return proto.split(',')[0].trim() === 'https';
  return new URL(request.url).protocol === 'https:';
}

export function setSessionCookie(res: NextResponse, request: Request, token: string, maxAge: number) {
  res.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isSecureRequest(request),
    path: '/',
    maxAge,
  });
}

export function clearSessionCookie(res: NextResponse, request: Request) {
  res.cookies.set(SESSION_COOKIE, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: isSecureRequest(request),
    path: '/',
    maxAge: 0,
  });
}

/* ------------------------------------------------------------------ */
/* Route guards                                                        */
/* ------------------------------------------------------------------ */

/**
 * Returns the signed-in user, or a ready-made 401/403 response.
 * Usage: const auth = requireAuth(request, { admin: true }); if (auth instanceof NextResponse) return auth;
 */
export function requireAuth(request: Request, opts: { admin?: boolean } = {}): SessionUser | NextResponse {
  const user = getSession(request);
  if (!user) {
    return NextResponse.json({ success: false, error: 'Your session has expired. Please sign in again.' }, { status: 401 });
  }
  if (opts.admin && user.role !== 'admin') {
    return NextResponse.json({ success: false, error: 'Only administrators can perform this action.' }, { status: 403 });
  }
  return user;
}

/* ------------------------------------------------------------------ */
/* Login throttling (in-memory, per client IP + username)              */
/* ------------------------------------------------------------------ */

const attempts = new Map<string, { count: number; first: number; lockedUntil: number }>();
const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 8;
const LOCK_MS = 10 * 60 * 1000;

export function clientKey(request: Request, username: string): string {
  const ip = (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() || request.headers.get('x-real-ip') || 'local';
  return `${ip}|${username.toLowerCase()}`;
}

export function loginLockedFor(key: string): number {
  const entry = attempts.get(key);
  if (!entry) return 0;
  const now = Date.now();
  if (entry.lockedUntil > now) return Math.ceil((entry.lockedUntil - now) / 1000);
  return 0;
}

export function recordLoginFailure(key: string) {
  const now = Date.now();
  const entry = attempts.get(key);
  if (!entry || now - entry.first > WINDOW_MS) {
    attempts.set(key, { count: 1, first: now, lockedUntil: 0 });
    return;
  }
  entry.count += 1;
  if (entry.count >= MAX_ATTEMPTS) {
    entry.lockedUntil = now + LOCK_MS;
    entry.count = 0;
    entry.first = now;
  }
}

export function clearLoginFailures(key: string) {
  attempts.delete(key);
}
