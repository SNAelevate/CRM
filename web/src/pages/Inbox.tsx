import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import clsx from 'clsx';
import { MessageSquare, Mail, Globe, Bot, AlertTriangle, Clock, ArrowUpRight } from 'lucide-react';
import { api } from '../lib/api';
import { useStages, stageShort } from '../lib/stages';
import { useFetch } from '../lib/stream';
import { relTime, titleCase, untilTime } from '../lib/format';
import { CHANNEL_COLOUR } from '../lib/viz';
import { Avatar, Badge, Card, EmptyState, Skeleton, Tabs } from '../components/ui';
import { DealDrawer } from '../components/DealDrawer';

interface Thread extends Record<string, any> {
  id: string; ref: string; contact_name: string; company: string | null; country: string;
  channel: string; subject: string; stage: string; priority: string;
  ai_handled: number; escalated: number; first_response_at: string | null;
  sla_due_at: string | null; last_activity_at: string; intent: string | null;
  owner_initials: string | null; owner_name: string | null; message_count: number;
  preview: string | null; last_direction: string | null;
}

const ICONS: Record<string, typeof Mail> = { whatsapp: MessageSquare, email: Mail, webform: Globe, portal: Globe, phone: MessageSquare };

export function InboxPage({ revision }: { revision: number }) {
  const stages = useStages();
  const [params, setParams] = useSearchParams();
  const [channel, setChannel] = useState('all');
  const [filter, setFilter] = useState('all');
  const data = useFetch(
    () => api.get<{ threads: Thread[]; counts: Record<string, number> }>(`/workspace/inbox?channel=${channel}&filter=${filter}`),
    [channel, filter, revision],
  );
  const selected = params.get('deal');
  const counts = data.data?.counts ?? {};

  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-wrap items-center gap-3 border-b border-ink-100 bg-white px-4 py-2.5 lg:px-5">
        <Tabs
          value={channel}
          onChange={setChannel}
          items={[
            { id: 'all', label: 'All channels', count: counts.total },
            { id: 'whatsapp', label: 'WhatsApp', count: counts.whatsapp },
            { id: 'email', label: 'Email', count: counts.email },
            { id: 'webform', label: 'Website form', count: counts.webform },
          ]}
        />
        <div className="ml-auto">
          <Tabs
            value={filter}
            onChange={setFilter}
            items={[
              { id: 'all', label: 'Everything' },
              { id: 'unanswered', label: 'Unanswered', count: counts.unanswered },
              { id: 'ai', label: 'Agent-handled', count: counts.ai },
              { id: 'escalated', label: 'Escalated', count: counts.escalated },
              { id: 'mine', label: 'Mine' },
            ]}
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 lg:p-5">
        {data.loading ? (
          <div className="space-y-2">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-16" />)}</div>
        ) : (data.data?.threads ?? []).length === 0 ? (
          <Card><EmptyState title="Nothing in this view" hint="Change the filter, or push an enquiry through the channel simulator." /></Card>
        ) : (
          <Card className="divide-y divide-ink-50">
            {(data.data?.threads ?? []).map((t) => {
              const Icon = ICONS[t.channel] ?? Mail;
              const sla = untilTime(t.sla_due_at);
              const unanswered = !t.first_response_at;
              return (
                <button
                  key={t.id}
                  onClick={() => setParams({ deal: t.id })}
                  className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-brand-50/40"
                >
                  <span
                    className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-md"
                    style={{ background: `${CHANNEL_COLOUR[t.channel] ?? '#8295a8'}14`, color: CHANNEL_COLOUR[t.channel] ?? '#8295a8' }}
                  >
                    <Icon size={14} />
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="text-[13px] font-medium text-ink-900">{t.company ?? t.contact_name}</span>
                      <span className="text-[11.5px] text-ink-400">{t.contact_name} · {t.country}</span>
                      {t.escalated ? <Badge tone="crit"><AlertTriangle size={10} /> Escalated</Badge> : null}
                      {t.ai_handled ? <Badge tone="accent"><Bot size={10} /> Agent</Badge> : null}
                      {t.priority === 'high' ? <Badge tone="warn">High priority</Badge> : null}
                      <span className="ml-auto flex shrink-0 items-center gap-2">
                        {unanswered ? (
                          <Badge tone={sla.overdue ? 'crit' : 'warn'}><Clock size={10} /> {sla.overdue ? 'SLA breached' : `due ${sla.label}`}</Badge>
                        ) : null}
                        <span className="text-[11px] text-ink-400">{relTime(t.last_activity_at)}</span>
                      </span>
                    </div>

                    <div className="mt-0.5 flex items-center gap-2">
                      <span className="truncate text-[12.5px] text-ink-700">{t.subject}</span>
                      <span className="tnum shrink-0 text-[11px] text-ink-300">{t.ref}</span>
                    </div>

                    <p className="mt-0.5 line-clamp-1 text-[11.5px] text-ink-400">
                      {t.last_direction === 'out' ? <span className="font-medium text-ink-500">You: </span> : null}
                      {t.preview}
                    </p>

                    <div className="mt-1.5 flex items-center gap-2">
                      <Avatar initials={t.owner_initials} name={t.owner_name ?? ''} size={18} />
                      <span className="text-[11px] text-ink-400">{t.owner_name ?? 'Unassigned'}</span>
                      <Badge tone="neutral">{stageShort(stages, t.stage)}</Badge>
                      {t.intent ? <Badge tone="brand">{titleCase(t.intent)}</Badge> : null}
                      <span className="tnum ml-auto text-[11px] text-ink-400">{t.message_count} messages</span>
                    </div>
                  </div>

                  <ArrowUpRight size={14} className="mt-1 shrink-0 text-ink-200" />
                </button>
              );
            })}
          </Card>
        )}
      </div>

      <DealDrawer dealId={selected} onClose={() => setParams({})} onChanged={() => data.reload()} />
    </div>
  );
}
