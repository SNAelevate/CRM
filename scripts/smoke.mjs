/**
 * End-to-end smoke test: cold-starts the API against a fresh database and
 * checks the paths a broken build would take down. Assertions are behavioural,
 * not snapshot-based — the seed is randomised, so this checks that the system
 * does the right things, never that it produces particular numbers.
 *
 * Run it against an already-running server:  node scripts/smoke.mjs
 * CI starts the server first; see .github/workflows/ci.yml.
 */
const BASE = process.env.SMOKE_BASE ?? 'http://localhost:4000';

let failures = 0;
const check = (name, ok, detail = '') => {
  console.log(`${ok ? '  ok  ' : '  FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures += 1;
};

/** fetch that carries the session cookie between calls, like a browser would. */
const session = () => {
  let cookie = '';
  return async (path, init = {}) => {
    const res = await fetch(BASE + path, {
      ...init,
      headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}), ...init.headers },
    });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    const body = res.headers.get('content-type')?.includes('json') ? await res.json() : await res.text();
    return { status: res.status, body };
  };
};

const main = async () => {
  console.log(`smoke: ${BASE}`);

  const health = await session()('/api/health');
  check('health responds', health.status === 200 && health.body.ok === true);

  /* ── staff ─────────────────────────────────────────────────────────────── */
  const staff = session();
  const login = await staff('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'anita.deshpande@smbcorpn.com', password: 'smb2026' }),
  });
  check('staff can sign in', login.status === 200 && login.body.user?.role === 'manager');

  const bad = await session()('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'anita.deshpande@smbcorpn.com', password: 'wrong' }),
  });
  check('a wrong password is rejected', bad.status === 401, `got ${bad.status}`);

  const anon = await session()('/api/leads/board');
  check('the pipeline needs a session', anon.status === 401, `got ${anon.status}`);

  const overview = await staff('/api/analytics/overview');
  check('analytics returns a seeded pipeline',
    overview.status === 200 && overview.body.openDeals > 0 && overview.body.pipelineUsd > 0,
    `${overview.body.openDeals} deals`);

  const board = await staff('/api/leads/board');
  const columns = board.body.columns ?? [];
  check('the board has every stage', board.status === 200 && columns.length >= 6, `${columns.length} columns`);

  const coaching = await staff('/api/leads/coaching');
  const deals = coaching.body.deals ?? coaching.body;
  const scored = deals.filter((d) => d.coaching?.score > 0);
  check('the deal coach scores open deals', scored.length > 0, `${scored.length} scored`);
  check('every score is explained by named factors',
    scored.every((d) => (d.coaching.factors ?? []).length > 0));

  /* ── the guardrails are the product: assert they actually hold ─────────── */
  const priced = await staff('/api/simulate/inbound', {
    method: 'POST', body: JSON.stringify({ scenario: 'whatsapp_price' }),
  });
  const priceReply = (priced.body.messages ?? []).find((m) => m.direction === 'out');
  check('a price enquiry is classified and answered',
    priced.body.classification?.intent === 'price_enquiry' && priceReply?.delivery === 'sent',
    `${priced.body.classification?.intent} / ${priceReply?.delivery}`);

  // A complaint is held by two independent mechanisms — the guardrail and the
  // escalation. Asserting only "it wasn't sent" would still pass with the
  // guardrail deleted, so name the guardrail and check it fired.
  const complaint = await staff('/api/simulate/inbound', {
    method: 'POST', body: JSON.stringify({ scenario: 'whatsapp_complaint' }),
  });
  const complaintReply = (complaint.body.messages ?? []).find((m) => m.direction === 'out');
  check('a complaint is NOT auto-answered',
    complaint.body.classification?.intent === 'complaint' && complaintReply?.delivery !== 'sent',
    `delivery=${complaintReply?.delivery}`);
  check('a complaint raises a ticket and escalates',
    (complaint.body.runs ?? []).some((r) => r.outcome === 'escalated'));

  const cDraft = (await staff(`/api/leads/${complaint.body.id}/draft`, { method: 'POST', body: '{}' })).body.draft;
  const cFired = (cDraft?.guardrails ?? []).filter((g) => g.triggered).map((g) => g.id);
  check('the complaint guardrail itself fires',
    cDraft?.autoSend === false && cFired.includes('complaint_to_qa'), cFired.join(', ') || 'none fired');

  const tender = await staff('/api/simulate/inbound', {
    method: 'POST', body: JSON.stringify({ scenario: 'email_tender' }),
  });
  const tenderReply = (tender.body.messages ?? []).find((m) => m.direction === 'out');
  check('a tender is NOT auto-answered',
    tender.body.classification?.intent === 'tender' && tenderReply?.delivery !== 'sent',
    `delivery=${tenderReply?.delivery}`);

  const tDraft = (await staff(`/api/leads/${tender.body.id}/draft`, { method: 'POST', body: '{}' })).body.draft;
  const tFired = (tDraft?.guardrails ?? []).filter((g) => g.triggered).map((g) => g.id);
  check('the tender guardrail itself fires',
    tDraft?.autoSend === false && tFired.includes('tender_to_human'), tFired.join(', ') || 'none fired');

  check('skipped rules are recorded, not just executed ones',
    (priced.body.runs ?? []).some((r) => r.outcome === 'skipped'));

  /* ── partner portal ────────────────────────────────────────────────────── */
  const partner = session();
  const plogin = await partner('/api/auth/login', {
    method: 'POST', body: JSON.stringify({ email: 'luciana@medisul.com.br', password: 'smb2026' }),
  });
  check('a partner can sign in', plogin.status === 200 && plogin.body.user?.role === 'client');

  const portal = await partner('/api/portal/overview');
  check('the portal returns only that partner’s account',
    portal.status === 200 && typeof portal.body.account?.name === 'string',
    portal.body.account?.name);

  const leak = await partner('/api/leads/board');
  check('a partner CANNOT reach the internal pipeline', leak.status === 403, `got ${leak.status}`);

  console.log(failures ? `\n${failures} check(s) failed` : '\nall checks passed');
  process.exit(failures ? 1 : 0);
};

main().catch((err) => { console.error('smoke run failed:', err); process.exit(1); });
