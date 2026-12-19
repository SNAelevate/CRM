import express from 'express';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { get, migrate } from './db/index.ts';
import { seed } from './db/seed.ts';
import { authRouter } from './routes/auth.ts';
import { metaRouter } from './routes/meta.ts';
import { leadsRouter } from './routes/leads.ts';
import { analyticsRouter } from './routes/analytics.ts';
import { workspaceRouter } from './routes/workspace.ts';
import { portalRouter } from './routes/portal.ts';
import { simulateRouter } from './routes/simulate.ts';
import { streamRouter } from './routes/stream.ts';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT ?? 4000);

/* ── bootstrap ────────────────────────────────────────────────────────────── */

migrate();
const seeded = get<{ n: number }>('SELECT COUNT(*) n FROM users')?.n ?? 0;
if (!seeded) {
  console.log('→ empty database, loading demo dataset…');
  seed();
}

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));

/* Minimal cookie writer so we do not pull in cookie-parser. */
app.use((_req, res, next) => {
  res.cookie = function cookie(name: string, value: string, opts: Record<string, any> = {}) {
    const parts = [`${name}=${encodeURIComponent(value)}`, `Path=${opts.path ?? '/'}`];
    if (opts.maxAge) parts.push(`Max-Age=${Math.floor(opts.maxAge / 1000)}`);
    if (opts.httpOnly) parts.push('HttpOnly');
    if (opts.secure) parts.push('Secure');
    parts.push(`SameSite=${opts.sameSite === 'lax' ? 'Lax' : opts.sameSite ?? 'Lax'}`);
    const existing = res.getHeader('Set-Cookie');
    const header = Array.isArray(existing) ? [...existing, parts.join('; ')] : existing ? [String(existing), parts.join('; ')] : [parts.join('; ')];
    res.setHeader('Set-Cookie', header);
    return res as never;
  } as never;
  res.clearCookie = function clearCookie(name: string, opts: Record<string, any> = {}) {
    res.setHeader('Set-Cookie', `${name}=; Path=${opts.path ?? '/'}; Max-Age=0; HttpOnly; SameSite=Lax`);
    return res as never;
  } as never;
  next();
});

/* ── API ──────────────────────────────────────────────────────────────────── */

app.get('/api/health', (_req, res) => res.json({ ok: true, service: 'smb-connect', time: new Date().toISOString() }));
app.use('/api/auth', authRouter);
app.use('/api/meta', metaRouter);
app.use('/api/leads', leadsRouter);
app.use('/api/analytics', analyticsRouter);
app.use('/api/workspace', workspaceRouter);
app.use('/api/portal', portalRouter);
app.use('/api/simulate', simulateRouter);
app.use('/api/stream', streamRouter);

app.use('/api', (_req, res) => res.status(404).json({ error: 'Unknown endpoint' }));

/* ── static build (production) ────────────────────────────────────────────── */

const distDir = resolve(__dirname, '../dist');
if (existsSync(distDir)) {
  app.use(express.static(distDir, { index: false, maxAge: '1h' }));
  app.use((_req, res) => res.sendFile(resolve(distDir, 'index.html')));
} else {
  app.use((_req, res) =>
    res
      .status(200)
      .type('html')
      .send('<pre style="font:14px ui-monospace,monospace;padding:24px">SMB Connect API is running on this port.\n\nIn development the interface is served by Vite on http://localhost:5173\nRun `npm run build` to serve the built interface from this port.</pre>'),
  );
}

/* ── error handler ────────────────────────────────────────────────────────── */

app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('[smb-connect]', err);
  res.status(500).json({ error: 'Something went wrong on the server' });
});

app.listen(PORT, () => {
  console.log(`\n  SMB Connect API  ·  http://localhost:${PORT}`);
  console.log(`  AI reply mode    ·  ${process.env.ANTHROPIC_API_KEY && process.env.AI_MODE === 'claude' ? `claude (${process.env.AI_MODEL ?? 'claude-sonnet-5-5'})` : 'built-in deterministic engine'}`);
  console.log(`  Interface        ·  ${existsSync(distDir) ? `http://localhost:${PORT}` : 'http://localhost:5173 (vite dev)'}\n`);
});
