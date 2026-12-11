import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emit, subscribe, subscriberCount, type DeckEvent } from '../src/lib/events.js';

const event: DeckEvent = { type: 'presets-changed' };

test('listener recebe o evento emitido', () => {
  const received: DeckEvent[] = [];
  const off = subscribe((e) => received.push(e));
  emit(event);
  off();
  assert.deepEqual(received, [event]);
});

test('depois do unsubscribe não recebe mais', () => {
  const received: DeckEvent[] = [];
  const off = subscribe((e) => received.push(e));
  off();
  emit(event);
  assert.deepEqual(received, []);
});

test('subscriberCount sobe e desce', () => {
  const before = subscriberCount();
  const off1 = subscribe(() => {});
  const off2 = subscribe(() => {});
  assert.equal(subscriberCount(), before + 2);
  off1();
  off2();
  assert.equal(subscriberCount(), before);
});

test('listener que lança não impede o segundo de receber', () => {
  const received: DeckEvent[] = [];
  const offBad = subscribe(() => {
    throw new Error('quebrou');
  });
  const offGood = subscribe((e) => received.push(e));
  emit(event);
  offBad();
  offGood();
  assert.deepEqual(received, [event]);
});
