/**
 * SMB reply agent.
 *
 * Two modes, selected by AI_MODE / presence of ANTHROPIC_API_KEY:
 *   • builtin — deterministic intent classifier + composer (default, no network)
 *   • claude  — the same classifier, but the draft body is written by a Claude
 *               model using the classifier output as structured context
 *
 * Every draft passes through the guardrail layer before it can be auto-sent.
 */

import { CATALOGUE, COMPANY, DEFAULT_MARKET_NOTE, MARKET_NOTES, findProducts, type ProductFact } from './knowledge.ts';

export type Intent =
  | 'price_enquiry'
  | 'sample_request'
  | 'distributor_application'
  | 'registration_docs'
  | 'tender'
  | 'order_status'
  | 'complaint'
  | 'clinical'
  | 'training'
  | 'general';

export interface Classification {
  intent: Intent;
  confidence: number;
  products: ProductFact[];
  quantity: number | null;
  country: string | null;
  countryCode: string | null;
  buyerType: 'distributor' | 'ministry' | 'ngo' | 'hospital' | 'prospect';
  language: string;
  urgency: 'high' | 'normal' | 'low';
  signals: string[];
}

export interface Guardrail {
  id: string;
  label: string;
  triggered: boolean;
  reason?: string;
}

export interface Draft {
  intent: Intent;
  confidence: number;
  subject: string;
  body: string;
  autoSend: boolean;
  escalate: boolean;
  escalateTo?: string;
  guardrails: Guardrail[];
  suggestedStage?: string;
  suggestedActions: string[];
  model: string;
  reasoning: string[];
}

/* ── intent signals ───────────────────────────────────────────────────────── */

const SIGNALS: Record<Intent, RegExp[]> = {
  price_enquiry: [/\bprice|pricing|quote|quotation|cost|rate|cif|fob|offer|best price|per piece|unit price\b/i],
  sample_request: [/\bsample|samples|trial order|evaluation unit|free sample|test quantity\b/i],
  distributor_application: [/\bdistributor|distribution|exclusive|agency|agent for|represent|dealership|partner(ship)? in\b/i],
  registration_docs: [/\bdossier|registration|certificate|coa|certificate of analysis|free sale|fsc|iso 13485|ce cert|technical file|csdt|udi|legalis|apostille\b/i],
  tender: [/\btender|bid|rfq|rfp|unfpa|usaid|ministry of health|moh\b|public procurement|framework agreement|lot [0-9]|itb\b/i],
  order_status: [/\border status|shipment|tracking|awb|bill of lading|\bbl\b|dispatch|delivery date|eta|container|consignment|customs\b/i],
  complaint: [/\bcomplaint|defect|broken|damaged|faulty|not sterile|packaging torn|expired|recall|adverse|batch issue|quality issue|leak\b/i],
  clinical: [/\bside effect|bleeding|pain|insertion technique|contraindica|expulsion|perforation|patient|pregnan|safe for\b/i],
  training: [/\btraining|webinar|demo|how to insert|workshop|ifu|instruction for use|video\b/i],
  general: [],
};

const COUNTRIES: Array<[string, string, string[]]> = [
  ['Brazil', 'BR', ['brazil', 'brasil', 'são paulo', 'sao paulo']],
  ['Mexico', 'MX', ['mexico', 'méxico', 'guadalajara']],
  ['Canada', 'CA', ['canada', 'toronto', 'montreal']],
  ['Saudi Arabia', 'SA', ['saudi', 'riyadh', 'jeddah', 'ksa']],
  ['United Arab Emirates', 'AE', ['uae', 'dubai', 'abu dhabi', 'emirates']],
  ['Nigeria', 'NG', ['nigeria', 'lagos', 'abuja']],
  ['Kenya', 'KE', ['kenya', 'nairobi', 'mombasa']],
  ['Ethiopia', 'ET', ['ethiopia', 'addis']],
  ['Egypt', 'EG', ['egypt', 'cairo']],
  ['Portugal', 'PT', ['portugal', 'lisbon', 'porto']],
  ['Spain', 'ES', ['spain', 'madrid', 'barcelona']],
  ['France', 'FR', ['france', 'paris']],
  ['Ukraine', 'UA', ['ukraine', 'kyiv', 'kiev']],
  ['Vietnam', 'VN', ['vietnam', 'hanoi', 'ho chi minh']],
  ['Indonesia', 'ID', ['indonesia', 'jakarta']],
  ['Philippines', 'PH', ['philippines', 'manila']],
  ['India', 'IN', ['india', 'mumbai', 'delhi', 'chennai', 'kolkata']],
];

