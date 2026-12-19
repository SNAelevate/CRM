# The sales pipeline and the AI sales agent

How the closing engine is built, why it is built this way, and what it would take to
put it in front of SMB's real export desk.

---

## 1. The pipeline is a definition, not a set of columns

Everything — the board, the coach, the forecast, the drawer, the reports — reads one
array, `STAGES` in `server/ai/salesAgent.ts`:

| Stage | Converts | Benchmark | Exits when |
|---|---|---|---|
| Enquiry received | 5% | 1 day | Requirement, market and buyer type confirmed |
| Qualified | 20% | 7 days | Volume, destination port and decision-maker identified |
| Samples with buyer | 35% | 21 days | Sample evaluation feedback received |
| Proforma issued | 50% | 14 days | Buyer has accepted commercial terms in writing |
| Registration / tender | 65% | 60 days | Market access secured or bid submitted |
| Final negotiation | 80% | 10 days | Price, Incoterm and payment terms agreed |
| Closed — won / lost | — | — | PO received, or the loss reason recorded |

Three things fall out of holding it in one place:

- **Nothing can disagree.** The board header, the drawer chip and the coach summary
  all call the same stage "Proforma", because they all ask the same object.
- **Forecasting is free.** Weighted value is `value × probability`, so the forecast is
  a property of the pipeline rather than a separate spreadsheet.
- **"Stalled" is defined, not felt.** A deal is stalled at 1.75× its stage benchmark.
  Sixty days in Registration is normal; sixty days in Negotiation is a fire.

The stages are modelled on how an export medical-device deal actually moves —
registration and tender get a stage of their own because in most of SMB's markets
they are the long pole, not an afterthought.

---

## 2. The AI sales agent is three jobs, kept apart

Calling one thing "the AI" hides where the judgement lives. There are three.

### a. The reply agent — handles the first contact

Classifies intent, extracts country, quantity, language and buyer type, composes a
reply from the real catalogue, and decides whether it may send. Deterministic by
default. **The guardrails are the point**: no clinical advice, no firm price, no
answering complaints or tenders, no promising a registration outcome. Each one is
named in the UI when it fires.

### b. The deal coach — carries the deal between stages

For each open deal it produces:

- **A win score,** and every point attributed to a factor a human can argue with.
  Nothing is "the model thinks". *Existing customer +6. Market access in place +7.
  No next step booked −8.*
- **Risks with remedies** — single-threaded, registration gap, stalled, SLA breached,
  below MOQ, competitor in the deal. Each carries what to do about it.
- **Objections the buyer actually raised,** quoted from the thread, matched against a
  library of seven, each with a response strategy and SMB's own proof points.
- **One next best action,** with impact and effort, so a desk of four executives has
  a ranked list rather than twenty-five open tabs.

Two calibration decisions worth keeping:

- **Young deals are not punished for being young.** A two-day-old enquiry with no
  mapped decision-maker is normal, not a red flag. Below three days those penalties
  are zeroed and the risk wording changes to "not yet identified".
- **Scores are relative to the stage.** 48/100 at proforma against a 50 benchmark is
  *on track*. Shown absolutely it would read as a failing deal, and the number would
  be ignored within a week.

### c. The automation engine — does the work nobody should do by hand

Assign, set the clock, score, draft, ticket, escalate, enrol in a sequence, tag,
notify. Rules are data, so the export head changes routing without a deploy.

---

## 3. Development order, if this becomes the real system

The prototype is the proof. This is the order I would build the production system in,
each phase shippable on its own.

**Phase 1 — Intake and system of record (3–4 weeks).**
Real WhatsApp Cloud API and IMAP connections, the website form pointed at the
webhook, Postgres, SSO for staff. Ship with *zero* automation: just capture every
enquiry in one place with an owner and a clock. This alone is most of the value, and
it builds the message corpus the later phases need. Success: no enquiry lands
anywhere but the CRM.

**Phase 2 — Routing and SLA (2 weeks).**
Territory routing, load balancing, the response clock, escalation. Still no AI
replies. Success: median first response under an hour, and nobody asking "who has
this one?".

**Phase 3 — The reply agent, on a leash (3 weeks).**
Launch with **auto-send off for every intent.** Every draft is reviewed by a human,
and the edit is logged. After a month you have a measured accuracy rate per intent,
and you turn on auto-send only where it has earned it — in practice acknowledgements
and document packs first, never complaints or tenders. Success: agreed share of
replies going out untouched, with zero guardrail breaches.

**Phase 4 — Pipeline and coach (3–4 weeks).**
Stages, drag-and-drop, weighted forecast, the coach. Calibrate the scoring against
SMB's own last two years of won and lost deals rather than the figures in this
prototype, which are reasoned estimates. Success: the forecast predicts the quarter
within a tolerance the Head of Export Sales will commit to.

**Phase 5 — Partner portal and integrations (3 weeks).**
Portal for distributors, ERP feed for live MOQ, stock, pricing and shipment status,
document library wired to the live certificate register with expiry alerts.

**Phase 6 — Learning loop (ongoing).**
Feed closed-won and closed-lost back into the scoring weights. Grow the objection
library from recorded loss reasons. Re-benchmark stage timings quarterly. A coach
that never updates becomes wallpaper.

---

## 4. Where the judgement calls were

Written down so they can be overruled with eyes open.

- **Deterministic first, model optional.** An agent that behaves identically every
  time can be demonstrated, audited and signed off by QA. A live model gets the
  prose, never the decision to send.
- **The guardrails are regulatory, not stylistic.** SMB sells a Class C/III device
  under ISO 13485. An agent that answers a clinical question or concludes on a
  complaint is a compliance incident, not a bad customer experience.
- **Every score is explained.** An unexplained number gets ignored by a sales team
  within a week. An explained one gets argued with, and the argument improves it.
- **Skips are logged like executions.** "This rule evaluated and declined, because
  the value was below the threshold" is the record that matters in an audit.
- **The commercial figures are placeholders.** MOQ, lead time and price are marked as
  such in the UI. They come from the ERP, and inventing them would be the one thing
  in this build that could cost SMB a real deal.
