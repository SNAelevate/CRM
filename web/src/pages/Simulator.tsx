import { useState } from 'react';
import clsx from 'clsx';
import {
  Radio, MessageSquare, Mail, Globe, Play, CheckCircle2, SkipForward, ShieldCheck,
  AlertOctagon, Bot, Timer, ArrowRight,
} from 'lucide-react';
import { api } from '../lib/api';
import { useStages, stageShort } from '../lib/stages';
import { useFetch } from '../lib/stream';
import { titleCase, usd, num } from '../lib/format';
import { CHANNEL_COLOUR } from '../lib/viz';
import { Badge, Button, Card, CardHead, Field, inputClass, Skeleton } from '../components/ui';
import { DealDrawer } from '../components/DealDrawer';

interface Scenario {
  id: string; label: string; channel: string; name: string; company: string;
  country: string; text: string; expect: string;
}

interface Result {
  id: string; ref: string; elapsedMs: number;
  classification: {
    intent: string; confidence: number; quantity: number | null; country: string | null;
    buyerType: string; language: string; urgency: string; signals: string[];
    products: Array<{ sku: string; name: string; moq: number; leadTimeDays: number }>;
  };
  lead: Record<string, any>;
  runs: Array<{ automation_name: string; outcome: string; detail: string; duration_ms: number }>;
  messages: Array<Record<string, any>>;
  scenario: Scenario | null;
}

const ICONS: Record<string, typeof Mail> = { whatsapp: MessageSquare, email: Mail, webform: Globe };

