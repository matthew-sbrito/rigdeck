import test from 'node:test';
import assert from 'node:assert';
import { readStates, sameStates, usedSources, type StateDeps } from '../src/lib/states.js';
import type { AudioState } from '../src/lib/audio.js';
import type { Preset } from '../src/types.js';

const audioState: AudioState = {
  master: { volume: 50, muted: true },
  mic: { available: true, volume: 30, muted: false },
};

function fakeDeps(): StateDeps & { audioCalls: number } {
  const deps = {
    audioCalls: 0,
    obs: async (requestType: string) => {
      if (requestType === 'GetInputMute') return { inputMuted: true };
      if (requestType === 'GetRecordStatus') return { outputActive: true };
      if (requestType === 'GetStreamStatus') return { outputActive: false };
      throw new Error(`requisicao desconhecida: ${requestType}`);
    },
    audio: async () => {
      deps.audioCalls++;
      return audioState;
    },
  };
  return deps;
}

test('usedSources tira repetidos e desconhecidos, na ordem de aparição', () => {
  const presets = [
    { id: '1', name: 'a', stateSource: 'obs-record' },
    { id: '2', name: 'b', stateSource: 'xyz' },
    { id: '3', name: 'c', stateSource: 'obs-record' },
    { id: '4', name: 'd', stateSource: 'mic-muted' },
    { id: '5', name: 'e' },
  ] as unknown as Preset[];
  assert.deepStrictEqual(usedSources(presets), ['obs-record', 'mic-muted']);
});

test('readStates mapeia as 5 fontes', async () => {
  const deps = fakeDeps();
  const states = await readStates(['obs-mic', 'obs-record', 'obs-stream', 'mic-muted', 'master-muted'], deps);
  assert.deepStrictEqual(states, {
    'obs-mic': true,
    'obs-record': true,
    'obs-stream': false,
    'mic-muted': false,
    'master-muted': true,
  });
});

test('readStates deixa de fora a fonte que falha', async () => {
  const deps = fakeDeps();
  const states = await readStates(['obs-stream', 'obs-record', 'obs-mic'], {
    ...deps,
    obs: async (requestType, data) => {
      if (requestType === 'GetStreamStatus') throw new Error('OBS fechado');
      return deps.obs(requestType, data);
    },
  });
  assert.deepStrictEqual(states, { 'obs-record': true, 'obs-mic': true });
});

test('readStates chama audio uma vez para mic-muted e master-muted', async () => {
  const deps = fakeDeps();
  const states = await readStates(['mic-muted', 'master-muted'], deps);
  assert.strictEqual(deps.audioCalls, 1);
  assert.deepStrictEqual(states, { 'mic-muted': false, 'master-muted': true });
});

test('sameStates compara chaves e valores', () => {
  assert.strictEqual(sameStates({ a: true, b: false }, { b: false, a: true }), true);
  assert.strictEqual(sameStates({ a: true }, { a: false }), false);
  assert.strictEqual(sameStates({ a: true }, { a: true, b: true }), false);
  assert.strictEqual(sameStates({ a: true, b: true }, { a: true, c: true }), false);
});
