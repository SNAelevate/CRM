import { useEffect, useRef, useState } from 'react';

export interface StreamEvent {
  type: string;
  at?: string;
  [key: string]: unknown;
}

/**
 * Live connection to the CRM event bus. Returns the recent event log and a
 * monotonically increasing revision the pages watch to refetch.
 */
export function useEventStream(enabled: boolean) {
  const [events, setEvents] = useState<StreamEvent[]>([]);
  const [connected, setConnected] = useState(false);
  const [revision, setRevision] = useState(0);
  const sourceRef = useRef<EventSource | null>(null);

  useEffect(() => {
    if (!enabled) return;
    const es = new EventSource('/api/stream');
    sourceRef.current = es;

    es.onopen = () => setConnected(true);
    es.onerror = () => setConnected(false);
    es.onmessage = (msg) => {
      try {
        const data = JSON.parse(msg.data) as StreamEvent;
        if (data.type === 'connected') {
          setConnected(true);
          return;
        }
        setEvents((prev) => [data, ...prev].slice(0, 40));
        setRevision((r) => r + 1);
      } catch {
        /* ignore malformed frames */
      }
    };

    return () => {
      es.close();
      sourceRef.current = null;
      setConnected(false);
    };
  }, [enabled]);

  return { events, connected, revision };
}

/** Small fetch-on-mount helper with a revision trigger and manual refresh. */
export function useFetch<T>(load: () => Promise<T>, deps: unknown[] = []): {
  data: T | null;
  error: string | null;
  loading: boolean;
  reload: () => void;
} {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);
  const loadRef = useRef(load);
  loadRef.current = load;

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    loadRef
      .current()
      .then((d) => {
        if (!cancelled) {
          setData(d);
          setError(null);
        }
      })
      .catch((e: Error) => !cancelled && setError(e.message))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);

  return { data, error, loading, reload: () => setTick((t) => t + 1) };
}
