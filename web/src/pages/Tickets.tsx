import { useState } from 'react';
import clsx from 'clsx';
import { ShieldAlert, FileWarning, Truck, GraduationCap, FileCheck2, PackageCheck } from 'lucide-react';
import { api } from '../lib/api';
import { useFetch } from '../lib/stream';
import { relTime, titleCase, untilTime } from '../lib/format';
import { Avatar, Badge, Card, CardHead, EmptyState, Skeleton, Tabs, CopyChip, Button } from '../components/ui';
import { StatTile } from '../components/StatTile';

interface Ticket extends Record<string, any> {
  id: string; ref: string; subject: string; category: string; severity: string; status: string;
  channel: string; account_name: string | null; country: string | null; assignee_name: string | null;
  assignee_initials: string | null; capa_ref: string | null; qms_flag: number;
  sla_due_at: string | null; breached: number; created_at: string;
}

const CATEGORY_ICON: Record<string, typeof ShieldAlert> = {
  product_complaint: ShieldAlert,
  documentation: FileCheck2,
  regulatory: FileWarning,
  logistics: Truck,
  order: PackageCheck,
  training: GraduationCap,
};

export function Tickets({ revision }: { revision: number }) {
  const [status, setStatus] = useState('all');
  const data = useFetch(
    () => api.get<{ tickets: Ticket[]; summary: Record<string, number> }>(`/workspace/tickets?status=${status}`),
    [status, revision],
  );
  const s = data.data?.summary ?? {};

  const setTicketStatus = async (id: string, next: string) => {
    await api.patch(`/workspace/tickets/${id}`, { status: next });
    data.reload();
  };

  return (
    <div className="space-y-5 p-4 lg:p-5">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatTile label="Open" value={s.open ?? '—'} tone="brand" />
        <StatTile label="In progress" value={s.in_progress ?? '—'} />
        <StatTile label="Awaiting customer" value={s.awaiting ?? '—'} />
        <StatTile label="Resolved" value={s.resolved ?? '—'} tone="good" />
        <StatTile label="QMS complaints" value={s.qms_open ?? '—'} tone={s.qms_open ? 'crit' : 'good'}
          support="handled under ISO 13485" />
        <StatTile label="SLA breached" value={s.breached ?? '—'} tone={s.breached ? 'crit' : 'good'} />
      </div>

      <Card>
        <CardHead
          title="Service desk"
          hint="Complaints, documentation, regulatory, logistics and training requests. Product complaints open a CAPA reference automatically."
          right={
            <Tabs
              value={status}
              onChange={setStatus}
              items={[
                { id: 'all', label: 'All' },
                { id: 'open', label: 'Open' },
                { id: 'in_progress', label: 'In progress' },
                { id: 'awaiting_customer', label: 'Awaiting' },
                { id: 'resolved', label: 'Resolved' },
              ]}
            />
          }
        />
        {data.loading ? (
          <div className="space-y-2 p-4">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-12" />)}</div>
        ) : (data.data?.tickets ?? []).length === 0 ? (
          <EmptyState title="No tickets in this view" />
        ) : (
          <div className="divide-y divide-ink-50">
            {(data.data?.tickets ?? []).map((t) => {
              const Icon = CATEGORY_ICON[t.category] ?? FileCheck2;
              const sla = untilTime(t.sla_due_at);
              const resolved = ['resolved', 'closed'].includes(t.status);
              return (
                <div key={t.id} className="flex flex-wrap items-start gap-3 px-4 py-3">
                  <span
                    className={clsx(
                      'mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-md',
                      t.qms_flag ? 'bg-crit-50 text-crit-600' : 'bg-ink-100 text-ink-500',
                    )}
                  >
                    <Icon size={14} />
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <CopyChip value={t.ref} />
                      <span className="text-[13px] font-medium text-ink-900">{t.subject}</span>
                      {t.qms_flag ? <Badge tone="crit">QMS complaint</Badge> : null}
                      {t.capa_ref ? <Badge tone="neutral">{t.capa_ref}</Badge> : null}
                      <Badge tone={t.severity === 'critical' ? 'crit' : t.severity === 'high' ? 'alert' : 'neutral'}>{titleCase(t.severity)}</Badge>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-ink-400">
                      <span>{t.account_name ?? 'Unlinked'} · {t.country ?? '—'}</span>
                      <span>{titleCase(t.category)}</span>
                      <span>via {titleCase(t.channel ?? 'email')}</span>
                      <span>raised {relTime(t.created_at)}</span>
                      {!resolved ? (
                        <span className={clsx('font-medium', sla.overdue ? 'text-crit-600' : 'text-ink-500')}>
                          SLA {sla.label}
                        </span>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <Avatar initials={t.assignee_initials} name={t.assignee_name ?? ''} size={22} />
                    <Badge tone={resolved ? 'good' : t.status === 'awaiting_customer' ? 'warn' : 'brand'}>{titleCase(t.status)}</Badge>
                    {!resolved ? (
                      <Button size="sm" onClick={() => void setTicketStatus(t.id, t.status === 'open' ? 'in_progress' : 'resolved')}>
                        {t.status === 'open' ? 'Start' : 'Resolve'}
                      </Button>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
