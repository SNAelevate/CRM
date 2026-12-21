# SMB Connect — export CRM prototype

A working prototype of an automated export CRM for **SMB Corporation of India**
(IUDs and women's-health devices, Indore — https://www.smbcorpn.com/).

Enquiries arrive from **WhatsApp, email and the website form**, are classified and
answered by an AI agent under explicit guardrails, routed to the right regional desk
against a response clock, scored by a **deal coach** that explains every point it
awards, and tracked through a seven-stage **sales pipeline** to a weighted forecast.
Partners get their own portal; staff get a workspace; everything either side does is
auditable.

> **This is a demonstration build.** Every account, contact, enquiry, order and
> figure in it is synthetic. Product names, certifications and regulatory facts are
> real and taken from SMB's own published material; **MOQ, lead time and indicative
> prices are placeholders** pending the real ERP feed, and are labelled as such in
> the UI.

---

## Running it

```bash
npm install
```

```bash
npm run dev
```

The API starts on `:4000`, the Vite dev server on `:5173` — open
**http://localhost:5173**. The database (`.data/smb-crm.db`) builds and seeds itself
on first run; no external service, API key or network access is required.

For a single-process build, as you would deploy it:

```bash
npm run build && npm start
```

To wipe and rebuild the demo data at any point — useful before a client walkthrough,
since the simulator writes real records:

```bash
npm run seed
```

**Node 22 or newer is required.** Storage is `node:sqlite`, which does not exist in
earlier releases; `engines` in `package.json` enforces it at install time.

### Checks

```bash
npm run typecheck && npm run build
```

```bash
npm run smoke
```

`npm run smoke` needs the API running (`npm start` or `npm run dev`). It cold-starts
through the full stack and asserts the behaviour that matters: sign-in and session
guards, the seeded pipeline, that every coach score carries its factors, that a price
enquiry is answered automatically while **a complaint and a tender are not** — naming
the guardrail that held each one — that skipped automation rules are recorded, and
that a partner login gets `403` on the internal pipeline. CI runs all three on every
push (`.github/workflows/ci.yml`).

### Demo logins

Password for every account: **`smb2026`**

| Login | Who | What they see |
|---|---|---|
| `girish.shah@smbcorpn.com` | Girish R. Shah — CEO | Admin: everything, plus settings and the audit trail |
| `anita.deshpande@smbcorpn.com` | Anita Deshpande — Head of Export Sales | Full pipeline, every desk, forecast roll-up |
| `priya.nair@smbcorpn.com` | Priya Nair — Export Executive, APAC | Agent view, her own territory |
| `kavita.rao@smbcorpn.com` | Dr. Kavita Rao — QA | Service desk and complaints under the QMS |
| `luciana@medisul.com.br` | Medisul Distribuidora, Brazil | **Partner portal** — their enquiries, orders, documents, tickets |
| `d.osei@lagoshealth.ng` | Lagos Health Partners, Nigeria | Partner portal |
| `m.haddad@alrasheedmed.sa` | Al Rasheed Medical, Saudi Arabia | Partner portal |

The sign-in screen has a one-click persona picker, so nobody has to type these.

---

## What to show a client, in order

1. **Dashboard** — the day in one screen: enquiry volume by channel, first-response
   trend, pipeline by stage, weighted forecast, and a ranked "what to do today".
2. **Channel simulator** — press *Send* on a scripted scenario. You watch an enquiry
   arrive, get classified, get routed, start its clock, get scored, and get answered,
   with **every rule that evaluated** listed, including the ones that declined to fire.
   Try *WhatsApp — product complaint*: the agent refuses to auto-reply, raises a QA
   ticket with a CAPA reference and escalates.
3. **Sales pipeline** — drag a deal between stages; each column carries its gross and
   weighted value and its historical conversion rate.
4. Open any deal → **Deal coach**: the win score, every factor that produced it, the
   risks with remedies, the objections the buyer actually raised with talk tracks, and
   the next best action.
5. **Partner portal** — sign in as Medisul in a second window and raise an enquiry.
   It appears in the staff inbox immediately over the live event stream.

---

## Architecture

```
server/
  index.ts            Express app, SPA host, auto-migrate + auto-seed
  db/                 schema.sql · migrations · seed · reseed
  lib/                auth (scrypt + HMAC) · events (SSE) · snapshot · ids · time
  ai/
    knowledge.ts      SMB's real catalogue, approvals and per-market notes
    agent.ts          intent classifier + reply composer + guardrails
    claude.ts         optional live-model adapter (prose only)
    salesAgent.ts     deal coach: scoring, risks, objections, sequences, forecast
  automation/
    engine.ts         rules-as-data evaluator; every run recorded, skips included
  routes/             auth · meta · leads · analytics · workspace · portal · simulate · stream
web/src/
  pages/              Dashboard · Pipeline · DealCoach · Inbox · Tickets · Automations
                      Simulator · Records · Reports · Settings · Portal
  components/         AppShell · DealDrawer · charts · ui · Brand
  lib/                api · auth · stream (SSE) · format · viz · stages
```

**Stack.** Node 22 + TypeScript (strict), Express, React 18, Vite, Tailwind v4,
Recharts. Storage is `node:sqlite`, built into Node 22, so there is no native build
step and no database server. Auth is scrypt password hashing with HMAC-signed
stateless tokens in an httpOnly cookie. Live updates ride a Server-Sent Events
stream. There are no cloud dependencies: the whole thing runs offline.

### The AI, concretely

Two separate things, deliberately:

**The reply agent** classifies an inbound message into one of ten intents, pulls
country, language, quantity and buyer type out of it, and composes a reply from SMB's
real catalogue and approvals. It runs as a deterministic engine by default — no
network, no key, same input gives the same output, which is what makes it
demonstrable and auditable. Setting `AI_MODE=claude` with an `ANTHROPIC_API_KEY`
hands the *prose* to Claude while classification, guardrails and the auto-send
decision stay in code where they can be reviewed.

**The guardrails are the product.** The agent will not give clinical advice, will not
quote a firm price (indicative only, superseded by a signed proforma), will not
answer a complaint — it acknowledges, raises a QMS ticket and escalates to QA — will
not reply to a tender, and will not promise a registration outcome. Each one is named
in the UI when it fires, and a held draft says who it is waiting for.

**The deal coach** scores each open deal against the historical conversion of its
stage, and every point is attributed to a named factor you can read: *existing
customer +6*, *market access in place +7*, *no next step booked −8*, *headroom
scaling −8*. Deals under three days old are not penalised for gaps that are normal at
that age. Scores are reported against the stage benchmark, not absolutely, so a 48 at
proforma reads as "on track" rather than "bad".

### Automations

Rules are stored as data — trigger, conditions, actions as JSON — so routing changes
need no deploy. Nine ship with the demo. Every evaluation is written to
`automation_runs` **including the skips**, because "this rule looked and declined" is
the entry an auditor actually wants.

---

## Hosting the demo

The app is a single Node process: Express serves the API *and* the built
frontend from `dist/`. It needs a host that runs a persistent process — a
static or serverless host cannot run it, because the API would not exist and
the SQLite file would have nowhere to live.

`render.yaml` is a Render Blueprint covering it. One click deploys it:

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/SNAelevate/CRM)