const LANGUAGE_HINTS: Array<[string, RegExp]> = [
  ['Spanish', /\b(buenos d[ií]as|estimados|precio|cotizaci[oó]n|gracias|saludos)\b/i],
  ['Portuguese', /\b(bom dia|prezados|pre[çc]o|or[çc]amento|obrigad)\b/i],
  ['French', /\b(bonjour|madame|monsieur|devis|cordialement|merci de)\b/i],
  ['Arabic', /[\u0600-\u06FF]/],
];

/* ── classification ───────────────────────────────────────────────────────── */

export function classify(text: string, context: { country?: string | null; company?: string | null } = {}): Classification {
  const signals: string[] = [];
  let intent: Intent = 'general';
  let best = 0;

  for (const [key, patterns] of Object.entries(SIGNALS) as Array<[Intent, RegExp[]]>) {
    let score = 0;
    for (const re of patterns) {
      const m = text.match(re);
      if (m) {
        score += 1;
        signals.push(`${key}: “${m[0]}”`);
      }
    }
    if (score > best) {
      best = score;
      intent = key;
    }
  }

  // Safety-critical intents win regardless of other matches.
  if (SIGNALS.complaint.some((re) => re.test(text))) intent = 'complaint';
  else if (SIGNALS.tender.some((re) => re.test(text)) && intent !== 'complaint') intent = 'tender';

  const products = findProducts(text);
  const quantity = extractQuantity(text);

  let country: string | null = context.country ?? null;
  let countryCode: string | null = null;
  const hay = text.toLowerCase();
  for (const [name, code, aliases] of COUNTRIES) {
    if (aliases.some((a) => hay.includes(a)) || (country && country.toLowerCase() === name.toLowerCase())) {
      country = name;
      countryCode = code;
      break;
    }
  }

  let language = 'English';
  for (const [lang, re] of LANGUAGE_HINTS) if (re.test(text)) { language = lang; break; }

  const buyerType = detectBuyerType(text, context.company ?? '');
  const urgency: Classification['urgency'] =
    /\burgent|asap|immediately|today|deadline|closing date|expedite\b/i.test(text) || intent === 'complaint'
      ? 'high'
      : intent === 'tender' || (quantity ?? 0) >= 100_000
        ? 'high'
        : 'normal';

  // Confidence: signal strength + whether we resolved the concrete entities.
  let confidence = 0.42 + Math.min(best, 3) * 0.14;
  if (products.length) confidence += 0.12;
  if (quantity) confidence += 0.08;
  if (countryCode) confidence += 0.06;
  if (intent === 'general') confidence = Math.min(confidence, 0.45);
  confidence = Math.min(0.97, Number(confidence.toFixed(2)));

  return { intent, confidence, products, quantity, country, countryCode, buyerType, language, urgency, signals };
}

function extractQuantity(text: string): number | null {
  const m = text.match(/([\d][\d,.\s]{0,12})\s*(k\b|thousand|lakh|lac|million|mn\b|m\b|pcs|pieces|units|nos\.?|kits|sets)?/gi);
  if (!m) return null;
  let bestQty: number | null = null;
  for (const chunk of m) {
    const numMatch = chunk.match(/[\d][\d,.\s]*/);
    if (!numMatch) continue;
    const raw = Number(numMatch[0].replace(/[,\s]/g, ''));
    if (!Number.isFinite(raw) || raw <= 0) continue;
    let qty = raw;
    if (/\b(k|thousand)\b/i.test(chunk)) qty = raw * 1_000;
    else if (/\b(lakh|lac)\b/i.test(chunk)) qty = raw * 100_000;
    else if (/\b(million|mn|m)\b/i.test(chunk)) qty = raw * 1_000_000;
    if (qty < 50) continue;             // ignore years, clause numbers, sizes
    if (qty > 50_000_000) continue;
    if (!bestQty || qty > bestQty) bestQty = qty;
  }
  return bestQty;
}

