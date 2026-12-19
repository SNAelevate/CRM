import { useState } from 'react';
import clsx from 'clsx';
import {
  Ship, FileText, LifeBuoy, MessageSquarePlus, ShieldCheck, Download, Send,
  CheckCircle2, Clock, LogOut, Package, BookOpen, FileCheck2, Receipt,
} from 'lucide-react';
import { api } from '../lib/api';
import { useFetch } from '../lib/stream';
import { usd, num, relTime, longDate, titleCase, untilTime } from '../lib/format';
import { useAuth } from '../lib/auth';
import { BrandLockup } from '../components/Brand';
import { Avatar, Badge, Button, Card, CardHead, EmptyState, Field, Modal, Skeleton, Tabs, inputClass, CopyChip } from '../components/ui';
import { StatTile } from '../components/StatTile';

interface PortalData {
  account: Record<string, any>;
  owner: { name: string; title: string; email: string; phone: string; initials: string } | null;
  stats: { open_enquiries: number; active_shipments: number; open_tickets: number; ordered_usd: number };
  enquiries: Array<Record<string, any>>;
  orders: Array<Record<string, any>>;
  tickets: Array<Record<string, any>>;
  documents: Array<Record<string, any>>;
}

/** Account tiers, written the way the partner would recognise them. */
const TIER_LABEL: Record<string, string> = {
  key: 'key account', growth: 'growth account', standard: 'standard account', watch: 'under review',
};

const DOC_ICON: Record<string, typeof FileText> = {
  certificate: ShieldCheck, coa: FileCheck2, ifu: BookOpen, invoice: Receipt, packing_list: FileText, catalogue: BookOpen,
};

