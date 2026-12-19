import { useState } from 'react';
import clsx from 'clsx';
import {
  Building2, FileText, FolderOpen, Ship, Download, ShieldCheck, FileCheck2, BookOpen, Receipt,
} from 'lucide-react';
import { api } from '../lib/api';
import { useFetch } from '../lib/stream';
import { usd, num, relTime, longDate, titleCase } from '../lib/format';
import { Avatar, Badge, Card, CardHead, EmptyState, Meter, Skeleton, Tabs } from '../components/ui';
import { StatTile } from '../components/StatTile';

/* ── accounts ─────────────────────────────────────────────────────────────── */

export function Accounts({ revision }: { revision: number }) {
  const data = useFetch(() => api.get<{ accounts: Array<Record<string, any>> }>('/workspace/accounts'), [revision]);
  const accounts = data.data?.accounts ?? [];

  const byType = (t: string) => accounts.filter((a) => a.type === t).length;

  return (
    <div className="space-y-5 p-4 lg:p-5">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <StatTile label="Accounts" value={accounts.length} tone="brand" />
        <StatTile label="Distributors" value={byType('distributor')} />
        <StatTile label="Ministries & donors" value={byType('ministry') + byType('ngo')} />
        <StatTile label="Hospitals" value={byType('hospital')} />
        <StatTile label="Lifetime value" value={usd(accounts.reduce((t, a) => t + Number(a.lifetime_value_usd ?? 0), 0), { compact: true })} tone="good" />
      </div>

      <Card>
        <CardHead title="Accounts" hint="Registration status is the gate on every first shipment, so it sits beside the commercials" />
        {data.loading ? (
          <div className="space-y-2 p-4">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-12" />)}</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-[12.5px]">
              <thead>
                <tr className="border-y border-ink-100 bg-ink-50/60">
                  {['Account', 'Type', 'Market', 'Registration', 'Open deals', 'Lifetime', 'Health', 'Owner', 'Last order'].map((h, i) => (
                    <th key={h} className={clsx('micro px-3 py-2', [4, 5].includes(i) ? 'text-right' : 'text-left')}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {accounts.map((a) => (
                  <tr key={a.id} className="border-b border-ink-50 last:border-0 hover:bg-brand-50/30">
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2">
                        <span className="grid h-6 w-6 shrink-0 place-items-center rounded bg-ink-100 text-ink-500"><Building2 size={12} /></span>
                        <div className="min-w-0">
                          <div className="truncate font-medium text-ink-900">{a.name}</div>
                          <div className="text-[11px] text-ink-400">{a.city}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-2.5"><Badge tone="neutral">{titleCase(a.type)}</Badge></td>
                    <td className="px-3 py-2.5 text-ink-600">{a.country}<div className="text-[11px] text-ink-400">{a.region}</div></td>
                    <td className="max-w-[230px] px-3 py-2.5">
                      <span className={clsx('line-clamp-2 text-[11.5px]', /^Registered|CE|UNFPA/.test(a.registration_status ?? '') ? 'text-good-600' : /submitted|progress/i.test(a.registration_status ?? '') ? 'text-warn-600' : 'text-crit-600')}>
                        {a.registration_status}
                      </span>
                    </td>
                    <td className="tnum px-3 py-2.5 text-right">
                      <div className="font-medium text-ink-900">{a.open_deals}</div>
                      <div className="text-[11px] text-ink-400">{usd(a.open_usd, { compact: true })}</div>
                    </td>
                    <td className="tnum px-3 py-2.5 text-right font-semibold text-ink-900">{usd(a.lifetime_value_usd, { compact: true })}</td>
                    <td className="px-3 py-2.5">
                      <div className="w-20"><Meter value={a.health} colour={a.health >= 75 ? '#15803d' : a.health >= 55 ? '#b4760e' : '#b9444f'} height={4} /></div>
                      <div className="tnum mt-1 text-[10.5px] text-ink-400">{a.health}/100 · tier {a.tier}</div>
                    </td>
                    <td className="px-3 py-2.5"><Avatar initials={a.owner_initials} name={a.owner_name ?? ''} size={22} /></td>
                    <td className="px-3 py-2.5 text-[11.5px] text-ink-400">{a.last_order_at ? relTime(a.last_order_at) : 'never'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

/* ── quotes & orders ──────────────────────────────────────────────────────── */

export function Orders({ revision }: { revision: number }) {
  const [type, setType] = useState('all');
  const data = useFetch(
    () => api.get<{ orders: Array<Record<string, any>>; summary: Record<string, number> }>(`/workspace/orders?type=${type}`),
    [type, revision],
  );
  const s = data.data?.summary ?? {};

  return (
    <div className="space-y-5 p-4 lg:p-5">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile label="Order book" value={usd(s.order_usd, { compact: true })} tone="good" support="confirmed purchase orders" />
        <StatTile label="Quoted, open" value={usd(s.quoted_usd, { compact: true })} tone="brand" support="proformas and quotations awaiting acceptance" />
        <StatTile label="In production" value={s.in_production ?? '—'} />
        <StatTile label="In transit" value={s.in_transit ?? '—'} support="with the carrier" />
      </div>

      <Card>
        <CardHead
          title="Quotes, proformas and orders"
          hint="One record per commercial document, with the shipment attached once it leaves Nhava Sheva"
          right={
            <Tabs
              value={type}
              onChange={setType}
              items={[
                { id: 'all', label: 'All' },
                { id: 'quotation', label: 'Quotations' },
                { id: 'proforma', label: 'Proformas' },
                { id: 'order', label: 'Orders' },
              ]}
            />
          }
        />
        {data.loading ? (
          <div className="space-y-2 p-4">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-12" />)}</div>
        ) : (
          <div className="divide-y divide-ink-50">
            {(data.data?.orders ?? []).map((o) => (
              <div key={o.id} className="flex flex-wrap items-start gap-3 px-4 py-3">
                <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-md bg-ink-100 text-ink-500">
                  {['shipped', 'delivered'].includes(o.status) ? <Ship size={14} /> : <FileText size={14} />}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="tnum text-[12.5px] font-semibold text-ink-900">{o.ref}</span>
                    <Badge tone={o.type === 'order' ? 'brand' : 'neutral'}>{titleCase(o.type)}</Badge>
                    <Badge tone={['delivered', 'closed'].includes(o.status) ? 'good' : o.status === 'shipped' ? 'brand' : o.status === 'draft' ? 'neutral' : 'warn'}>
                      {titleCase(o.status)}
                    </Badge>
                    {o.po_ref ? <span className="tnum text-[11px] text-ink-400">PO {o.po_ref}</span> : null}
                  </div>
                  <div className="mt-1 text-[12px] text-ink-600">{o.account_name}</div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-ink-400">
                    <span>{o.incoterm}</span>
                    <span>→ {o.destination}</span>
                    {o.awb ? <span className="tnum">AWB/BL {o.awb} · {o.carrier}</span> : null}
                    {o.eta ? <span>ETA {longDate(o.eta)}</span> : null}
                    {o.valid_until ? <span>valid to {longDate(o.valid_until)}</span> : null}
                  </div>
                  {(o.items as Array<Record<string, any>>)?.length ? (
                    <div className="mt-1.5 text-[11.5px] text-ink-500">
                      {(o.items as Array<Record<string, any>>).map((it) => `${num(it.qty)} × ${it.name}`).join(' · ')}
                    </div>
                  ) : null}
                </div>
                <div className="tnum shrink-0 text-right">
                  <div className="text-[13.5px] font-semibold text-ink-900">{usd(o.total_usd)}</div>
                  <div className="text-[11px] text-ink-400">{relTime(o.created_at)}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

/* ── document library ─────────────────────────────────────────────────────── */

const DOC_ICON: Record<string, typeof FileText> = {
  certificate: ShieldCheck, coa: FileCheck2, ifu: BookOpen, invoice: Receipt,
  packing_list: FileText, catalogue: BookOpen, dossier: FolderOpen,
};

export function Documents() {
  const data = useFetch(() => api.get<{ documents: Array<Record<string, any>> }>('/workspace/documents'), []);
  const docs = data.data?.documents ?? [];
  const groups = [...new Set(docs.map((d) => d.type))];

  return (
    <div className="space-y-5 p-4 lg:p-5">
      <Card className="flex flex-wrap items-start gap-4 p-4">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-600"><FolderOpen size={18} /></span>
        <div className="max-w-2xl">
          <h2 className="text-[14.5px] font-semibold text-ink-900">Document library</h2>
          <p className="mt-0.5 text-[12.5px] leading-relaxed text-ink-500">
            One controlled source for certificates, Instructions for Use, batch Certificates of Analysis and
            shipping paperwork. Partners pull the same files from their portal, so the sales desk never
            emails an out-of-date certificate.
          </p>
        </div>
      </Card>

      {data.loading ? (
        <Skeleton className="h-64" />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {groups.map((g) => {
            const Icon = DOC_ICON[g] ?? FileText;
            return (
              <Card key={g}>
                <CardHead title={titleCase(g === 'coa' ? 'Certificates of Analysis' : g === 'ifu' ? 'Instructions for Use' : g)} right={<Badge tone="neutral">{docs.filter((d) => d.type === g).length}</Badge>} />
                <div className="divide-y divide-ink-50">
                  {docs.filter((d) => d.type === g).map((d) => (
                    <div key={d.id} className="flex items-center gap-3 px-4 py-2.5">
                      <Icon size={14} className="shrink-0 text-ink-300" />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[12.5px] text-ink-900">{d.name}</div>
                        <div className="text-[11px] text-ink-400">
                          issued {longDate(d.issued_at)}
                          {d.expires_at ? ` · expires ${longDate(d.expires_at)}` : ''}
                          {d.account_name ? ` · ${d.account_name}` : ''}
                        </div>
                      </div>
                      <span className="tnum shrink-0 text-[11px] text-ink-400">{Math.round(d.size_kb / 100) / 10} MB</span>
                      <Download size={13} className="shrink-0 text-ink-300" />
                    </div>
                  ))}
                </div>
              </Card>
            );
          })}
          {docs.length === 0 ? <EmptyState title="No documents" /> : null}
        </div>
      )}
    </div>
  );
}