function detectBuyerType(text: string, company: string): Classification['buyerType'] {
  const hay = `${text} ${company}`.toLowerCase();
  if (/ministry|minist[eé]rio|moh\b|secretar[ií]a de salud|government|national family/.test(hay)) return 'ministry';
  if (/unfpa|usaid|ngo|foundation|marie stopes|psi\b|ippf|population services|dkt/.test(hay)) return 'ngo';
  if (/hospital|clinic|medical cent|maternity|nursing home/.test(hay)) return 'hospital';
  if (/distribut|import|trading|pharma|medical suppl|healthcare suppl|agenc/.test(hay)) return 'distributor';
  return 'prospect';
}

/* ── guardrails ───────────────────────────────────────────────────────────── */

export const GUARDRAIL_DEFS = [
  { id: 'no_clinical_advice', label: 'Never give clinical or patient-specific advice' },
  { id: 'no_firm_price', label: 'Indicative pricing only — firm prices come from a countersigned proforma' },
  { id: 'complaint_to_qa', label: 'Product complaints go to QA for ISO 13485 complaint handling' },
  { id: 'tender_to_human', label: 'Tenders and donor bids are always drafted by a human' },
  { id: 'no_reg_commitment', label: 'No registration timelines promised without the regulatory desk' },
  { id: 'below_moq', label: 'Flag enquiries below minimum order quantity' },
] as const;

function applyGuardrails(c: Classification, body: string): Guardrail[] {
  const rails: Guardrail[] = GUARDRAIL_DEFS.map((g) => ({ ...g, triggered: false }));
  const mark = (id: string, reason: string) => {
    const r = rails.find((x) => x.id === id);
    if (r) { r.triggered = true; r.reason = reason; }
  };

  if (c.intent === 'clinical') mark('no_clinical_advice', 'Enquiry asks about patient outcomes — routed to the medical affairs desk');
  if (c.intent === 'complaint') mark('complaint_to_qa', 'Complaint keywords detected — QA ticket raised, auto-send limited to acknowledgement');
  if (c.intent === 'tender') mark('tender_to_human', 'Tender or donor procurement — commercial terms must be human-authored');
  if (c.intent === 'price_enquiry') mark('no_firm_price', 'Draft quotes indicative USD only, pending proforma');
  if (c.intent === 'registration_docs') mark('no_reg_commitment', 'Reply lists documents available, no approval dates committed');
  if (c.quantity && c.products.length) {
    const moq = Math.min(...c.products.map((p) => p.moq));
    if (c.quantity < moq) mark('below_moq', `Requested ${c.quantity.toLocaleString()} vs MOQ ${moq.toLocaleString()}`);
  }
  if (/\b(guarantee|we promise|certainly approved|no side effect)\b/i.test(body)) {
    mark('no_clinical_advice', 'Draft contained an absolute claim and was held for review');
  }
  return rails;
}

/* ── composition ──────────────────────────────────────────────────────────── */

const SIGNOFF = (agentName: string) =>
  `\n\nWarm regards,\n${agentName}\nExport Sales Desk · ${COMPANY.legalName}\n${COMPANY.phone} · ${COMPANY.email}\n${COMPANY.website}`;

function productBlock(products: ProductFact[], quantity: number | null): string {
  if (!products.length) return '';
  return products
    .map((p) => {
      const qty = quantity && quantity >= p.moq ? quantity : p.moq;
      const value = p.indicativeUsd ? `USD ${p.indicativeUsd.toFixed(3).replace(/0+$/, '').replace(/\.$/, '')} / ${p.unit} (indicative, FOB Nhava Sheva)` : 'Quoted against specification';
      return `• ${p.name} [${p.sku}]\n    MOQ ${p.moq.toLocaleString()} ${p.unit}s · lead time ${p.leadTimeDays} days · ${value}\n    Approvals: ${p.approvals.slice(0, 3).join(', ')}\n    Indicative for ${qty.toLocaleString()} ${p.unit}s`;
    })
    .join('\n');
}

/**
 * What to write after "Dear". A first name on its own is right for most
 * contacts, but an honorific has to keep its surname — "Dear Dr." reads as a
 * mail-merge failure, which is exactly what this agent must never look like.
 */
const HONORIFICS = /^(dr|prof|professor|mr|mrs|ms|miss|sr|sra|srta|eng|ing|sister|matron|rev|fr|hon)\.?$/i;