export function Simulator() {
  const stages = useStages();
  const scenarios = useFetch(() => api.get<{ scenarios: Scenario[] }>('/simulate/scenarios'), []);
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  const [form, setForm] = useState({ channel: 'whatsapp', name: '', company: '', country: '', text: '' });

  const run = async (payload: Record<string, unknown>, key: string) => {
    setBusy(key);
    try {
      setResult(await api.post<Result>('/simulate/inbound', payload));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-5 p-4 lg:p-5">
      <Card className="flex flex-wrap items-start gap-4 p-4">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-600"><Radio size={18} /></span>
        <div className="max-w-2xl">
          <h2 className="text-[14.5px] font-semibold text-ink-900">Channel simulator</h2>
          <p className="mt-0.5 text-[12.5px] leading-relaxed text-ink-500">
            Pushes a message through the same intake path the production webhooks use — classify, assign,
            start the SLA clock, score, draft, escalate. In production,
            <code className="mx-1 rounded bg-ink-100 px-1 py-0.5 text-[11.5px]">POST /api/simulate/webhooks/whatsapp</code>
            receives the WhatsApp Business Cloud payload and
            <code className="mx-1 rounded bg-ink-100 px-1 py-0.5 text-[11.5px]">/webhooks/webform</code>
            receives the website enquiry form. Nothing here leaves the demo database.
          </p>
        </div>
      </Card>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
        <div className="space-y-4">
          <Card>
            <CardHead title="Scripted scenarios" hint="Each one exercises a different branch of the routing policy" />
            {scenarios.loading ? (
              <div className="space-y-2 p-4">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-16" />)}</div>
            ) : (
              <div className="divide-y divide-ink-50">
                {(scenarios.data?.scenarios ?? []).map((s) => {
                  const Icon = ICONS[s.channel] ?? Mail;
                  return (
                    <div key={s.id} className="px-4 py-3">
                      <div className="flex items-start gap-2.5">
                        <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded"
                          style={{ background: `${CHANNEL_COLOUR[s.channel]}14`, color: CHANNEL_COLOUR[s.channel] }}>
                          <Icon size={12} />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="text-[12.5px] font-medium text-ink-900">{s.label}</div>
                          <p className="mt-0.5 line-clamp-2 text-[11.5px] leading-snug text-ink-400">“{s.text}”</p>
                          <p className="mt-1 text-[11px] leading-snug text-brand-700">{s.expect}</p>
                        </div>
                        <Button size="sm" variant="primary" disabled={busy === s.id} onClick={() => void run({ scenario: s.id }, s.id)}>
                          <Play size={11} /> {busy === s.id ? '…' : 'Send'}
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          <Card>
            <CardHead title="Compose your own" hint="Type anything — the classifier has no scripted answers" />
            <div className="space-y-3 px-4 pb-4">
              <Field label="Channel">
                <div className="flex gap-1.5">
                  {['whatsapp', 'email', 'webform'].map((c) => (
                    <button
                      key={c}
                      onClick={() => setForm((f) => ({ ...f, channel: c }))}
                      className={clsx(
                        'flex-1 rounded-md px-2 py-1.5 text-[12px] font-medium transition-colors',
                        form.channel === c ? 'bg-brand-500 text-white' : 'bg-ink-100 text-ink-600 hover:bg-ink-200',
                      )}
                    >
                      {c === 'webform' ? 'Website form' : titleCase(c)}
                    </button>
                  ))}
                </div>
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Contact name"><input className={inputClass} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Ayşe Kaya" /></Field>
                <Field label="Company"><input className={inputClass} value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} placeholder="Medikal Ltd" /></Field>
              </div>
              <Field label="Country" hint="Optional — the classifier also infers it from the text">
                <input className={inputClass} value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value })} placeholder="Turkey" />
              </Field>
              <Field label="Message">
                <textarea
                  className={clsx(inputClass, 'resize-y')}
                  rows={4}
                  value={form.text}
                  onChange={(e) => setForm({ ...form, text: e.target.value })}
                  placeholder="We need 250,000 Copper T 380A for our ministry programme. What is your CIF price and do you hold ANVISA approval?"
                />
              </Field>
              <Button
                variant="primary"
                className="w-full"
                disabled={busy === 'custom' || !form.text.trim()}
                onClick={() => void run({ ...form, name: form.name || 'Prospect' }, 'custom')}
              >
                <ArrowRight size={13} /> {busy === 'custom' ? 'Processing…' : 'Send into the CRM'}
              </Button>
            </div>
          </Card>
        </div>

        <div>
          {!result ? (
            <Card className="grid h-full min-h-[340px] place-items-center p-8 text-center">
              <div className="max-w-sm">
                <Radio size={22} className="mx-auto text-ink-300" />
                <p className="mt-3 text-[13px] font-medium text-ink-600">Send a message to watch the pipeline run</p>
                <p className="mt-1 text-[12px] text-ink-400">
                  You will see the classification, every automation that evaluated the enquiry, and the reply
                  the agent produced — with the guardrails that applied.
                </p>
              </div>
            </Card>
          ) : (
            <div className="space-y-4">
              <Card className="p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="good"><CheckCircle2 size={11} /> Processed in {result.elapsedMs} ms</Badge>
                  <button onClick={() => setOpen(result.id)} className="tnum text-[12.5px] font-semibold text-brand-600 hover:underline">{result.ref}</button>
                  <Badge tone="brand">{stageShort(stages, result.lead.stage)}</Badge>
                  {result.lead.escalated ? <Badge tone="crit">Escalated</Badge> : null}
                  <Button size="sm" className="ml-auto" onClick={() => setOpen(result.id)}>Open the deal</Button>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-x-5 gap-y-2.5 border-t border-ink-100 pt-3 sm:grid-cols-4">
                  <Detail label="Intent" value={titleCase(result.classification.intent)} />
                  <Detail label="Confidence" value={`${Math.round(result.classification.confidence * 100)}%`} />
                  <Detail label="Market" value={result.classification.country ?? 'not stated'} />
                  <Detail label="Buyer type" value={titleCase(result.classification.buyerType)} />
                  <Detail label="Quantity" value={result.classification.quantity ? `${num(result.classification.quantity)} units` : 'not stated'} />
                  <Detail label="Language" value={result.classification.language} />
                  <Detail label="Urgency" value={titleCase(result.classification.urgency)} />
                  <Detail label="Deal value" value={usd(result.lead.value_usd)} />
                </div>

                {result.classification.products.length ? (
                  <div className="mt-3 border-t border-ink-100 pt-3">
                    <div className="micro mb-1.5">Catalogue items matched</div>
                    <div className="flex flex-wrap gap-1.5">
                      {result.classification.products.map((p) => (
                        <span key={p.sku} className="rounded-md bg-brand-50 px-2 py-1 text-[11.5px] text-brand-700">
                          {p.name} <span className="text-brand-500/70">· MOQ {num(p.moq)} · {p.leadTimeDays}d</span>
                        </span>
                      ))}
                    </div>
                  </div>
                ) : null}

                {result.classification.signals.length ? (
                  <details className="mt-3 border-t border-ink-100 pt-2.5">
                    <summary className="cursor-pointer text-[11.5px] font-medium text-brand-600">Why it classified this way</summary>
                    <ul className="mt-1.5 space-y-1">
                      {result.classification.signals.map((s, i) => (
                        <li key={i} className="text-[11.5px] text-ink-500">· {s}</li>
                      ))}
                    </ul>
                  </details>
                ) : null}
              </Card>

              <Card>
                <CardHead title="Automations evaluated" hint="In priority order — skipped rules are shown so the routing is auditable" />
                <div className="divide-y divide-ink-50">
                  {result.runs.map((r, i) => {
                    const Icon = r.outcome === 'skipped' ? SkipForward : r.outcome === 'failed' ? AlertOctagon : r.outcome === 'escalated' ? ShieldCheck : CheckCircle2;
                    const tone = r.outcome === 'skipped' ? 'text-ink-300' : r.outcome === 'failed' ? 'text-crit-600' : r.outcome === 'escalated' ? 'text-warn-600' : 'text-good-600';
                    return (
                      <div key={i} className={clsx('flex items-start gap-2.5 px-4 py-2.5', r.outcome === 'skipped' && 'opacity-55')}>
                        <Icon size={14} className={clsx('mt-0.5 shrink-0', tone)} />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-baseline gap-2">
                            <span className="text-[12.5px] font-medium text-ink-900">{r.automation_name}</span>
                            <Badge tone={r.outcome === 'escalated' ? 'warn' : r.outcome === 'skipped' ? 'neutral' : 'good'}>{r.outcome}</Badge>
                            <span className="tnum ml-auto inline-flex items-center gap-1 text-[11px] text-ink-400"><Timer size={10} />{r.duration_ms} ms</span>
                          </div>
                          <p className="text-[11.5px] leading-snug text-ink-500">{r.detail}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </Card>

              {result.messages.filter((m) => m.direction === 'out').map((m) => (
                <Card key={m.id}>
                  <CardHead
                    title={<span className="flex items-center gap-2"><Bot size={14} className="text-accent-500" />{m.delivery === 'sent' ? 'Reply sent automatically' : 'Reply drafted, held for approval'}</span>}
                    hint={m.subject}
                    right={<Badge tone={m.delivery === 'sent' ? 'good' : 'warn'}>{m.delivery === 'sent' ? 'auto-sent' : 'awaiting approval'}</Badge>}
                  />
                  <pre className="whitespace-pre-wrap px-4 pb-4 font-sans text-[12.5px] leading-relaxed text-ink-700">{m.body}</pre>
                </Card>
              ))}
            </div>
          )}
        </div>
      </div>

      <DealDrawer dealId={open} onClose={() => setOpen(null)} />
    </div>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <div className="micro">{label}</div>
      <div className="truncate text-[12.5px] font-medium text-ink-900">{value}</div>
    </div>
  );
}
