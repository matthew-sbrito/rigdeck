import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ACTIONS, CATEGORIES, searchActions, describePreset, normalize } from '../public/config/catalog.js';

test('toda ação tem id único e categoria listada em CATEGORIES', () => {
  const ids = ACTIONS.map((action) => action.id);
  assert.strictEqual(new Set(ids).size, ids.length);
  for (const action of ACTIONS) {
    assert.ok(CATEGORIES.includes(action.category));
  }
});

test('create() de toda ação sem needs retorna objeto com nome não vazio e kind, e chamadas geram objetos diferentes', () => {
  for (const action of ACTIONS) {
    if (action.needs) continue;
    const first = action.create();
    const second = action.create();
    assert.ok(first.name);
    assert.ok(first.kind);
    assert.notEqual(first, second);
  }
});

test('ação program cria launcher com target e kind esperados', () => {
  const program = ACTIONS.find((action) => action.id === 'program');
  const preset = program.create({ name: 'Steam', target: 'C:\\Steam\\steam.exe', processName: 'steam' });
  assert.strictEqual(preset.kind, 'launcher');
  assert.strictEqual(preset.steps[0].target, 'C:\\Steam\\steam.exe');
});

test('ação disk-folder cria fs-folder com nome da última pasta do caminho', () => {
  const diskFolder = ACTIONS.find((action) => action.id === 'disk-folder');
  const preset = diskFolder.create('C:\\Jogos\\Clash\\');
  assert.strictEqual(preset.name, 'Clash');
  assert.strictEqual(preset.kind, 'fs-folder');
});

test('searchActions retorna as 4 ações do OBS, inclui widget-music para musica e tudo para busca vazia', () => {
  const obs = searchActions('obs');
  assert.strictEqual(obs.length, 4);
  assert.ok(obs.every((action) => action.category === 'OBS'));
  const musica = searchActions('musica');
  assert.ok(musica.some((action) => action.id === 'widget-music'));
  assert.strictEqual(searchActions(''), ACTIONS);
});

test('normalize remove acento e devolve minúsculas', () => {
  assert.strictEqual(normalize('Ação'), 'acao');
});

test('describePreset descreve cada tipo de pré-ajuste', () => {
  assert.strictEqual(describePreset({ kind: 'folder' }), 'Pasta');
  assert.strictEqual(describePreset({ kind: 'launcher', steps: [] }), 'Vazio: escolha uma ação');
  assert.strictEqual(describePreset({ kind: 'launcher', steps: [{ type: 'key', key: 'F11' }] }), 'Tecla: F11 (tela cheia)');
  assert.strictEqual(describePreset({ kind: 'launcher', steps: [{ type: 'cmd' }, { type: 'cmd' }] }), 'Multi ação (2 passos)');
  assert.strictEqual(describePreset({ kind: 'widget', widget: { type: 'weather' } }), 'Widget: Clima');
  assert.strictEqual(describePreset({ kind: 'launcher', steps: [{ type: 'launch', target: 'https://x.com' }] }), 'Abrir site');
});
