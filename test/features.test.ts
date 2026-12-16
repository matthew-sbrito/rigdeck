import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createProfiles } from '../src/lib/profiles.js';
import { parseLinkMeta } from '../src/lib/link-meta.js';
import { parseCity } from '../src/lib/weather.js';

test('perfis mantem presets separados e o padrao nao pode ser apagado', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rigdeck-'));
  const profiles = createProfiles(path.join(dir, 'presets.json'));
  profiles.store.create({ id: 'a', name: 'A' });
  const work = profiles.create('Trabalho', false);
  assert.deepStrictEqual(profiles.store.list(), []);
  assert.ok(profiles.activate('default'));
  assert.strictEqual(profiles.store.list().length, 1);
  assert.strictEqual(profiles.remove('default'), false);
  assert.ok(profiles.copyTo('a', work.id));
  assert.ok(profiles.activate(work.id));
  assert.strictEqual(profiles.store.list()[0].name, 'A');
  assert.ok(profiles.remove(work.id));
});

test('parseLinkMeta prefere apple-touch-icon e resolve caminho relativo', () => {
  const html = '<title>Site</title><link rel="icon" href="/f.ico"><link rel="apple-touch-icon" href="/a.png">';
  assert.deepStrictEqual(parseLinkMeta(html, 'https://ex.com/x'), { title: 'Site', iconUrl: 'https://ex.com/a.png' });
});

test('parseCity le coordenadas e ignora nome puro', () => {
  assert.deepStrictEqual(parseCity('Barreiras@-12.15,-45.00'), { name: 'Barreiras', latitude: -12.15, longitude: -45 });
  assert.strictEqual(parseCity('Barreiras'), null);
});
