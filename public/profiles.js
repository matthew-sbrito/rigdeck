import { applyProfileTheme } from './theme.js';
import { icon, setIcon } from './icons.js';
import { confirmDialog } from './confirm.js';
import { api } from './api.js';
import { loadPrefs } from './prefs.js';
import { state, STAT_KEYS, saveVisibleStats } from './state.js';
import { refreshStatsDisplay } from './status.js';
import { showToast } from './toast.js';

const statusText = document.getElementById('status-text');
const listDialog = document.getElementById('profiles-dialog');
const list = document.getElementById('profiles-list');
const dialog = document.getElementById('profile-dialog');
const nameInput = document.getElementById('profile-name');
const copyInput = document.getElementById('profile-copy');
let data = null;

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const make = (tag, className, text = '') => Object.assign(document.createElement(tag), { className, textContent: text });

// quais stats aparecem e do perfil, igual em todos os aparelhos
function applyProfileStats({ active, profiles }) {
  let hidden = profiles.find((p) => p.id === active)?.hiddenStats;
  if (!hidden) {
    // primeira vez: guarda no perfil o que este aparelho ja escondia
    if (profiles.some((p) => p.hiddenStats)) hidden = [];
    else {
      hidden = STAT_KEYS.filter((k) => !state.visibleStats.has(k));
      if (hidden.length) api('/stats/hidden', { method: 'POST', body: JSON.stringify({ hidden }) }).catch(() => {});
    }
  }
  state.visibleStats = new Set(STAT_KEYS.filter((k) => !hidden.includes(k)));
  saveVisibleStats(state.visibleStats);
  document.dispatchEvent(new CustomEvent('deck:stats'));
  refreshStatsDisplay();
}

export async function loadProfiles() {
  await loadPrefs().catch(() => {});
  data = await api('/profiles');
  applyProfileTheme(data);
  applyProfileStats(data);
  state.profileName = data.profiles.find((p) => p.id === data.active)?.name ?? '';
  // se o status ja estiver online, mostra o nome sem esperar o proximo ping
  if (statusText.textContent.startsWith('online')) statusText.textContent = `online (${state.profileName})`;
}

async function reload() {
  state.currentFolderId = null;
  state.currentFsPath = null;
  state.editingId = null;
  state.knownVersion = null;
  await loadProfiles();
  document.dispatchEvent(new CustomEvent('deck:refresh'));
}

const fail = (e) => showToast(`Erro no perfil: ${e.message}`, false);

function row(profile) {
  const item = make('div', 'profile-row' + (profile.id === data.active ? ' active' : ''));
  const pick = make('button', 'profile-pick');
  pick.type = 'button';
  pick.append(
    profile.id === data.active ? setIcon(make('strong', ''), 'check', profile.name) : make('strong', '', profile.name),
    make('span', '', `${plural(profile.apps, 'app')} · ${plural(profile.widgets, 'widget')}`)
  );
  pick.onclick = async () => {
    listDialog.close();
    if (profile.id === data.active) return;
    try {
      await api(`/profiles/${profile.id}/activate`, { method: 'POST' });
      await reload();
    } catch (e) {
      fail(e);
    }
  };
  item.append(pick);
  if (profile.id !== 'default') {
    const del = make('button', 'btn-ghost profile-delete');
    del.append(icon('trash-2'));
    del.type = 'button';
    del.title = `Apagar ${profile.name}`;
    del.onclick = async () => {
      if (!(await confirmDialog(`Apagar o perfil "${profile.name}"?`, { okLabel: 'Apagar', danger: true }))) return;
      try {
        await api(`/profiles/${profile.id}`, { method: 'DELETE', body: '{}' });
        await reload();
        renderList();
      } catch (e) {
        fail(e);
      }
    };
    item.append(del);
  }
  return item;
}

const renderList = () => list.replaceChildren(...data.profiles.map(row));

document.getElementById('show-profiles').onclick = async () => {
  try {
    await loadProfiles();
    renderList();
    listDialog.showModal();
  } catch (e) {
    fail(e);
  }
};
document.getElementById('profiles-close').onclick = () => listDialog.close();
listDialog.addEventListener('click', (e) => {
  if (e.target === listDialog) listDialog.close();
});
document.getElementById('profiles-new').onclick = () => {
  listDialog.close();
  nameInput.value = '';
  dialog.returnValue = '';
  dialog.showModal();
};

dialog.onclose = async () => {
  const name = nameInput.value.trim();
  if (dialog.returnValue !== 'ok' || !name) return;
  try {
    await api('/profiles', { method: 'POST', body: JSON.stringify({ name, copyCurrent: copyInput.checked }) });
    await reload();
  } catch (e) {
    fail(e);
  }
};

loadProfiles().catch(fail);
