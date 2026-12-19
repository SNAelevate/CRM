import { api } from '../lib/api';
import { useFetch } from '../lib/stream';
import { relTime, titleCase, num } from '../lib/format';
import { Avatar, Badge, Card, CardHead, Skeleton } from '../components/ui';

interface Meta {
  slaPolicy: Record<string, number>;
  users: Array<{ id: string; name: string; initials: string; role: string; title: string; territory: string | null }>;
  company: Record<string, any>;
  catalogue: Array<{ sku: string; name: string; family: string; moq: number; leadTimeDays: number; approvals: string[] }>;
}

export function SettingsPage() {
  const meta = useFetch(() => api.get<Meta>('/meta'), []);
  const audit = useFetch(() => api.get<{ entries: Array<Record<string, any>> }>('/meta/audit'), []);
  const templates = useFetch(() => api.get<{ templates: Array<Record<string, any>> }>('/meta/templates'), []);

  if (meta.loading) return <div className="grid gap-4 p-5 lg:grid-cols-2">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-56" />)}</div>;
  const m = meta.data!;

  return (
    <div className="space-y-4 p-4 lg:p-5">
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHead title="Team and roles" hint="Role decides what each person can see and change" />
          <div className="divide-y divide-ink-50">
            {m.users.map((u) => (
              <div key={u.id} className="flex items-center gap-3 px-4 py-2.5">
                <Avatar initials={u.initials} name={u.name} size={28} />
                <div className="min-w-0 flex-1">
                  <div className="text-[12.5px] font-medium text-ink-900">{u.name}</div>
                  <div className="truncate text-[11.5px] text-ink-400">{u.title}</div>
                </div>
                {u.territory ? <Badge tone="neutral">{u.territory}</Badge> : null}
                <Badge tone={u.role === 'admin' ? 'solid' : u.role === 'manager' ? 'brand' : 'neutral'}>{titleCase(u.role)}</Badge>
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <CardHead title="Response-time policy" hint="Hours to first reply, by the route the enquiry arrived on" />
          <div className="divide-y divide-ink-50">
            {Object.entries(m.slaPolicy).map(([k, v]) => (
              <div key={k} className="flex items-center gap-3 px-4 py-2.5">
                <span className="text-[12.5px] text-ink-700">{k === 'webform' ? 'Website enquiry form' : titleCase(k)}</span>
                <span className="tnum ml-auto text-[12.5px] font-semibold text-ink-900">{v} hour{v === 1 ? '' : 's'}</span>
              </div>
            ))}
          </div>
          <p className="border-t border-ink-100 px-4 py-2.5 text-[11px] leading-relaxed text-ink-400">
            Complaints and tenders override the channel policy with a 2-hour target, because both carry
            downstream obligations — vigilance reporting in one case, a closing date in the other.
          </p>
        </Card>
      </div>

      <Card>
        <CardHead title="Product catalogue" hint="The source the agent quotes from. Commercial values are demo placeholders pending the ERP feed." />
        <div className="overflow-x-auto">
          <table className="w-full text-[12.5px]">
            <thead>
              <tr className="border-y border-ink-100 bg-ink-50/60">
                {['SKU', 'Product', 'Family', 'MOQ', 'Lead time', 'Approvals'].map((h, i) => (
                  <th key={h} className={`micro px-3 py-2 ${[3, 4].includes(i) ? 'text-right' : 'text-left'}`}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {m.catalogue.map((p) => (
                <tr key={p.sku} className="border-b border-ink-50 last:border-0">
                  <td className="tnum px-3 py-2 text-[11.5px] text-ink-500">{p.sku}</td>
                  <td className="px-3 py-2 font-medium text-ink-900">{p.name}</td>
                  <td className="px-3 py-2"><Badge tone="neutral">{p.family}</Badge></td>
                  <td className="tnum px-3 py-2 text-right text-ink-700">{num(p.moq)}</td>
                  <td className="tnum px-3 py-2 text-right text-ink-700">{p.leadTimeDays} d</td>
                  <td className="max-w-[420px] px-3 py-2 text-[11.5px] text-ink-500"><span className="line-clamp-1">{p.approvals.join(' · ')}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHead title="Reply templates" hint="Approved wording the agent and the desk both draw on" />
          <div className="divide-y divide-ink-50">
            {(templates.data?.templates ?? []).map((t) => (
              <div key={t.id} className="px-4 py-2.5">
                <div className="flex items-center gap-2">
                  <span className="text-[12.5px] font-medium text-ink-900">{t.name}</span>
                  <Badge tone="brand">{titleCase(t.channel)}</Badge>
                  <span className="tnum ml-auto text-[11px] text-ink-400">used {num(t.usage_count)}×</span>
                </div>
                <p className="mt-0.5 line-clamp-2 text-[11.5px] leading-snug text-ink-400">{t.body}</p>
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <CardHead title="Audit trail" hint="Who changed what, including every message the agent sent on its own" />
          <div className="divide-y divide-ink-50">
            {(audit.data?.entries ?? []).slice(0, 14).map((e) => (
              <div key={e.id} className="flex items-start gap-3 px-4 py-2">
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-2">
                    <span className="text-[12.5px] font-medium text-ink-900">{e.actor}</span>
                    <Badge tone={e.actor_role === 'ai' ? 'accent' : 'neutral'}>{e.actor_role}</Badge>
                    <span className="ml-auto text-[11px] text-ink-400">{relTime(e.created_at)}</span>
                  </div>
                  <p className="text-[11.5px] text-ink-500">
                    <span className="font-medium">{e.action}</span>
                    {e.entity ? ` — ${e.entity}` : ''}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