export function salutationName(fullName: string): string {
  const parts = String(fullName ?? '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'there';
  if (HONORIFICS.test(parts[0])) {
    const word = parts[0].replace(/\.$/, '');
    // Abbreviations take a full stop; spelled-out titles do not.
    const title = /^(sister|matron|professor)$/i.test(word) ? word : `${word}.`;
    return parts.length > 1 ? `${title} ${parts[parts.length - 1]}` : 'there';
  }
  return parts[0];
}

export function compose(
  c: Classification,
  ctx: { contactName: string; company?: string | null; agentName: string; leadRef: string },
): Omit<Draft, 'guardrails'> {
  const first = salutationName(ctx.contactName);
  const market = (c.countryCode && MARKET_NOTES[c.countryCode]) || DEFAULT_MARKET_NOTE;
  const reasoning: string[] = [
    `Intent classified as ${c.intent.replace(/_/g, ' ')} (${Math.round(c.confidence * 100)}% confidence)`,
    c.products.length ? `Matched ${c.products.length} catalogue item(s): ${c.products.map((p) => p.sku).join(', ')}` : 'No specific SKU matched — flagship range offered',
    c.quantity ? `Quantity parsed: ${c.quantity.toLocaleString()} units` : 'No quantity stated',
    c.country ? `Market: ${c.country} (${market.bloc}) — ${market.note}` : 'Market not stated — asked in reply',
  ];

  let subject = `Re: your enquiry — ${COMPANY.shortName} (${ctx.leadRef})`;
  let body: string;
  let suggestedStage: string | undefined;
  let suggestedActions: string[] = [];
  let escalate = false;
  let escalateTo: string | undefined;

  switch (c.intent) {
    case 'price_enquiry':
      subject = `${COMPANY.shortName} indicative offer — ${c.products[0]?.name ?? 'IUD range'} (${ctx.leadRef})`;
      body =
        `Dear ${first},\n\n` +
        `Thank you for your enquiry${c.country ? ` from ${c.country}` : ''}. SMB Corporation of India manufactures copper-bearing and copper-alloy intrauterine devices in our Class 10,000 clean-room facilities at Jogeshwari and Umbergaon, and supplies ${COMPANY.markets}.\n\n` +
        `Indicative commercial terms for the items you mentioned:\n\n${productBlock(c.products, c.quantity)}\n\n` +
        `Terms: FOB Nhava Sheva (CIF available on request) · payment against irrevocable LC at sight or 30% advance / 70% against BL copy · packing in export cartons with batch, manufacturing and expiry data.\n\n` +
        `To issue a firm proforma invoice we need: (1) confirmed quantity and sizes, (2) delivery port, (3) labelling language, and (4) your registration status in ${c.country ?? 'the destination market'}.\n\n` +
        `Regulatory note — ${market.note}\n\n` +
        `A signed proforma invoice supersedes the indicative figures above.`;
      suggestedStage = 'qualified';
      suggestedActions = ['Attach product catalogue + CE certificate', 'Create draft proforma invoice', 'Confirm labelling language'];
      break;

    case 'sample_request':
      subject = `Sample dispatch — ${COMPANY.shortName} (${ctx.leadRef})`;
      body =
        `Dear ${first},\n\n` +
        `Thank you for your interest in evaluating our devices. We are glad to send a sample set for assessment.\n\n` +
        `We will dispatch: ${(c.products.length ? c.products : [CATALOGUE[0], CATALOGUE[2]]).map((p) => `${p.name} (5 pcs)`).join(', ')}, together with the Instructions for Use and the applicable CE certificate.\n\n` +
        `Please confirm the complete courier address, consignee name, telephone number and the name of the regulatory importer of record. Samples are shipped free of charge on a freight-collect basis; please share your DHL/FedEx account number if you have one.\n\n` +
        `Samples are for professional evaluation only and are not intended for resale.`;
      suggestedStage = 'sample';
      suggestedActions = ['Raise sample dispatch note', 'Request courier account number', 'Diarise follow-up in 14 days'];
      break;

    case 'distributor_application':
      subject = `Distribution partnership in ${c.country ?? 'your market'} — ${COMPANY.shortName} (${ctx.leadRef})`;
      body =
        `Dear ${first},\n\n` +
        `Thank you for proposing a distribution partnership${c.country ? ` for ${c.country}` : ''}. SMB has supplied women’s healthcare devices for ${COMPANY.founded}, with ${COMPANY.users} and product registrations in 30 countries.\n\n` +
        `To assess the territory we ask every prospective partner for:\n` +
        `1. Company profile, trade licence and years in medical-device distribution\n` +
        `2. Existing portfolio and the hospital / MoH / NGO channels you serve\n` +
        `3. Regulatory capability — can you hold the registration in ${c.country ?? 'the market'}? ${market.note}\n` +
        `4. Indicative annual volume by SKU and expected first order\n` +
        `5. Warehousing and cold-chain-free storage capacity\n\n` +
        `On receipt we will share our partner terms, the current price list and the document pack (${market.dossier}).`;
      suggestedStage = 'qualified';
      suggestedActions = ['Send partner questionnaire', 'Check territory exclusivity conflicts', 'Flag to regional manager'];
      break;

    case 'registration_docs':
      subject = `Regulatory document pack — ${COMPANY.shortName} (${ctx.leadRef})`;
      body =
        `Dear ${first},\n\n` +
        `Thank you for your request. The following documents are available from our regulatory desk for ${c.country ?? 'your market'}:\n\n` +
        `• ISO 13485:2016 and ISO 14001:2015 certificates\n` +
        `• CE certificate — Class Is devices, EU MDR 2017/745, with Declaration of Conformity\n` +
        `• Free Sale Certificates (Mumbai and Umbergaon units)\n` +
        `• BGMP / ANVISA and MDSAP certificates\n` +
        `• Health Canada device licences (TCu 380A 95711, TCu 380Ag 97877, probe 96894, thread retriever 96893, insertion kit 112173, removal kit 112099)\n` +
        `• UNFPA prequalification listing\n` +
        `• Batch-specific Certificates of Analysis and the technical file summary under NDA\n\n` +
        `For your market: ${market.note} Typically required: ${market.dossier}.\n\n` +
        `Please confirm whether you need documents legalised or apostilled, and in which language — our regulatory affairs team will confirm issue dates before anything is submitted on your behalf.`;
      suggestedActions = ['Share document pack from portal', 'Confirm legalisation requirement', 'Log dossier request with RA'];
      break;

    case 'tender':
      subject = `Tender participation — ${c.country ?? 'procurement'} (${ctx.leadRef})`;
      escalate = true;
      escalateTo = 'Export Head — tender desk';
      body =
        `Dear ${first},\n\n` +
        `Thank you for sharing the procurement opportunity. SMB is UNFPA prequalified and has supplied national family-planning programmes across ${COMPANY.markets}, so we are able to participate.\n\n` +
        `Our tender desk is reviewing the documents and will respond with the completed submission pack. So that we meet the deadline, please confirm:\n` +
        `• The closing date and submission portal\n` +
        `• Lot structure, quantities and the required delivery schedule\n` +
        `• Bid security / performance guarantee format\n` +
        `• Whether a local agent registration is mandatory\n\n` +
        `A named member of our export team will be in touch directly — commercial terms for tenders are issued by our Export Head, not from this desk.`;
      suggestedStage = 'registration';
      suggestedActions = ['Assign to tender desk', 'Download tender documents', 'Check bid-bond capacity', 'Diarise closing date'];
      break;

    case 'order_status':
      subject = `Shipment update (${ctx.leadRef})`;
      body =
        `Dear ${first},\n\n` +
        `Thank you for your message. I have pulled up your account and the logistics desk is confirming the current position of your consignment — airway bill / bill of lading, container number and revised ETA will follow within one working day.\n\n` +
        `If this is urgent, our documentation team can send the shipping documents (invoice, packing list, CoA and certificate of origin) immediately so your clearing agent can begin the filing.\n\n` +
        `Could you confirm the order or proforma reference so we attach the right consignment?`;
      suggestedActions = ['Pull shipment status from logistics', 'Attach shipping documents', 'Confirm ETA with freight forwarder'];
      break;

    case 'complaint':
      subject = `Acknowledgement of your complaint (${ctx.leadRef})`;
      escalate = true;
      escalateTo = 'Quality Assurance — complaint handling';
      body =
        `Dear ${first},\n\n` +
        `Thank you for bringing this to our attention, and I am sorry for the difficulty caused. Your report has been logged and forwarded to our Quality Assurance team, who handle device complaints under our ISO 13485:2016 quality management system.\n\n` +
        `To begin the investigation we need:\n` +
        `• Batch / lot number and expiry date printed on the pouch\n` +
        `• Quantity affected and the date the issue was observed\n` +
        `• Photographs of the pouch, label and the device if available\n` +
        `• Whether any patient was involved — this determines our vigilance reporting obligations\n\n` +
        `A QA engineer will contact you directly with the complaint reference. No commercial or technical conclusion is offered in this acknowledgement; the investigation outcome will come from QA in writing.`;
      suggestedActions = ['Raise QA complaint ticket', 'Request batch number and photographs', 'Check vigilance reportability', 'Quarantine-check batch records'];
      break;

    case 'clinical':
      subject = `Your clinical question (${ctx.leadRef})`;
      escalate = true;
      escalateTo = 'Medical Affairs';
      body =
        `Dear ${first},\n\n` +
        `Thank you for writing in. Questions about insertion technique, side effects or individual patients are answered by our medical affairs contact rather than by the sales desk, and the Instructions for Use supplied with every device remain the authoritative reference for healthcare professionals.\n\n` +
        `I am forwarding your question to that team and attaching the IFU and the published clinical studies for the relevant device. Clinical decisions for an individual patient must rest with the treating healthcare professional.`;
      suggestedActions = ['Forward to medical affairs', 'Attach IFU + clinical studies'];
      break;

    case 'training':
      subject = `Training and clinical resources (${ctx.leadRef})`;
      body =
        `Dear ${first},\n\n` +
        `Thank you for your interest in training support. We can provide the Instructions for Use, insertion and removal technique videos, the Pocket IUD Training Model for provider workshops, and our published clinical studies.\n\n` +
        `We also run online sessions for provider teams. If you let me know the number of participants, their roles and your preferred time zone, I will propose dates.`;
      suggestedActions = ['Share training pack', 'Propose webinar dates'];
      break;

    default:
      body =
        `Dear ${first},\n\n` +
        `Thank you for contacting SMB Corporation of India. We manufacture copper-bearing and copper-alloy intrauterine devices, IUD insertion and removal accessories, and allied gynaecology disposables, and we supply ${COMPANY.markets}.\n\n` +
        `So that the right colleague replies in detail, could you confirm:\n` +
        `• Which products you are interested in\n` +
        `• Indicative quantities\n` +
        `• The destination market\n` +
        `• Whether you are a distributor, hospital, NGO or government buyer\n\n` +
        `Our catalogue and certification pack are attached in the meantime.`;
      suggestedActions = ['Qualify requirement', 'Send catalogue'];
  }

  if (c.language !== 'English') {
    body += `\n\n(Note: your message was received in ${c.language}. A ${c.language}-speaking colleague will follow up — this reply is in English so nothing is lost in translation.)`;
    reasoning.push(`Inbound language detected as ${c.language} — flagged for a native-language follow-up`);
  }

  body += SIGNOFF(ctx.agentName);

  return {
    intent: c.intent,
    confidence: c.confidence,
    subject,
    body,
    autoSend: false,
    escalate,
    escalateTo,
    suggestedStage,
    suggestedActions,
    model: 'smb-rules-v1',
    reasoning,
  };
}

/* ── public entry point ───────────────────────────────────────────────────── */

export interface DraftOptions {
  text: string;
  contactName: string;
  company?: string | null;
  country?: string | null;
  agentName: string;
  leadRef: string;
  autoSendThreshold?: number;
}

export async function draftReply(opts: DraftOptions): Promise<Draft> {
  const c = classify(opts.text, { country: opts.country, company: opts.company });
  const base = compose(c, {
    contactName: opts.contactName,
    company: opts.company,
    agentName: opts.agentName,
    leadRef: opts.leadRef,
  });

  let body = base.body;
  let model = base.model;

  if (process.env.AI_MODE === 'claude' && process.env.ANTHROPIC_API_KEY) {
    try {
      const { writeWithClaude } = await import('./claude.ts');
      const written = await writeWithClaude({ classification: c, scaffold: base, opts });
      if (written) {
        body = written.body;
        model = written.model;
        base.reasoning.push('Body rewritten by Claude using the classifier output as grounded context');
      }
    } catch (err) {
      base.reasoning.push(`Claude call failed (${(err as Error).message}) — fell back to the built-in composer`);
    }
  }

  const guardrails = applyGuardrails(c, body);
  const threshold = opts.autoSendThreshold ?? 0.78;
  const blocked = guardrails.some(
    (g) => g.triggered && ['no_clinical_advice', 'complaint_to_qa', 'tender_to_human'].includes(g.id),
  );
  const autoSend = !blocked && !base.escalate && c.confidence >= threshold;

  return { ...base, body, model, guardrails, autoSend };
}
