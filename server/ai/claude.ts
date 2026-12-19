/**
 * Optional live-model adapter.
 *
 * The CRM is fully functional without it: the built-in composer is deterministic
 * and runs offline. When ANTHROPIC_API_KEY is present and AI_MODE=claude, the
 * classifier output is handed to a Claude model as grounded context and the
 * model writes the prose. The classifier, the guardrails and the escalation
 * rules stay in our code — the model only writes the body.
 */

import type { Classification, Draft, DraftOptions } from './agent.ts';
import { COMPANY } from './knowledge.ts';

const API = 'https://api.anthropic.com/v1/messages';

export async function writeWithClaude(input: {
  classification: Classification;
  scaffold: Omit<Draft, 'guardrails'>;
  opts: DraftOptions;
}): Promise<{ body: string; model: string } | null> {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return null;
  const model = process.env.AI_MODEL || 'claude-sonnet-5-5';
  const { classification: c, scaffold, opts } = input;

  const system = [
    `You write replies for the export sales desk of ${COMPANY.legalName}, a medical-device manufacturer of copper-bearing intrauterine devices and gynaecology accessories.`,
    `Facts you may rely on: ${COMPANY.markets}; certifications ${COMPANY.certifications.join(', ')}; plants at ${COMPANY.plants.join(' and ')}; ${COMPANY.cleanroom}.`,
    'Rules you must not break:',
    '1. Never give clinical or patient-specific advice. Refer to the Instructions for Use and the treating healthcare professional.',
    '2. Never commit a firm price. Indicative figures only, superseded by a countersigned proforma invoice.',
    '3. Never promise a regulatory approval date.',
    '4. Never invent a certificate, licence number, registration or batch record.',
    '5. Keep to the facts supplied below. If something is unknown, ask for it instead of assuming.',
    'Write in British English, plain and businesslike. No marketing adjectives, no emoji, no bullet-point padding. Sign off exactly as given.',
  ].join('\n');

  const prompt = [
    `Inbound message (channel: ${opts.text.length > 400 ? 'email' : 'messaging'}):\n"""\n${opts.text}\n"""`,
    ``,
    `Structured context from our classifier:`,
    `- Intent: ${c.intent}`,
    `- Confidence: ${c.confidence}`,
    `- Contact: ${opts.contactName}${opts.company ? ` at ${opts.company}` : ''}`,
    `- Market: ${c.country ?? 'not stated'}`,
    `- Buyer type: ${c.buyerType}`,
    `- Quantity: ${c.quantity?.toLocaleString() ?? 'not stated'}`,
    `- Matched catalogue items:\n${c.products.map((p) => `  • ${p.name} [${p.sku}] MOQ ${p.moq.toLocaleString()} ${p.unit}s, lead time ${p.leadTimeDays} days, approvals: ${p.approvals.join('; ')}`).join('\n') || '  (none matched)'}`,
    ``,
    `Our approved reply scaffold for this intent — keep every factual element, improve the prose and tailor it to the message:`,
    `"""\n${scaffold.body}\n"""`,
    ``,
    `Return only the reply body, ready to send.`,
  ].join('\n');

  const res = await fetch(API, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': key,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model,
      max_tokens: 1400,
      system,
      messages: [{ role: 'user', content: prompt }],
    }),
  });

  if (!res.ok) throw new Error(`${res.status} ${await res.text().catch(() => '')}`.slice(0, 180));
  const data = (await res.json()) as { content?: Array<{ type: string; text?: string }> };
  const body = (data.content ?? []).filter((b) => b.type === 'text').map((b) => b.text).join('').trim();
  return body ? { body, model } : null;
}
