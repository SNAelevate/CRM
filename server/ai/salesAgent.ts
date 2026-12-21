/**
 * SMB Deal Coach — the sales-side half of the agent.
 *
 * The reply agent (ai/agent.ts) handles inbound conversation. This module works
 * on the *pipeline*: it scores every open deal, explains the score, names the
 * single next action that moves it, detects stalls and objections, and projects
 * the forecast. All scoring is explainable — every point is attributed to a
 * named factor, because a sales head will not trust a number they cannot argue
 * with.
 */

import { CATALOGUE, COMPANY, MARKET_NOTES, productBySku } from './knowledge.ts';

/* ── pipeline definition ──────────────────────────────────────────────────── */

export interface StageDef {
  id: string;
  label: string;
  short: string;
  /** Historical conversion from this stage to Won — the forecast weighting. */
  probability: number;
  /** Days a healthy deal spends here. Beyond 1.75× this, the deal is stalled. */
  benchmarkDays: number;
  /** The commercial gate that must be satisfied to leave this stage. */
  exitCriteria: string;
  colour: string;
}

export const STAGES: StageDef[] = [
  { id: 'new',          label: 'Enquiry received',      short: 'Enquiry',      probability: 0.05, benchmarkDays: 1,  exitCriteria: 'Requirement, market and buyer type confirmed', colour: '#9DBCDD' },
  { id: 'qualified',    label: 'Qualified',             short: 'Qualified',    probability: 0.20, benchmarkDays: 7,  exitCriteria: 'Volume, destination port and decision-maker identified', colour: '#79A4CF' },
  { id: 'sample',       label: 'Samples with buyer',    short: 'Samples',      probability: 0.35, benchmarkDays: 21, exitCriteria: 'Sample evaluation feedback received', colour: '#548CC1' },
  { id: 'quotation',    label: 'Proforma issued',       short: 'Proforma',     probability: 0.50, benchmarkDays: 14, exitCriteria: 'Buyer has accepted commercial terms in writing', colour: '#2F74B2' },
  { id: 'registration', label: 'Registration / tender', short: 'Registration', probability: 0.65, benchmarkDays: 60, exitCriteria: 'Market access secured or bid submitted', colour: '#1B69B5' },
  { id: 'negotiation',  label: 'Final negotiation',     short: 'Negotiation',  probability: 0.80, benchmarkDays: 10, exitCriteria: 'Price, Incoterm and payment terms agreed', colour: '#124C84' },
  { id: 'won',          label: 'Closed — won',          short: 'Won',          probability: 1.00, benchmarkDays: 0,  exitCriteria: 'PO received and acknowledged', colour: '#15803D' },
  { id: 'lost',         label: 'Closed — lost',         short: 'Lost',         probability: 0.00, benchmarkDays: 0,  exitCriteria: '—', colour: '#B9444F' },
];

export const stageDef = (id: string): StageDef => STAGES.find((s) => s.id === id) ?? STAGES[0];
export const OPEN_STAGES = STAGES.filter((s) => !['won', 'lost'].includes(s.id));

/* ── deal input shape ─────────────────────────────────────────────────────── */

export interface DealSnapshot {
  ref: string;
  stage: string;
  valueUsd: number;
  quantity: number | null;
  products: string[];
  country: string;
  countryCode?: string | null;
  buyerType: string;
  channel: string;
  accountTier?: string | null;
  registrationStatus?: string | null;
  isExistingCustomer: boolean;
  priorOrdersUsd: number;
  createdAt: string;
  lastActivityAt: string | null;
  stageEnteredAt: string | null;
  firstResponseMins: number | null;
  slaBreached: boolean;
  inboundCount: number;
  outboundCount: number;
  contactTitle?: string | null;
  decisionMakerKnown: boolean;
  /** Contacts mapped on the account — 1 means the deal rests on one person. */
  contactCount?: number;
  competitorMentioned: boolean;
  messagesText: string;
  nextActionAt: string | null;
}

export interface ScoreFactor {
  label: string;
  points: number;
  detail: string;
  kind: 'positive' | 'negative' | 'neutral';
}

export interface RiskFlag {
  id: string;
  label: string;
  severity: 'critical' | 'high' | 'medium';
  detail: string;
  remedy: string;
}

export interface NextAction {
  id: string;
  title: string;
  why: string;
  impact: 'high' | 'medium' | 'low';
  effort: 'low' | 'medium' | 'high';
  /** Maps to a one-click control in the UI. */
  action: 'send_message' | 'create_quote' | 'schedule_call' | 'request_docs' | 'dispatch_sample' | 'escalate' | 'update_stage' | 'start_sequence';
  payloadHint?: string;
}

