import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deckHotkeyArgs } from '../src/lib/deck-window.js';

test('deckHotkeyArgs monta os argumentos na ordem certa', () => {
  assert.deepEqual(deckHotkeyArgs('C:\\rigdeck\\scripts\\deck-hotkey.ps1', 'http://localhost:4321/', 'C:\\brave.exe', 1234), [
    '-NoProfile',
    '-ExecutionPolicy',
    'Bypass',
    '-WindowStyle',
    'Hidden',
    '-File',
    'C:\\rigdeck\\scripts\\deck-hotkey.ps1',
    '-Url',
    'http://localhost:4321/',
    '-Browser',
    'C:\\brave.exe',
    '-ParentPid',
    '1234',
  ]);
});
