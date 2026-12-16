import { api } from './api.js';
import { state } from './state.js';
import { showToast } from './toast.js';
import { pickPrograms, browseDisk } from './picker.js';

function refresh() {
  document.dispatchEvent(new CustomEvent('deck:refresh'));
}

let clientIsLocal = null;

async function chooseFolder(start) {
  try {
    if (clientIsLocal === null) clientIsLocal = (await api('/client')).local;
    if (clientIsLocal) return (await api('/fs/pick-folder', { method: 'POST', body: JSON.stringify({ start }) })).path;
  } catch {
  }
  return browseDisk({ mode: 'folder', start });
}

function folderName(dir) {
  const parts = dir.split(/[\/]/).filter(Boolean);
  return parts.length ? parts[parts.length - 1] : dir;
}

export async function createMany(drafts) {
  let ok = 0;
  for (const draft of drafts) {
    try {
      await api('/presets', { method: 'POST', body: JSON.stringify({ ...draft, parentId: state.currentFolderId || null }) });
      ok++;
    } catch (e) {
      showToast(`Erro adicionando ${draft.name}: ${e.message}`, false);
    }
  }
  if (ok) {
    refresh();
    showToast(ok === 1 ? `"${drafts[0].name}" adicionado.` : `${ok} atalhos adicionados.`);
  }
}

export async function addProgramsFlow() {
  const chosen = await pickPrograms({ multi: true });
  if (!chosen?.length) return;
  await createMany(
    chosen.map((p) => ({
      name: p.name,
      kind: 'launcher',
      steps: [{ type: 'launch', target: p.target, processName: p.processName || '', monitor: 0, fullscreen: false }],
    }))
  );
}

export async function addFsFolderFlow() {
  const dir = await chooseFolder(null);
  if (!dir) return;
  await createMany([{ name: folderName(dir), kind: 'fs-folder', path: dir, steps: [] }]);
}

document.getElementById('toggle-edit').onclick = () => {
  location.href = '/config/';
};