export interface Objection {
  id: string;
  label: string;
  quote: string;
  response: string;
  proof: string[];
}

export interface DealCoaching {
  ref: string;
  score: number;
  band: 'strong' | 'promising' | 'fragile' | 'at_risk';
  /** Score against this stage's historical conversion — the honest reading. */
  relative: 'ahead' | 'on_track' | 'behind';
  benchmark: number;
  stageProbability: number;
  weightedUsd: number;
  forecastCategory: 'commit' | 'best_case' | 'pipeline' | 'omitted';
  daysInStage: number;
  stalled: boolean;
  factors: ScoreFactor[];
  risks: RiskFlag[];
  actions: NextAction[];
  objections: Objection[];
  summary: string;
  exitCriteria: string;
  projectedCloseDays: number;
}

const days = (from: string | null | undefined, to = Date.now()): number => {
  if (!from) return 0;
  return Math.max(0, Math.round((to - Date.parse(from)) / 86_400_000));
};

/* ── scoring ──────────────────────────────────────────────────────────────── */

export function coachDeal(d: DealSnapshot): DealCoaching {
  const stage = stageDef(d.stage);
  const factors: ScoreFactor[] = [];
  const risks: RiskFlag[] = [];

  const base = Math.round(stage.probability * 100);
  factors.push({
    label: `Stage: ${stage.label}`,
    points: base,
    detail: `Historical conversion from this stage is ${Math.round(stage.probability * 100)}%`,
    kind: 'neutral',
  });

  // A deal opened hours ago has not "failed" to map a decision-maker or secure a
  // registration — nobody could have done either yet. Those unknowns are reported
  // as risks but carry no score penalty until the deal has had a fair run.
  const ageDays = days(d.createdAt);
  const young = ageDays < 3;

  // Positive signals are scaled by the headroom left above the stage benchmark:
  // a deal already at 80% does not become 99% because the buyer replied quickly.
  // Negative signals apply at full weight — a late-stage deal can still collapse.
  const headroom = 1 - base / 100;
  let positives = 0;
  let negatives = 0;
  const add = (label: string, points: number, detail: string) => {
    if (points === 0) {
      factors.push({ label, points: 0, detail, kind: 'neutral' });
      return;
    }
    if (points > 0) positives += points;
    else negatives += points;
    factors.push({ label, points, detail, kind: points > 0 ? 'positive' : 'negative' });
  };

  /* Relationship -------------------------------------------------------- */
  if (d.isExistingCustomer) {
    add('Existing customer', 6, `Repeat buyer with USD ${Math.round(d.priorOrdersUsd).toLocaleString()} of prior orders — “once a customer of SMB always remains a customer of SMB”`);
  } else {
    add('New relationship', -4, 'No order history with SMB — expect a longer evaluation cycle');
  }
  if (d.accountTier === 'key') add('Key account', 4, 'Tier-1 partner — direct line to the export head');
  if (d.accountTier === 'watch') add('Account on watch', -8, 'Payment or service history flagged by finance');

  /* Market access — decisive for a regulated device --------------------- */
  const reg = (d.registrationStatus ?? '').toLowerCase();
  if (reg.includes('registered')) {
    add('Market access in place', 7, `Product registered in ${d.country} — no regulatory gate before the PO`);
  } else if (reg.includes('submitted') || reg.includes('progress')) {
    add('Registration in progress', 1, `Dossier submitted in ${d.country}; approval date not committed`);
  } else if (d.countryCode && MARKET_NOTES[d.countryCode]) {
    add(
      young ? 'Registration status unknown' : 'Registration not started',
      young ? 0 : -10,
      `${MARKET_NOTES[d.countryCode].note} This gates the first shipment.${young ? ' Too early to count against the deal.' : ''}`,
    );
    risks.push({
      id: 'registration_gap',
      label: 'No market registration',
      severity: d.stage === 'negotiation' || d.stage === 'quotation' ? 'high' : 'medium',
      detail: `${d.country}: ${MARKET_NOTES[d.countryCode].note}`,
      remedy: `Confirm who holds the registration and issue the document pack (${MARKET_NOTES[d.countryCode].dossier}).`,
    });
  }

  /* Volume / fit --------------------------------------------------------- */
  const moqs = d.products.map((sku) => productBySku(sku)?.moq ?? 0).filter(Boolean);
  const moq = moqs.length ? Math.min(...moqs) : 0;
  if (d.quantity && moq) {
    const ratio = d.quantity / moq;
    if (ratio >= 10) add('Volume well above MOQ', 5, `${d.quantity.toLocaleString()} units is ${ratio.toFixed(1)}× the minimum order`);
    else if (ratio >= 1) add('Volume meets MOQ', 2, `${d.quantity.toLocaleString()} units against an MOQ of ${moq.toLocaleString()}`);
    else {
      add('Below minimum order', -9, `${d.quantity.toLocaleString()} units against an MOQ of ${moq.toLocaleString()}`);
      risks.push({
        id: 'below_moq',
        label: 'Below minimum order quantity',
        severity: 'medium',
        detail: `Requested ${d.quantity.toLocaleString()} vs MOQ ${moq.toLocaleString()}.`,
        remedy: 'Offer a consolidated first shipment, a mixed-SKU container, or route through the regional distributor.',
      });
    }
  }
  if (d.buyerType === 'ministry' || d.buyerType === 'ngo') {
    add('Institutional buyer', 3, 'Ministry and donor-funded buyers convert on programme cycles with large, repeatable volumes');
  }

  /* Engagement ----------------------------------------------------------- */
  const sinceActivity = days(d.lastActivityAt);
  if (d.inboundCount >= 3) add('Two-way conversation', 4, `${d.inboundCount} inbound messages — the buyer is actively engaged`);
  else if (d.inboundCount <= 1 && d.outboundCount >= 2) add('One-sided thread', -8, `${d.outboundCount} messages sent, ${d.inboundCount} received`);

  if (sinceActivity >= 21) {
    add('Gone quiet', -14, `No activity for ${sinceActivity} days`);
  } else if (sinceActivity >= 10) {
    add('Cooling', -6, `Last contact ${sinceActivity} days ago`);
  } else if (sinceActivity <= 2) {
    add('Active this week', 3, `Last contact ${sinceActivity === 0 ? 'today' : `${sinceActivity} day(s) ago`}`);
  }

  if (d.decisionMakerKnown) add('Decision-maker mapped', 4, `Speaking with ${d.contactTitle ?? 'a named decision-maker'}`);
  else {
    add(
      young ? 'Decision-maker not yet identified' : 'Decision-maker unknown',
      young ? 0 : -6,
      young ? 'Normal at this age — identify before quoting' : 'No procurement or management contact identified',
    );
  }

  // Single-threaded is about the width of the relationship, not one job title:
  // it is a risk when only one person is mapped, and it only matters once the
  // deal has had time to widen.
  if (!young && (d.contactCount ?? 1) < 2) {
    risks.push({
      id: 'single_threaded',
      label: 'Single-threaded deal',
      severity: LATE_STAGES.has(d.stage) ? 'high' : 'medium',
      detail: `Only one contact is mapped on this account${d.contactTitle ? ` (${d.contactTitle})` : ''}. If they go quiet the deal has nowhere to go.`,
      remedy: 'Ask who signs the purchase order and request an introduction, or offer a technical call with their clinical lead.',
    });
  }

  /* Service quality ------------------------------------------------------ */
  if (d.firstResponseMins !== null) {
    if (d.firstResponseMins <= 15) add('Answered within 15 minutes', 3, 'Fast first response strongly correlates with winning export enquiries');
    else if (d.firstResponseMins > 480) add('Slow first response', -7, `First reply took ${Math.round(d.firstResponseMins / 60)} hours`);
  }
  if (d.slaBreached) {
    add('SLA breached', -5, 'Response target missed on this enquiry');
    risks.push({ id: 'sla_breach', label: 'SLA breached', severity: 'high', detail: 'The first-response target was missed.', remedy: 'Call the contact today and acknowledge the delay directly.' });
  }

  /* Channel quality ------------------------------------------------------ */
  const channelPoints: Record<string, [number, string]> = {
    referral: [4, 'Referred by an existing partner'],
    exhibition: [3, 'Met face to face at an exhibition'],
    whatsapp: [2, 'WhatsApp enquiries reply fastest and qualify quickly'],
    email: [1, 'Direct email to the sales desk'],
    portal: [2, 'Raised from inside the partner portal — existing relationship'],
    webform: [-2, 'Website form — highest volume, lowest average intent'],
    phone: [3, 'Phone enquiry'],
  };
  const ch = channelPoints[d.channel];
  if (ch) add(`Channel: ${d.channel}`, ch[0], ch[1]);

  /* Competition ---------------------------------------------------------- */
  if (d.competitorMentioned) {
    add('Competitor in play', -8, 'The buyer has referenced an alternative supplier');
    risks.push({
      id: 'competitive',
      label: 'Competitive deal',
      severity: 'high',
      detail: 'Another manufacturer is being evaluated alongside SMB.',
      remedy: 'Lead with UNFPA prequalification, Health Canada licences and the FIGO-published TCu 380Ag trial rather than discounting.',
    });
  }

  /* Momentum ------------------------------------------------------------- */
  const daysInStage = days(d.stageEnteredAt ?? d.createdAt);
  const stalled = stage.benchmarkDays > 0 && daysInStage > stage.benchmarkDays * 1.75;
  if (stalled) {
    const over = daysInStage - stage.benchmarkDays;
    add('Stalled in stage', -12, `${daysInStage} days in “${stage.label}” — ${over} days beyond the ${stage.benchmarkDays}-day benchmark`);
    risks.push({
      id: 'stalled',
      label: `Stalled ${daysInStage} days in ${stage.short}`,
      severity: daysInStage > stage.benchmarkDays * 3 ? 'critical' : 'high',
      detail: `Exit criterion not met: ${stage.exitCriteria}.`,
      remedy: 'Run the re-engagement sequence, or agree a mutual close plan with a dated next step.',
    });
  }

  if (!d.nextActionAt && !['won', 'lost'].includes(d.stage)) {
    risks.push({ id: 'no_next_step', label: 'No next step booked', severity: 'medium', detail: 'The deal has no scheduled follow-up.', remedy: 'Book a dated next action — deals without one slip by default.' });
    add('No next step booked', young ? 0 : -5, young ? 'Automation will diarise the first follow-up' : 'Nothing diarised with the buyer');
  }

  // A closed deal is a record of what happened, not a prediction. Won is 100
  // and lost is 0 — scoring a signed deal at 78 "behind a 100 benchmark", and
  // coaching it towards a close that already happened, reads as a broken
  // product. The score factors are still reported, because they explain how it
  // landed; the advice below is suppressed.
  const closed = d.stage === 'won' || d.stage === 'lost';

  const scaledPositives = positives * headroom;
  let score = base + scaledPositives + negatives;
  score = closed ? base : Math.max(2, Math.min(96, Math.round(score)));

  // The score is read against the stage benchmark, not in the abstract: 19/100 is
  // healthy for a day-old enquiry and alarming for a deal in final negotiation.
  const benchmark = Math.round(stage.probability * 100);
  const delta = score - benchmark;
  const relative: DealCoaching['relative'] = closed ? 'on_track' : delta >= 8 ? 'ahead' : delta <= -10 ? 'behind' : 'on_track';
  const band: DealCoaching['band'] =
    d.stage === 'won' ? 'strong'
      : d.stage === 'lost' ? 'fragile'
        : score >= 70 ? 'strong'
          : relative === 'behind' ? 'at_risk'
            : relative === 'ahead' ? 'promising'
              : score >= 40 ? 'promising' : 'fragile';

  const weightedUsd = Math.round(d.valueUsd * (score / 100));
  const forecastCategory: DealCoaching['forecastCategory'] =
    d.stage === 'won' ? 'commit'
      : d.stage === 'lost' ? 'omitted'
        : score >= 70 ? 'commit'
          : score >= 45 ? 'best_case'
            : 'pipeline';

  if (positives > 0 && headroom < 0.95) {
    factors.push({
      label: 'Headroom scaling',
      points: Math.round(scaledPositives - positives),
      detail: `Positive signals worth +${positives} are scaled by ×${headroom.toFixed(2)} because this stage already converts at ${base}%`,
      kind: 'neutral',
    });
  }

  const objections = detectObjections(d.messagesText);
  const actions = recommendActions(d, stage, { score, stalled, risks, objections, daysInStage });

  const projectedCloseDays = OPEN_STAGES
    .slice(OPEN_STAGES.findIndex((s) => s.id === stage.id))
    .reduce((sum, s) => sum + s.benchmarkDays, 0);

  const summary = closed ? closedSummary(d, stage) : buildSummary(d, stage, score, band, stalled, daysInStage, risks, actions);

  return {
    ref: d.ref,
    score,
    band,
    relative,
    benchmark,
    stageProbability: stage.probability,
    weightedUsd,
    forecastCategory,
    daysInStage,
    stalled,
    factors: factors.sort((a, b) => Math.abs(b.points) - Math.abs(a.points)),
    risks: closed ? [] : risks.sort((a, b) => sev(b.severity) - sev(a.severity)),
    actions: closed ? [] : actions,
    objections,
    summary,
    exitCriteria: closed ? '—' : stage.exitCriteria,
    projectedCloseDays: closed ? 0 : projectedCloseDays,
  };
}

