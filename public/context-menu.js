import { icon, setIcon } from './icons.js';
import { api } from './api.js';
import { state } from './state.js';
import { showToast } from './toast.js';
import { confirmDialog } from './confirm.js';
import { addProgramsFlow, addFsFolderFlow, openEditorFor, createMany } from './editor.js';
import { openWidgetGallery } from './widgets/registry.js';

let menuEl = null;
let lastPoint = { x: 0, y: 0 };

function refresh() {
  document.dispatchEvent(new CustomEvent('deck:refresh'));
}

function close() {
  menuEl?.remove();
  menuEl = null;
}

function itemsFor(tile) {
  const preset = tile && state.presets.find((p) => p.id === tile.dataset.presetId);
  if (!preset) {
    return [
      ['Adicionar programas…', addProgramsFlow, false, 'plus'],
      ['Adicionar widget…', () => openWidgetGallery((draft) => createMany([draft])), false, 'layout-grid'],
      ['Adicionar pasta do disco…', addFsFolderFlow, false, 'folder-open'],
      ['Nova pasta', newFolder, false, 'folder-plus'],
      ['Novo atalho (editor)', () => openEditorFor(null), false, 'pencil'],
    ];
  }
  const isFolder = preset.kind === 'folder';
  const type = preset.widget?.type;
  const sizes = [];
  if (type === 'weather') {
    const clock = !!preset.widget.options?.clock;
    const widget = { ...preset.widget, options: { ...preset.widget.options, clock: !clock } };
    sizes.push([clock ? 'Ocultar data e hora' : 'Mostrar data e hora', () => api(`/presets/${preset.id}`, { method: 'PUT', body: JSON.stringify({ widget }) }).then(refresh), false, 'clock'], 'sep');
  }
  return [
    ...sizes,
    [isFolder ? 'Abrir' : 'Executar', () => tile.click(), false, isFolder ? 'corner-down-right' : 'play'],
    ['Editar…', () => openEditorFor(preset), false, 'pencil'],
    [preset.pinned ? 'Desafixar' : 'Fixar na primeira página', () => api(`/presets/${preset.id}`, { method: 'PUT', body: JSON.stringify({ pinned: !preset.pinned }) }).then(refresh), false, 'star'],
    ['Duplicar', () => duplicate(preset), false, 'copy'],
    ['Copiar para outro perfil…', () => copyToProfile(preset), false, 'arrow-left-right'],
    'sep',
    [isFolder ? 'Remover pasta (e o que tem dentro)' : 'Remover', () => remove(preset), true, 'trash-2'],
  ];
}

function descendants(id) {
  const out = [];
  for (const p of state.presets) {
    if (p.parentId === id) out.push(p.id, ...descendants(p.id));
  }
  return out;
}

async function remove(preset) {
  const inside = preset.kind === 'folder' ? descendants(preset.id) : [];
  const extra = inside.length ? ` e ${inside.length} item(ns) dentro dela` : '';
  if (!(await confirmDialog(`Remover "${preset.name}"${extra}?`, { okLabel: 'Remover', danger: true }))) return;
  for (const id of [...inside, preset.id]) await api(`/presets/${id}`, { method: 'DELETE' });
  if (state.currentFolderId === preset.id) state.currentFolderId = preset.parentId || null;
  refresh();
  showToast(`"${preset.name}" removido.`);
}

async function duplicate(preset) {
  const { id: _id, ...copy } = preset;
  await createMany([{ ...copy, name: `${preset.name} (cópia)`, pinned: false }]);
}

async function copyToProfile(preset) {
  const { active, profiles } = await api('/profiles');
  const others = profiles.filter((p) => p.id !== active);
  if (!others.length) {
    showToast('Crie outro perfil primeiro, no seletor do topo.', false);
    return;
  }
  show(lastPoint.x, lastPoint.y, others.map((p) => [p.name, async () => {
    await api(`/presets/${preset.id}/copy`, { method: 'POST', body: JSON.stringify({ profileId: p.id }) });
    showToast(`"${preset.name}" copiado para ${p.name}.`);
  }, false, 'arrow-right']));
}

async function newFolder() {
  await createMany([{ name: 'Nova pasta', kind: 'folder', steps: [] }]);
  setTimeout(() => {
    const folder = state.presets.find((p) => p.kind === 'folder' && p.name === 'Nova pasta' && (p.parentId || null) === state.currentFolderId);
    if (folder) openEditorFor(folder);
  }, 400);
}

function show(x, y, items) {
  close();
  lastPoint = { x, y };
  menuEl = document.createElement('div');
  menuEl.className = 'ctx-menu';
  menuEl.setAttribute('role', 'menu');
  for (const item of items) {
    if (item === 'sep') {
      menuEl.append(Object.assign(document.createElement('div'), { className: 'ctx-sep' }));
      continue;
    }
    const [label, run, danger, iconName] = item;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.setAttribute('role', 'menuitem');
    btn.className = 'ctx-item' + (danger ? ' danger' : '');
    setIcon(btn, iconName, label);
    btn.onclick = async () => {
      close();
      try {
        await run();
      } catch (e) {
        showToast(`Erro: ${e.message}`, false);
      }
    };
    menuEl.append(btn);
  }
  document.body.append(menuEl);
  const { width, height } = menuEl.getBoundingClientRect();
  menuEl.style.left = `${Math.max(4, Math.min(x, innerWidth - width - 4))}px`;
  menuEl.style.top = `${Math.max(4, Math.min(y, innerHeight - height - 4))}px`;
  menuEl.querySelector('button')?.focus();
}

document.addEventListener('contextmenu', (e) => {
  const t = e.target;
  if (t.closest('#editor, #audio-mixer, .picker-overlay, input, textarea, select, header, footer, #stats')) return;
  const tile = t.closest('.tile');
  if (tile && !tile.dataset.presetId) {
    e.preventDefault();
    return;
  }
  e.preventDefault();
  show(e.clientX, e.clientY, itemsFor(tile));
});

document.addEventListener('mousedown', (e) => {
  if (menuEl && !menuEl.contains(e.target)) close();
});
window.addEventListener('blur', close);
window.addEventListener('resize', close);
document.addEventListener('keydown', (e) => {
  if (!menuEl) return;
  if (e.key === 'Escape') {
    e.stopPropagation();
    close();
  } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    const btns = [...menuEl.querySelectorAll('button')];
    const i = btns.indexOf(document.activeElement);
    btns[(i + (e.key === 'ArrowDown' ? 1 : -1) + btns.length) % btns.length].focus();
  }
}, true);
