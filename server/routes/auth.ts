import { Router } from 'express';
import { all, get, update } from '../db/index.ts';
import { clearSession, currentUser, issueSession, requireAuth, verifyPassword, type SessionUser } from '../lib/auth.ts';
import { audit } from '../lib/events.ts';
import { iso } from '../lib/time.ts';

export const authRouter = Router();

authRouter.post('/login', (req, res) => {
  const { email, password } = req.body ?? {};
  const row = get<SessionUser & { password_hash: string; active: number }>(
    'SELECT * FROM users WHERE lower(email) = lower(?)',
    String(email ?? ''),
  );
  if (!row || !row.active || !verifyPassword(String(password ?? ''), row.password_hash)) {
    audit({ actor: String(email ?? 'unknown'), action: 'login.failed', ip: req.ip });
    return res.status(401).json({ error: 'Incorrect email address or password' });
  }
  const { password_hash: _p, active: _a, ...user } = row;
  issueSession(res, user);
  update('users', user.id, { last_login_at: iso() });
  audit({ actor: user.name, actor_role: user.role, action: 'login', ip: req.ip });
  res.json({ user });
});

authRouter.post('/logout', (req, res) => {
  const user = currentUser(req);
  if (user) audit({ actor: user.name, actor_role: user.role, action: 'logout', ip: req.ip });
  clearSession(res);
  res.json({ ok: true });
});

authRouter.get('/me', requireAuth, (req, res) => {
  const account = req.user!.account_id
    ? get('SELECT id, name, country, region, tier, registration_status, incoterm, payment_terms FROM accounts WHERE id = ?', req.user!.account_id)
    : null;
  res.json({ user: req.user, account });
});

/** Demo convenience: the sign-in screen lists the personas so a client can explore. */
authRouter.get('/demo-users', (_req, res) => {
  const users = all(
    `SELECT u.name, u.email, u.role, u.title, u.initials, a.name AS account
       FROM users u LEFT JOIN accounts a ON a.id = u.account_id
      WHERE u.active = 1 ORDER BY CASE u.role WHEN 'admin' THEN 0 WHEN 'manager' THEN 1 WHEN 'agent' THEN 2 ELSE 3 END, u.name`,
  );
  res.json({ users, password: 'smb2026' });
});