/** Stages where a structural gap stops being a to-do and starts being a threat. */
const LATE_STAGES = new Set(['quotation', 'registration', 'negotiation']);

/**
 * A readable quote around a matched objection. Windows cut at a fixed offset
 * start mid-word, so widen to the sentence the match sits in where one is
 * close by, and otherwise fall back to whole-word boundaries.
 */
function excerpt(text: string, at: number, len: number): string {
  const sentenceStart = Math.max(
    text.lastIndexOf('. ', at), text.lastIndexOf('\n', at),
    text.lastIndexOf('? ', at), text.lastIndexOf('! ', at),
  );
  let from = sentenceStart >= 0 && at - sentenceStart <= 110 ? sentenceStart + 1 : at - 60;
  if (from <= 0) from = 0;
  else while (from < at && !/\s/.test(text[from - 1] ?? ' ')) from += 1; // never start mid-word

  let to = Math.min(text.length, at + len + 70);
  while (to < text.length && !/\s/.test(text[to] ?? ' ')) to += 1;       // never end mid-word

  const body = text.slice(from, to).replace(/\s+/g, ' ').replace(/^[^\w“"(]+/, '').trim();
  return (from > 0 ? '…' : '') + body + (to < text.length ? '…' : '');
}

const sev = (s: RiskFlag['severity']) => ({ critical: 3, high: 2, medium: 1 }[s]);

/* ── next best action ─────────────────────────────────────────────────────── */

function recommendActions(
  d: DealSnapshot,
  stage: StageDef,
  ctx: { score: number; stalled: boolean; risks: RiskFlag[]; objections: Objection[]; daysInStage: number },
): NextAction[] {
  const out: NextAction[] = [];

  if (ctx.objections.length) {
    const o = ctx.objections[0];
    out.push({
      id: `objection_${o.id}`,
      title: `Answer the “${o.label.toLowerCase()}” objection`,
      why: `The buyer wrote: “${o.quote}”. Unanswered objections are the most common reason an export deal dies at proforma stage.`,
      impact: 'high',
      effort: 'low',
      action: 'send_message',
      payloadHint: o.response.slice(0, 160),
    });
  }

  if (ctx.stalled) {
    out.push({
      id: 'reengage',
      title: `Start the ${ctx.daysInStage > 30 ? 'dormant-deal' : 're-engagement'} sequence`,
      why: `${ctx.daysInStage} days in ${stage.short} with no movement. A three-touch sequence over 10 days recovers a meaningful share of quiet export enquiries.`,
      impact: 'high',
      effort: 'low',
      action: 'start_sequence',
      payloadHint: 'reengage_3touch',
    });
  }

  switch (stage.id) {
    case 'new':
      out.push({
        id: 'qualify',
        title: 'Qualify: volume, port, labelling language, registration holder',
        why: `Exit criterion for this stage is “${stage.exitCriteria}”. Those four answers decide whether this is a container deal or a sample request.`,
        impact: 'high', effort: 'low', action: 'send_message', payloadHint: 'qualification_questions',
      });
      break;
    case 'qualified':
      out.push({
        id: 'sample',
        title: 'Dispatch an evaluation sample set',
        why: 'Buyers who physically handle the device convert roughly twice as often as those who only see the catalogue.',
        impact: 'high', effort: 'medium', action: 'dispatch_sample',
      });
      out.push({
        id: 'docs',
        title: 'Send the certification pack up front',
        why: `${d.country} procurement will ask for CE, ISO 13485 and the Free Sale Certificate anyway. Sending them unprompted shortens the cycle.`,
        impact: 'medium', effort: 'low', action: 'request_docs',
      });
      break;
    case 'sample':
      out.push({
        id: 'sample_feedback',
        title: 'Book a 15-minute call on the sample evaluation',
        why: 'Written sample feedback rarely arrives unprompted. A short call also surfaces who signs the order.',
        impact: 'high', effort: 'low', action: 'schedule_call',
      });
      break;
    case 'quotation':
      out.push({
        id: 'pi_follow',
        title: 'Confirm the proforma in writing with a dated validity',
        why: 'A proforma with an expiry date creates the deadline the buyer’s procurement cycle otherwise lacks.',
        impact: 'high', effort: 'low', action: 'create_quote',
      });
      break;
    case 'registration':
      out.push({
        id: 'reg_push',
        title: 'Weekly status check with the registration holder',
        why: 'Registration is the longest stage in the pipeline. Weekly contact keeps SMB in front of the agent handling the file.',
        impact: 'medium', effort: 'low', action: 'send_message', payloadHint: 'registration_status_check',
      });
      break;
    case 'negotiation':
      out.push({
        id: 'close_plan',
        title: 'Agree a mutual close plan: PO date, LC opening, first shipment',
        why: 'Writing the remaining steps down with dates is what converts agreement in principle into a purchase order.',
        impact: 'high', effort: 'low', action: 'schedule_call',
      });
      if (d.valueUsd >= 100_000) {
        out.push({
          id: 'exec_sponsor',
          title: 'Bring in the Export Head for the final terms',
          why: `A USD ${Math.round(d.valueUsd).toLocaleString()} order justifies executive involvement, and buyers at this size expect it.`,
          impact: 'medium', effort: 'low', action: 'escalate',
        });
      }
      break;
  }

  const reg = ctx.risks.find((r) => r.id === 'registration_gap');
  if (reg) {
    out.push({
      id: 'registration_owner',
      title: 'Establish who will hold the registration',
      why: reg.detail,
      impact: 'high', effort: 'medium', action: 'request_docs',
    });
  }
  if (ctx.risks.some((r) => r.id === 'single_threaded')) {
    out.push({
      id: 'multithread',
      title: 'Get a second contact inside the account',
      why: 'Single-threaded deals die when one person goes quiet. Ask for the procurement or clinical lead.',
      impact: 'medium', effort: 'low', action: 'send_message', payloadHint: 'introduction_request',
    });
  }

  const rank = { high: 3, medium: 2, low: 1 } as const;
  return out
    .sort((a, b) => rank[b.impact] - rank[a.impact] || rank[a.effort] - rank[b.effort])
    .slice(0, 4);
}

/* ── objection handling ───────────────────────────────────────────────────── */

const OBJECTION_LIBRARY: Array<{
  id: string;
  label: string;
  patterns: RegExp[];
  response: string;
  proof: string[];
}> = [
  {
    id: 'price',
    label: 'Price too high',
    patterns: [/too expensive|price is high|cheaper|lower price|reduce (the )?price|discount|better rate|price too/i],
    response:
      'Hold the price and move the conversation to landed cost and risk. Offer a larger first container to earn a volume slab rather than cutting the unit rate, and quantify what a rejected consignment costs them versus the few cents per piece in question.',
    proof: [
      'UNFPA prequalified — accepted in donor-funded tenders without re-qualification',
      'Health Canada, ANVISA, SFDA, TFDA and EU MDR approvals already in force',
      'Class 10,000 clean-room manufacture, moulding through assembly, in two owned plants',
      '70 million users worldwide over four decades — no re-registration risk mid-contract',
    ],
  },
  {
    id: 'competitor',
    label: 'Comparing with another supplier',
    patterns: [/another supplier|chinese supplier|competitor|also considering|other manufacturer|we are evaluating|quotes from/i],
    response:
      'Do not discount into a comparison. Reframe on qualification depth and continuity of supply: ask which approvals the alternative holds for their market, and who carries the registration if that supplier changes specification.',
    proof: [
      'Product registrations in 30 countries and exports to 148+',
      'Tested by FHI 360, TÜV SÜD, SGS and Intertek',
      'TCu 380Ag multi-centric trial with AIIMS New Delhi as nodal centre, published by FIGO (UK)',
    ],
  },
  {
    id: 'registration',
    label: 'Registration burden',
    patterns: [/registration (is )?(difficult|long|complex)|regulatory (burden|process)|cannot register|who will register|local (agent|holder)/i],
    response:
      'Take the regulatory work off their desk. Offer the complete document pack up front and name the SMB regulatory contact who will support the submission, so the only thing the partner supplies is the local filing.',
    proof: [
      'Document pack ready: ISO 13485:2016, ISO 14001:2015, CE under EU MDR 2017/745, Free Sale Certificates for both units, BGMP/ANVISA, MDSAP',
      'Health Canada licences already issued for TCu 380A, TCu 380Ag, probe, thread retriever and the insertion/removal kits',
    ],
  },
  {
    id: 'lead_time',
    label: 'Lead time too long',
    patterns: [/lead time|delivery (is )?(too )?(long|slow)|how soon|need (it )?urgently|faster delivery|when can you ship/i],
    response:
      'Separate what is schedulable from what is not. Offer a part shipment by air against the first instalment while the balance moves by sea, and give a production slot date rather than a vague range.',
    proof: ['Two manufacturing units (Jogeshwari and Umbergaon) give parallel capacity', 'Stock items ship against confirmed LC within the quoted lead time'],
  },
  {
    id: 'payment_terms',
    label: 'Payment terms',
    patterns: [/payment terms|credit|lc\b|letter of credit|advance payment|30 days|60 days|open account/i],
    response:
      'Trade the term against security, never give it away. A usance LC or 30/70 against BL copy is available once the first shipment has cleared; open account only after a payment history exists.',
    proof: ['Standard terms: irrevocable LC at sight, or 30% advance and 70% against BL copy'],
  },
  {
    id: 'quality',
    label: 'Quality doubt',
    patterns: [/quality (concern|issue|doubt)|sterilit|is it safe|how do we know|reliab|proof of quality/i],
    response:
      'Answer with documents, not assurances. Send the batch Certificate of Analysis, the sterilisation validation summary and the test-house reports, and offer a plant audit — virtual or in person.',
    proof: ['ISO 13485:2016 and MDSAP certified', 'EO sterilisation with validated cycles and batch-wise CoA', 'Independent testing by FHI 360, TÜV SÜD, SGS, Intertek'],
  },
  {
    id: 'moq',
    label: 'Minimum order too large',
    patterns: [/minimum order|moq|too many pieces|smaller quantity|trial quantity|cannot take \d/i],
    response:
      'Keep the MOQ and change the shape of the order: a mixed-SKU container, a consolidated shipment with another buyer in the region, or routing the first order through the existing regional distributor.',
    proof: ['Mixed-SKU consignments accepted within one container', 'Pocket IUD Training Model and sample sets available in small quantities for evaluation'],
  },
];

export function detectObjections(text: string): Objection[] {
  if (!text) return [];
  const found: Objection[] = [];
  for (const o of OBJECTION_LIBRARY) {
    for (const re of o.patterns) {
      const m = text.match(re);
      if (m) {
        found.push({
          id: o.id,
          label: o.label,
          quote: excerpt(text, m.index ?? 0, m[0].length),
          response: o.response,
          proof: o.proof,
        });
        break;
      }
    }
  }
  return found;
}

export const objectionLibrary = OBJECTION_LIBRARY.map(({ patterns, ...rest }) => rest);

/* ── narrative summary ───────────────────────────────────────────────────── */

/**
 * What to say about a deal that is already settled. It reports the outcome and
 * the value, and stops — there is no next step to recommend on a deal that has
 * closed, and inventing one makes the coach look like it is not reading the
 * record it is attached to.
 */
function closedSummary(d: DealSnapshot, stage: StageDef): string {
  const value = `USD ${Math.round(d.valueUsd).toLocaleString()}`;
  const age = days(d.createdAt);
  const span = age > 0 ? ` It ran ${age} day${age === 1 ? '' : 's'} from first enquiry.` : '';
  return d.stage === 'won'
    ? `${d.ref} closed — won on ${value}.${span} Nothing is outstanding; the account now belongs to the reorder cycle rather than the pipeline.`
    : `${d.ref} closed — lost on ${value}.${span} It is out of the forecast; keep the account on a re-engagement sequence rather than the board.`;
}

function buildSummary(
  d: DealSnapshot,
  stage: StageDef,
  score: number,
  band: string,
  stalled: boolean,
  daysInStage: number,
  risks: RiskFlag[],
  actions: NextAction[],
): string {
  const parts: string[] = [];
  const benchmark = Math.round(stage.probability * 100);
  const delta = score - benchmark;
  parts.push(
    `${d.ref} sits at ${stage.label.toLowerCase()} with a win score of ${score}/100 against a ${benchmark}/100 benchmark for this stage (${delta >= 8 ? 'ahead' : delta <= -10 ? 'behind' : 'on track'}), on USD ${Math.round(d.valueUsd).toLocaleString()}.`,
  );
  if (stalled) parts.push(`It has not moved in ${daysInStage} days, against a ${stage.benchmarkDays}-day benchmark for this stage.`);
  if (risks.length) parts.push(`Main risk: ${risks[0].label.toLowerCase()} — ${risks[0].remedy}`);
  if (actions.length) parts.push(`Next: ${actions[0].title.toLowerCase()}.`);
  else parts.push(`Exit criterion still to satisfy: ${stage.exitCriteria.toLowerCase()}.`);
  return parts.join(' ');
}

/* ── follow-up sequences ─────────────────────────────────────────────────── */

export interface SequenceStep {
  day: number;
  channel: 'whatsapp' | 'email' | 'call';
  label: string;
  body: string;
}

export interface Sequence {
  id: string;
  name: string;
  purpose: string;
  stopOn: string;
  steps: SequenceStep[];
}

export const SEQUENCES: Sequence[] = [
  {
    id: 'new_enquiry_3touch',
    name: 'New enquiry — 3 touches / 7 days',
    purpose: 'Convert a raw website or WhatsApp enquiry into a qualified requirement.',
    stopOn: 'Any inbound reply, or stage moves past Qualified',
    steps: [
      { day: 0, channel: 'whatsapp', label: 'Instant acknowledgement', body: 'Thank you for your enquiry to SMB Corporation of India. Our export desk has it and will reply with details today. May I confirm the destination market and the quantity you have in mind?' },
      { day: 2, channel: 'email', label: 'Catalogue + certification pack', body: 'Sharing our product catalogue and certification pack (CE under EU MDR 2017/745, ISO 13485:2016, Free Sale Certificates, UNFPA prequalification) so your technical team can begin their review.' },
      { day: 6, channel: 'whatsapp', label: 'Short nudge with a question', body: 'Following up on the catalogue — would an evaluation sample set be useful at this stage, or would you prefer we quote directly against a confirmed quantity?' },
    ],
  },
  {
    id: 'reengage_3touch',
    name: 'Re-engagement — stalled deal',
    purpose: 'Restart a deal that has gone quiet in sample or proforma stage.',
    stopOn: 'Any inbound reply',
    steps: [
      { day: 0, channel: 'email', label: 'Reference the open item', body: 'Checking in on the proforma we issued. Is there anything outstanding on your side — pricing, documentation or the registration pathway — that we can help close out?' },
      { day: 4, channel: 'whatsapp', label: 'Single question, easy to answer', body: 'Is this requirement still active for this quarter? A yes or no is enough and tells us whether to hold the production slot.' },
      { day: 10, channel: 'email', label: 'Close the loop politely', body: 'I will stop following up for now and keep your file open. If the requirement returns, the indicative terms stand and we can reissue the proforma the same day.' },
    ],
  },
  {
    id: 'post_sample',
    name: 'Post-sample evaluation',
    purpose: 'Turn a delivered sample into written feedback and a quantity.',
    stopOn: 'Sample feedback received, or stage moves to Proforma',
    steps: [
      { day: 3, channel: 'whatsapp', label: 'Confirm delivery', body: 'Confirming the sample set reached you. Did the pouches and documentation arrive intact?' },
      { day: 10, channel: 'email', label: 'Ask for structured feedback', body: 'How did the devices perform in evaluation — insertion, packaging and labelling? If your clinical team has comments, we will take them to our product group.' },
      { day: 18, channel: 'call', label: 'Call to convert', body: 'Fifteen-minute call to discuss the evaluation and the first order quantity.' },
    ],
  },
  {
    id: 'tender_watch',
    name: 'Tender countdown',
    purpose: 'Keep a bid on schedule as the closing date approaches.',
    stopOn: 'Bid submitted',
    steps: [
      { day: 0, channel: 'email', label: 'Acknowledge and list requirements', body: 'Confirming receipt of the tender documents. Our tender desk has begun the submission pack.' },
      { day: 3, channel: 'call', label: 'Internal readiness check', body: 'Confirm bid security, document legalisation and local agent registration are all in hand.' },
      { day: 7, channel: 'email', label: 'Pre-submission confirmation', body: 'Submission pack ready for review ahead of the closing date.' },
    ],
  },
  {
    id: 'reorder_nudge',
    name: 'Reorder nudge — existing partner',
    purpose: 'Trigger the next order before the partner runs out of stock.',
    stopOn: 'New order received',
    steps: [
      { day: 0, channel: 'whatsapp', label: 'Stock check', body: 'Based on your last shipment, you should be approaching reorder point. Shall we hold a production slot for the next consignment?' },
      { day: 7, channel: 'email', label: 'Proforma ready to sign', body: 'Attaching a proforma on the same terms as your last order so you can release it when ready.' },
    ],
  },
];

export const sequenceById = (id: string) => SEQUENCES.find((s) => s.id === id);

/* ── portfolio-level coaching ─────────────────────────────────────────────── */

export interface ForecastBucket {
  category: 'commit' | 'best_case' | 'pipeline';
  deals: number;
  valueUsd: number;
  weightedUsd: number;
}

export function rollUpForecast(coachings: Array<{ coaching: DealCoaching; valueUsd: number }>): ForecastBucket[] {
  const buckets: Record<string, ForecastBucket> = {
    commit: { category: 'commit', deals: 0, valueUsd: 0, weightedUsd: 0 },
    best_case: { category: 'best_case', deals: 0, valueUsd: 0, weightedUsd: 0 },
    pipeline: { category: 'pipeline', deals: 0, valueUsd: 0, weightedUsd: 0 },
  };
  for (const { coaching, valueUsd } of coachings) {
    const b = buckets[coaching.forecastCategory];
    if (!b) continue;
    b.deals += 1;
    b.valueUsd += valueUsd;
    b.weightedUsd += coaching.weightedUsd;
  }
  return [buckets.commit, buckets.best_case, buckets.pipeline];
}

export { CATALOGUE, COMPANY };