Render reads `render.yaml`, shows you the one service it will create, and you
press **Apply**. Nothing to configure by hand — `AUTH_SECRET` is generated on
first deploy and `NODE_VERSION` is pinned to 22, which `node:sqlite` requires.
The blueprint pins no branch, so the service tracks whichever branch you
deployed from and redeploys when you push to it.

The link above deploys the repository's **default branch**. If you change the
default branch, make sure `render.yaml` and the `tsx` runtime dependency are on
it first, or append `/tree/<branch>` to the `repo` parameter to pick another.

The equivalent by hand, if you would rather not use the blueprint: **New → Web
Service**, pick the repo and branch, then runtime `node`, build command
`npm ci && npm run build`, start command `npm start`, health check path
`/api/health`, and environment variables `NODE_VERSION=22` plus an
`AUTH_SECRET` of your own (`openssl rand -hex 32`).

**On the free plan the data is ephemeral.** The schema migrates and seeds
itself on boot, so the service always comes up with a full demo dataset; it
simply resets whenever Render restarts or redeploys. For a demo that is
usually the behaviour you want — every walkthrough starts from clean data,
and the channel simulator's writes do not accumulate. Free instances also
sleep after about 15 minutes idle and take roughly a minute to wake, so open
the URL before a client call rather than during it.

To keep data between restarts, move to a paid instance type, add a disk, and
point `DB_PATH` at it; the comments at the bottom of `render.yaml` give the
exact block. The app creates whatever directory `DB_PATH` names.

> **Vercel will not work for this app.** A Vite repo with no serverless
> functions deploys as a static site: the frontend loads, every `/api/*` call
> returns the host's 404 page, and signing in fails with a JSON parse error.
> Hosting it there would mean replacing `node:sqlite` with a managed Postgres
> and restructuring the server into functions. `vercel.json` therefore points
> Vercel at `vercel-notice/`, a holding page, so a connected Vercel project
> serves an honest notice instead of a demo that breaks on the first click.

---

## Going live

The demo is wired so the swap is small:

| Demo | Production |
|---|---|
| `POST /api/simulate/inbound` | `POST /api/simulate/webhooks/whatsapp` — already accepts the WhatsApp Business Cloud payload and answers Meta's verification handshake |
| Scripted website form | `POST /api/simulate/webhooks/webform` — point the smbcorpn.com Business Enquiry Form at it |
| — | IMAP poller for `sales@smbcorpn.com`; the intake path is shared, so classification, routing and guardrails are unchanged |
| Outbound replies are stored, not sent | SMTP for email, WhatsApp Cloud API for WhatsApp |
| Seeded products and orders | ERP feed for live MOQ, lead time, pricing and stock |
| `node:sqlite` file | Postgres — the schema is plain SQL with no SQLite-specific types |

Configuration lives in `.env` (see `.env.example`): `PORT`, `AUTH_SECRET`, and
optionally `ANTHROPIC_API_KEY`, `AI_MODEL`, `AI_MODE`.

**Before production:** set a real `AUTH_SECRET`, put the app behind TLS, add rate
limiting on the webhook endpoints, verify the Meta webhook signature, and move the
session secret and any API keys into a managed secret store. Personal data in the CRM
will need a retention policy and the opt-in state on `contacts` honoured on outbound.
