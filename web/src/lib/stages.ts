import { useEffect, useState } from 'react';
import { api } from './api';

export interface Stage {
  id: string; label: string; short: string;
  probability: number; benchmarkDays: number; exitCriteria: string; colour: string;
}

/**
 * The pipeline definition lives server-side in server/ai/salesAgent.ts so the
 * coach and the UI can never disagree about what a stage is called or what it
 * is worth. It is static per deploy, so fetch it once and share it.
 */
let cache: Stage[] | null = null;
let inflight: Promise<Stage[]> | null = null;
const waiting = new Set<(s: Stage[]) => void>();

export function useStages(): Stage[] {
  const [stages, setStages] = useState<Stage[]>(cache ?? []);

  useEffect(() => {
    if (cache) return;
    const notify = (s: Stage[]) => setStages(s);
    waiting.add(notify);
    inflight ??= api.get<{ stages: Stage[] }>('/meta').then((r) => {
      cache = r.stages;
      waiting.forEach((fn) => fn(r.stages));
      waiting.clear();
      return r.stages;
    });
    void inflight;
    return () => { waiting.delete(notify); };
  }, []);

  return stages;
}

/** Short stage name for chips and buttons, falling back to the raw id. */
export const stageShort = (stages: Stage[], id: string): string =>
  stages.find((s) => s.id === id)?.short ?? id.replace(/_/g, ' ');
