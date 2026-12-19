import { Router } from 'express';
import { requireAuth } from '../lib/auth.ts';
import { connectionCount, subscribe } from '../lib/events.ts';

export const streamRouter = Router();

/** Server-sent events: the dashboard updates without polling. */
streamRouter.get('/', requireAuth, (req, res) => {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.write(`data: ${JSON.stringify({ type: 'connected', clients: connectionCount() + 1 })}\n\n`);

  const unsubscribe = subscribe(res);
  const keepAlive = setInterval(() => res.write(': ping\n\n'), 25_000);

  req.on('close', () => {
    clearInterval(keepAlive);
    unsubscribe();
  });
});
