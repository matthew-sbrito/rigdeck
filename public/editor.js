import { api } from './api.js';
import { state } from './state.js';
import { showToast } from './toast.js';

function refresh() {
  document.dispatchEvent(new CustomEvent('deck:refresh'));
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

document.getElementById('toggle-edit').onclick = () => {
  location.href = '/config/';
};