export function Portal() {
  const { user, signOut } = useAuth();
  const [tab, setTab] = useState<'overview' | 'orders' | 'documents' | 'support'>('overview');
  const [enquiryOpen, setEnquiryOpen] = useState(false);
  const [ticketOpen, setTicketOpen] = useState(false);
  const data = useFetch(() => api.get<PortalData>('/portal/overview'), []);

  const d = data.data;

  return (
    <div className="min-h-full bg-ink-50">
      {/* ── portal header ─────────────────────────────────────────────────── */}
      <header className="border-b border-ink-100 bg-white">
        <div className="mx-auto flex max-w-[1180px] items-center gap-4 px-4 py-3 lg:px-6">
          <BrandLockup subtitle="Partner portal" />
          <div className="ml-auto flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <div className="text-[12.5px] font-medium text-ink-900">{user?.name}</div>
              <div className="text-[11px] text-ink-400">{d?.account?.name}</div>
            </div>
            <Avatar initials={user?.initials} name={user?.name} size={30} tone="ink" />
            <Button size="sm" onClick={() => void signOut()}><LogOut size={12} /> Sign out</Button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-[1180px] space-y-5 px-4 py-5 lg:px-6">
        {data.loading || !d ? (
          <div className="space-y-4">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-32" />)}</div>
        ) : (
          <>
            {/* account strip */}
            <Card className="flex flex-wrap items-start gap-5 p-4">
              <div className="min-w-0 flex-1">
                <h1 className="text-[17px] font-semibold tracking-[-0.01em] text-ink-900">{d.account.name}</h1>
                <p className="mt-0.5 text-[12.5px] text-ink-500">
                  {d.account.city}, {d.account.country} · {titleCase(d.account.type)} · {TIER_LABEL[d.account.tier as string] ?? `tier ${d.account.tier}`}
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <Badge tone={/^Registered|CE|UNFPA/.test(d.account.registration_status ?? '') ? 'good' : 'warn'}>
                    <ShieldCheck size={11} /> {d.account.registration_status}
                  </Badge>
                  <Badge tone="neutral">{d.account.incoterm}</Badge>
                  <Badge tone="neutral">{d.account.payment_terms}</Badge>
                </div>
              </div>

              <div className="flex shrink-0 flex-col items-end gap-3">
              {d.owner ? (
                <div className="w-full rounded-lg bg-ink-50 p-3">
                  <div className="micro mb-1.5">Your SMB contact</div>
                  <div className="flex items-center gap-2.5">
                    <Avatar initials={d.owner.initials} name={d.owner.name} size={32} />
                    <div>
                      <div className="text-[12.5px] font-medium text-ink-900">{d.owner.name}</div>
                      <div className="text-[11px] text-ink-400">{d.owner.title}</div>
                      <div className="text-[11px] text-brand-600">{d.owner.email}</div>
                    </div>
                  </div>
                </div>
              ) : null}

                <div className="flex gap-2">
                  <Button variant="primary" onClick={() => setEnquiryOpen(true)}><MessageSquarePlus size={13} /> New enquiry</Button>
                  <Button onClick={() => setTicketOpen(true)}><LifeBuoy size={13} /> Raise a ticket</Button>
                </div>
              </div>
            </Card>

            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <StatTile label="Open enquiries" value={d.stats.open_enquiries} tone="brand" />
              <StatTile label="Active shipments" value={d.stats.active_shipments} />
              <StatTile label="Open tickets" value={d.stats.open_tickets} tone={d.stats.open_tickets ? 'warn' : 'good'} />
              <StatTile label="Ordered to date" value={usd(d.stats.ordered_usd, { compact: true })} tone="good" />
            </div>

            <Tabs
              value={tab}
              onChange={setTab}
              items={[
                { id: 'overview' as const, label: 'Enquiries', count: d.enquiries.length },
                { id: 'orders' as const, label: 'Orders & shipments', count: d.orders.length },
                { id: 'documents' as const, label: 'Documents', count: d.documents.length },
                { id: 'support' as const, label: 'Support', count: d.tickets.length },
              ]}
            />

            {tab === 'overview' ? (
              <Card>
                <CardHead title="Your enquiries" hint="Everything you have raised with the export desk, with its current position" />
                {d.enquiries.length === 0 ? (
                  <EmptyState title="No enquiries yet" hint="Raise one and the export desk will reply within four working hours." />
                ) : (
                  <div className="divide-y divide-ink-50">
                    {d.enquiries.map((e) => (
                      <div key={e.id} className="flex flex-wrap items-start gap-3 px-4 py-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <CopyChip value={e.ref} />
                            <span className="text-[13px] font-medium text-ink-900">{e.subject}</span>
                            <Badge tone={e.status === 'won' ? 'good' : e.status === 'lost' ? 'crit' : 'brand'}>{titleCase(e.stage)}</Badge>
                          </div>
                          <div className="mt-1 flex flex-wrap gap-x-3 text-[11.5px] text-ink-400">
                            <span>raised {relTime(e.created_at)}</span>
                            <span>last update {relTime(e.last_activity_at)}</span>
                            {e.next_action ? <span className="text-brand-600">next: {e.next_action}</span> : null}
                          </div>
                        </div>
                        <span className="tnum shrink-0 text-[13px] font-semibold text-ink-900">{usd(e.value_usd)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            ) : tab === 'orders' ? (
              <Card>
                <CardHead title="Orders and shipments" hint="Live position of every proforma and consignment" />
                <div className="divide-y divide-ink-50">
                  {d.orders.map((o) => (
                    <div key={o.ref} className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="tnum text-[12.5px] font-semibold text-ink-900">{o.ref}</span>
                        <Badge tone={o.type === 'order' ? 'brand' : 'neutral'}>{titleCase(o.type)}</Badge>
                        <Badge tone={['delivered', 'closed'].includes(o.status) ? 'good' : o.status === 'shipped' ? 'brand' : 'warn'}>{titleCase(o.status)}</Badge>
                        <span className="tnum ml-auto text-[13px] font-semibold text-ink-900">{usd(o.total_usd)}</span>
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-ink-400">
                        <span>{o.incoterm} → {o.destination}</span>
                        {o.awb ? <span className="tnum">AWB/BL {o.awb} · {o.carrier}</span> : null}
                        {o.eta ? <span className="text-ink-600">ETA {longDate(o.eta)}</span> : null}
                        {o.valid_until ? <span>valid to {longDate(o.valid_until)}</span> : null}
                      </div>
                      {(o.items as Array<Record<string, any>>)?.length ? (
                        <div className="mt-1.5 flex items-center gap-1.5 text-[11.5px] text-ink-500">
                          <Package size={11} />
                          {(o.items as Array<Record<string, any>>).map((i) => `${num(i.qty)} × ${i.name}`).join(' · ')}
                        </div>
                      ) : null}
                      {['in_production', 'shipped', 'delivered'].includes(o.status) ? (
                        <ShipmentTrack status={o.status} />
                      ) : null}
                    </div>
                  ))}
                </div>
              </Card>
            ) : tab === 'documents' ? (
              <Card>
                <CardHead title="Document library" hint="Certificates, Instructions for Use and the paperwork for your consignments" />
                <div className="divide-y divide-ink-50">
                  {d.documents.map((doc) => {
                    const Icon = DOC_ICON[doc.type] ?? FileText;
                    const expiring = doc.expires_at && Date.parse(doc.expires_at) - Date.now() < 90 * 86_400_000;
                    return (
                      <div key={doc.id} className="flex items-center gap-3 px-4 py-2.5">
                        <Icon size={15} className="shrink-0 text-ink-300" />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[12.5px] text-ink-900">{doc.name}</div>
                          <div className="text-[11px] text-ink-400">
                            issued {longDate(doc.issued_at)}{doc.expires_at ? ` · expires ${longDate(doc.expires_at)}` : ''}
                          </div>
                        </div>
                        {expiring ? <Badge tone="warn">renewal due</Badge> : null}
                        <button className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11.5px] font-medium text-brand-600 hover:bg-brand-50">
                          <Download size={12} /> Download
                        </button>
                      </div>
                    );
                  })}
                </div>
              </Card>
            ) : (
              <Card>
                <CardHead title="Support tickets" hint="Product complaints are investigated under SMB's ISO 13485 quality system" />
                {d.tickets.length === 0 ? (
                  <EmptyState title="No open tickets" hint="Raise one if a consignment, document or device needs attention." />
                ) : (
                  <div className="divide-y divide-ink-50">
                    {d.tickets.map((t) => {
                      const sla = untilTime(t.sla_due_at);
                      const resolved = ['resolved', 'closed'].includes(t.status);
                      return (
                        <div key={t.ref} className="flex flex-wrap items-start gap-3 px-4 py-3">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <CopyChip value={t.ref} />
                              <span className="text-[12.5px] font-medium text-ink-900">{t.subject}</span>
                              {t.capa_ref ? <Badge tone="neutral">{t.capa_ref}</Badge> : null}
                            </div>
                            <div className="mt-1 flex flex-wrap gap-x-3 text-[11.5px] text-ink-400">
                              <span>{titleCase(t.category)}</span>
                              <span>raised {relTime(t.created_at)}</span>
                              {!resolved ? <span className={sla.overdue ? 'text-crit-600' : ''}>response {sla.label}</span> : null}
                            </div>
                          </div>
                          <Badge tone={resolved ? 'good' : t.status === 'awaiting_customer' ? 'warn' : 'brand'}>
                            {resolved ? <CheckCircle2 size={11} /> : <Clock size={11} />} {titleCase(t.status)}
                          </Badge>
                        </div>
                      );
                    })}
                  </div>
                )}
              </Card>
            )}
          </>
        )}
      </div>

      <NewEnquiry open={enquiryOpen} onClose={() => setEnquiryOpen(false)} onDone={() => { setEnquiryOpen(false); data.reload(); }} />
      <NewTicket open={ticketOpen} onClose={() => setTicketOpen(false)} onDone={() => { setTicketOpen(false); data.reload(); }} />
    </div>
  );
}

function ShipmentTrack({ status }: { status: string }) {
  const steps = ['in_production', 'shipped', 'delivered'];
  const labels = ['In production', 'In transit', 'Delivered'];
  const current = steps.indexOf(status);
  return (
    <div className="mt-3 flex items-center gap-1.5">
      {labels.map((l, i) => (
        <div key={l} className="flex flex-1 items-center gap-1.5">
          <span className={clsx('grid h-5 w-5 shrink-0 place-items-center rounded-full text-[10px] font-semibold',
            i <= current ? 'bg-brand-500 text-white' : 'bg-ink-100 text-ink-400')}>
            {i <= current ? <CheckCircle2 size={11} /> : i + 1}
          </span>
          <span className={clsx('text-[11px]', i <= current ? 'font-medium text-ink-700' : 'text-ink-400')}>{l}</span>
          {i < labels.length - 1 ? <span className={clsx('h-[2px] flex-1 rounded', i < current ? 'bg-brand-500' : 'bg-ink-100')} /> : null}
        </div>
      ))}
    </div>
  );
}

function NewEnquiry({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void }) {
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [ref, setRef] = useState<string | null>(null);

  const submit = async () => {
    setBusy(true);
    try {
      const res = await api.post<{ ref: string }>('/portal/enquiries', { subject, body });
      setRef(res.ref);
      setSubject('');
      setBody('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={() => { setRef(null); onClose(); }} title="Raise a new enquiry">
      {ref ? (
        <div className="text-center">
          <CheckCircle2 size={28} className="mx-auto text-good-600" />
          <p className="mt-2 text-[13px] font-medium text-ink-900">Enquiry {ref} received</p>
          <p className="mt-1 text-[12px] text-ink-500">
            It is already with the export desk — you will have a reply within four working hours.
          </p>
          <Button variant="primary" className="mt-4" onClick={() => { setRef(null); onDone(); }}>Done</Button>
        </div>
      ) : (
        <div className="space-y-3">
          <Field label="Subject">
            <input className={inputClass} value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Reorder — TCu 380A, Q2" />
          </Field>
          <Field label="What do you need?" hint="Quantities, destination port and labelling language help us quote first time.">
            <textarea className={clsx(inputClass, 'resize-y')} rows={5} value={body} onChange={(e) => setBody(e.target.value)}
              placeholder="We need 300,000 pcs TCu 380A CIF Santos, plus the batch CoA for customs." />
          </Field>
          <div className="flex justify-end gap-2">
            <Button onClick={onClose}>Cancel</Button>
            <Button variant="primary" disabled={busy || !subject.trim() || !body.trim()} onClick={() => void submit()}>
              <Send size={12} /> {busy ? 'Sending…' : 'Send enquiry'}
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}

function NewTicket({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void }) {
  const [form, setForm] = useState({ subject: '', category: 'documentation', description: '', batch_ref: '' });
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ref: string; capa: boolean } | null>(null);

  const submit = async () => {
    setBusy(true);
    try {
      setResult(await api.post<{ ref: string; capa: boolean }>('/portal/tickets', form));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={() => { setResult(null); onClose(); }} title="Raise a support ticket">
      {result ? (
        <div className="text-center">
          <CheckCircle2 size={28} className="mx-auto text-good-600" />
          <p className="mt-2 text-[13px] font-medium text-ink-900">Ticket {result.ref} raised</p>
          <p className="mt-1 text-[12px] text-ink-500">
            {result.capa
              ? 'Your complaint has been routed to Quality Assurance and a CAPA reference opened under SMB’s ISO 13485 system. A QA engineer will contact you directly.'
              : 'The team handling this category has been notified.'}
          </p>
          <Button variant="primary" className="mt-4" onClick={() => { setResult(null); onDone(); }}>Done</Button>
        </div>
      ) : (
        <div className="space-y-3">
          <Field label="Category">
            <select className={inputClass} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
              <option value="documentation">Documentation — CoA, invoice, packing list</option>
              <option value="regulatory">Regulatory — registration, labelling, UDI</option>
              <option value="logistics">Logistics — shipment, port, inspection</option>
              <option value="order">Order or invoice query</option>
              <option value="training">Training and clinical resources</option>
              <option value="product_complaint">Product complaint</option>
            </select>
          </Field>
          <Field label="Subject">
            <input className={inputClass} value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} />
          </Field>
          {form.category === 'product_complaint' ? (
            <Field label="Batch / lot number" hint="Printed on the pouch — the investigation cannot start without it.">
              <input className={inputClass} value={form.batch_ref} onChange={(e) => setForm({ ...form, batch_ref: e.target.value })} placeholder="IUD-25-1140" />
            </Field>
          ) : null}
          <Field label="Details">
            <textarea className={clsx(inputClass, 'resize-y')} rows={4} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </Field>
          <div className="flex justify-end gap-2">
            <Button onClick={onClose}>Cancel</Button>
            <Button variant="primary" disabled={busy || !form.subject.trim()} onClick={() => void submit()}>
              {busy ? 'Submitting…' : 'Raise ticket'}
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
