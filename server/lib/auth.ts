import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { get } from '../db/index.ts';

const SECRET = process.env.AUTH_SECRET || 'smb-connect-dev-secret-do-not-use-in-production';
const COOKIE = 'smb_session';
const TTL_HOURS = 12;

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: 'admin' | 'manager' | 'agent' | 'client';
  title?: string | null;
  initials?: string | null;
  account_id?: string | null;
  territory?: string | null;
}

/* ── password hashing ─────────────────────────────────────────────────────── */

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const key = scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${key}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [scheme, salt, key] = stored.split('$');
  if (scheme !== 'scrypt' || !salt || !key) return false;
  const candidate = scryptSync(password, salt, 64);
  const expected = Buffer.from(key, 'hex');
  return candidate.length === expected.length && timingSafeEqual(candidate, expected);
}

/* ── stateless session tokens (HMAC-SHA256, JWT-shaped) ───────────────────── */

const b64 = (buf: Buffer | string) =>
  Buffer.from(buf).toString('base64url');

function sign(payload: object): string {
  const head = b64(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = b64(JSON.stringify(payload));
  const mac = createHmac('sha256', SECRET).update(`${head}.${body}`).digest('base64url');
  return `${head}.${body}.${mac}`;
}

function verify<T>(token: string): T | null {
  const [head, body, mac] = token.split('.');
  if (!head || !body || !mac) return null;
  const expected = createHmac('sha256', SECRET).update(`${head}.${body}`).digest('base64url');
  const a = Buffer.from(mac);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString());
    if (parsed.exp && Date.now() > parsed.exp) return null;
    return parsed as T;
  } catch {
    return null;
  }
}

export function issueSession(res: Response, user: SessionUser): string {
  const token = sign({ sub: user.id, role: user.role, exp: Date.now() + TTL_HOURS * 3_600_000 });
  res.cookie(COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: TTL_HOURS * 3_600_000,
    path: '/',
  });
  return token;
}

export function clearSession(res: Response): void {
  res.clearCookie(COOKIE, { path: '/' });
}

function readCookie(req: Request, name: string): string | undefined {
  const header = req.headers.cookie;
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return undefined;
}

export function currentUser(req: Request): SessionUser | null {
  const token = readCookie(req, COOKIE) ?? req.headers.authorization?.replace(/^Bearer /, '');
  if (!token) return null;
  const claims = verify<{ sub: string }>(token);
  if (!claims?.sub) return null;
  const user = get<SessionUser & { active: number }>(
    `SELECT id, email, name, role, title, initials, account_id, territory, active
       FROM users WHERE id = ?`,
    claims.sub,
  );
  if (!user || !user.active) return null;
  const { active: _drop, ...rest } = user;
  return rest;
}

/* ── guards ───────────────────────────────────────────────────────────────── */

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: SessionUser;
    }
  }
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const user = currentUser(req);
  if (!user) {
    res.status(401).json({ error: 'Not authenticated' });
    return;
  }
  req.user = user;
  next();
}

/** Staff-only routes: the client portal must never read the internal pipeline. */
export function requireStaff(req: Request, res: Response, next: NextFunction): void {
  requireAuth(req, res, () => {
    if (req.user!.role === 'client') {
      res.status(403).json({ error: 'This workspace is restricted to SMB staff accounts' });
      return;
    }
    next();
  });
}

export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  requireAuth(req, res, () => {
    if (!['admin', 'manager'].includes(req.user!.role)) {
      res.status(403).json({ error: 'Administrator access required' });
      return;
    }
    next();
  });
}
