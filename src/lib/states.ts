import { STATE_SOURCES, type Preset, type StateSource } from '../types.js';
import type { AudioState } from './audio.js';

export interface StateDeps {
  obs: (requestType: string, data?: Record<string, unknown>) => Promise<Record<string, unknown>>;
  audio: () => Promise<AudioState>;
}

export function usedSources(presets: Preset[]): StateSource[] {
  const found = new Set<StateSource>();
  for (const p of presets) {
    if (p.stateSource && (STATE_SOURCES as readonly string[]).includes(p.stateSource)) found.add(p.stateSource);
  }
  return [...found];
}

export async function readStates(sources: StateSource[], deps: StateDeps): Promise<Record<string, boolean>> {
  const audio = sources.includes('mic-muted') || sources.includes('master-muted') ? deps.audio() : null;
  const readers: Record<StateSource, () => Promise<boolean>> = {
    'obs-mic': async () => !!(await deps.obs('GetInputMute', { inputName: 'Mic/Aux' })).inputMuted,
    'obs-record': async () => !!(await deps.obs('GetRecordStatus')).outputActive,
    'obs-stream': async () => !!(await deps.obs('GetStreamStatus')).outputActive,
    'mic-muted': async () => (await audio)!.mic.muted,
    'master-muted': async () => (await audio)!.master.muted,
  };
  const settled = await Promise.allSettled(sources.map((s) => readers[s]()));
  const states: Record<string, boolean> = {};
  settled.forEach((r, i) => {
    if (r.status === 'fulfilled') states[sources[i]] = r.value;
  });
  return states;
}

export function sameStates(a: Record<string, boolean>, b: Record<string, boolean>): boolean {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((k) => a[k] === b[k]);
}
