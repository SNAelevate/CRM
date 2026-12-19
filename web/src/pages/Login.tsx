import { useEffect, useState } from 'react';
import { ArrowRight, ShieldCheck, Globe2, Boxes } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { BrandLockup } from '../components/Brand';
import { Avatar, Button, inputClass } from '../components/ui';

interface DemoUser {
  name: string; email: string; role: string; title: string; initials: string; account: string | null;
}

export function Login() {
  const { signIn } = useAuth();
  const [email, setEmail] = useState('anita.deshpande@smbcorpn.com');
  const [password, setPassword] = useState('smb2026');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [demo, setDemo] = useState<DemoUser[]>([]);

  useEffect(() => {
    api.get<{ users: DemoUser[] }>('/auth/demo-users').then((d) => setDemo(d.users)).catch(() => undefined);
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await signIn(email, password);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const staff = demo.filter((u) => u.role !== 'client');
  const clients = demo.filter((u) => u.role === 'client');

  return (
    <div className="grid min-h-full lg:grid-cols-[1.05fr_1fr]">
      {/* ── brand panel ─────────────────────────────────────────────────── */}
      <div className="relative hidden lg:flex flex-col justify-between overflow-hidden bg-ink-900 p-10 text-white">
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.5]"
          style={{ background: 'radial-gradient(1100px 480px at 14% -8%, rgba(27,105,181,.55), transparent 62%), radial-gradient(760px 420px at 96% 104%, rgba(231,91,126,.22), transparent 60%)' }}
        />
        <div className="relative"><BrandLockup dark subtitle="SMB Corporation of India" /></div>

        <div className="relative max-w-[460px]">
          <h1 className="font-display text-[40px] leading-[1.1] tracking-[-0.01em]">
            One desk for every<br />enquiry, in every market.
          </h1>
          <p className="mt-4 text-[13.5px] leading-relaxed text-ink-300">
            WhatsApp, email and the website enquiry form arrive in a single queue. The agent classifies
            the intent, drafts the reply against the approved catalogue, and routes complaints, tenders
            and clinical questions to the people who must answer them.
          </p>

          <dl className="mt-8 grid grid-cols-3 gap-5">
            {[
              { icon: Globe2, k: '148+', v: 'markets served' },
              { icon: Boxes, k: '20', v: 'catalogue lines' },
              { icon: ShieldCheck, k: '9', v: 'regulators mapped' },
            ].map(({ icon: Icon, k, v }) => (
              <div key={k}>
                <Icon size={16} className="text-brand-300" strokeWidth={1.9} />
                <dt className="tnum mt-2 text-[22px] font-semibold leading-none">{k}</dt>
                <dd className="mt-1 text-[11px] uppercase tracking-[0.08em] text-ink-400">{v}</dd>
              </div>
            ))}
          </dl>
        </div>

        <p className="relative text-[11px] text-ink-500">
          Prototype for evaluation · populated with synthetic data · not connected to live channels
        </p>
      </div>

      {/* ── form ────────────────────────────────────────────────────────── */}
      <div className="flex items-center justify-center bg-white px-6 py-10">
        <div className="w-full max-w-[400px]">
          <div className="lg:hidden mb-8"><BrandLockup /></div>

          <h2 className="text-[20px] font-semibold tracking-[-0.015em] text-ink-900">Sign in</h2>
          <p className="mt-1 text-[13px] text-ink-500">Use a demo persona below, or enter credentials.</p>

          <form onSubmit={submit} className="mt-6 space-y-3.5">
            <label className="block">
              <span className="micro mb-1 block">Work email</span>
              <input className={inputClass} value={email} onChange={(e) => setEmail(e.target.value)} type="email" autoComplete="username" required />
            </label>
            <label className="block">
              <span className="micro mb-1 block">Password</span>
              <input className={inputClass} value={password} onChange={(e) => setPassword(e.target.value)} type="password" autoComplete="current-password" required />
            </label>

            {error ? (
              <p className="rounded-md bg-crit-50 px-3 py-2 text-[12.5px] text-crit-600">{error}</p>
            ) : null}

            <Button variant="primary" className="h-10 w-full text-[13.5px]" disabled={busy} type="submit">
              {busy ? 'Signing in…' : 'Sign in'} <ArrowRight size={15} />
            </Button>
          </form>

          <div className="mt-7 border-t border-ink-100 pt-5">
            <div className="micro mb-2">Demo personas · password smb2026</div>
            <div className="space-y-1">
              {staff.slice(0, 4).map((u) => (
                <PersonaRow key={u.email} u={u} onPick={() => { setEmail(u.email); setPassword('smb2026'); }} active={email === u.email} />
              ))}
            </div>
            {clients.length ? (
              <>
                <div className="micro mt-4 mb-2">Partner portal</div>
                <div className="space-y-1">
                  {clients.slice(0, 2).map((u) => (
                    <PersonaRow key={u.email} u={u} onPick={() => { setEmail(u.email); setPassword('smb2026'); }} active={email === u.email} />
                  ))}
                </div>
              </>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

function PersonaRow({ u, onPick, active }: { u: DemoUser; onPick: () => void; active: boolean }) {
  return (
    <button
      type="button"
      onClick={onPick}
      className={`flex w-full items-center gap-2.5 rounded-md border px-2.5 py-1.5 text-left transition-colors ${
        active ? 'border-brand-300 bg-brand-50' : 'border-transparent hover:bg-ink-50'
      }`}
    >
      <Avatar initials={u.initials} name={u.name} size={26} tone={u.role === 'client' ? 'ink' : 'brand'} />
      <div className="min-w-0 flex-1">
        <div className="truncate text-[12.5px] font-medium text-ink-900">{u.name}</div>
        <div className="truncate text-[11px] text-ink-400">{u.account ?? u.title}</div>
      </div>
      {active ? <span className="text-[10.5px] font-semibold uppercase tracking-wider text-brand-600">Selected</span> : null}
    </button>
  );
}
