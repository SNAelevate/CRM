import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './lib/auth';
import { useEventStream } from './lib/stream';
import { AppShell } from './components/AppShell';
import { Login } from './pages/Login';
import { Dashboard } from './pages/Dashboard';
import { Pipeline } from './pages/Pipeline';
import { DealCoach } from './pages/DealCoach';
import { InboxPage } from './pages/Inbox';
import { Tickets } from './pages/Tickets';
import { Automations } from './pages/Automations';
import { Simulator } from './pages/Simulator';
import { Accounts, Orders, Documents } from './pages/Records';
import { Reports } from './pages/Reports';
import { SettingsPage } from './pages/Settings';
import { Portal } from './pages/Portal';
import { BrandMark } from './components/Brand';

export function App() {
  const { user, loading } = useAuth();
  const { events, connected, revision } = useEventStream(Boolean(user) && user?.role !== 'client');

  if (loading) {
    return (
      <div className="grid h-full place-items-center">
        <div className="flex flex-col items-center gap-3">
          <BrandMark size={34} />
          <p className="text-[12px] text-ink-400">Loading workspace…</p>
        </div>
      </div>
    );
  }

  if (!user) return <Login />;

  // Partners see only their own portal — the internal pipeline is never routed for them.
  if (user.role === 'client') {
    return (
      <Routes>
        <Route path="/portal" element={<Portal />} />
        <Route path="*" element={<Navigate to="/portal" replace />} />
      </Routes>
    );
  }

  return (
    <AppShell live={{ connected, count: events.length }}>
      <Routes>
        <Route path="/dashboard" element={<Dashboard events={events} revision={revision} />} />
        <Route path="/pipeline" element={<Pipeline revision={revision} />} />
        <Route path="/coach" element={<DealCoach revision={revision} />} />
        <Route path="/inbox" element={<InboxPage revision={revision} />} />
        <Route path="/tickets" element={<Tickets revision={revision} />} />
        <Route path="/automations" element={<Automations revision={revision} />} />
        <Route path="/accounts" element={<Accounts revision={revision} />} />
        <Route path="/orders" element={<Orders revision={revision} />} />
        <Route path="/documents" element={<Documents />} />
        <Route path="/reports" element={<Reports revision={revision} />} />
        <Route path="/simulator" element={<Simulator />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </AppShell>
  );
}
