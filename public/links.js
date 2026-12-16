import { api } from './api.js';
import { showToast } from './toast.js';
import { createMany } from './editor.js';

const dialog = document.getElementById('link-dialog');
const urlInput = document.getElementById('link-url');
const nameInput = document.getElementById('link-name');

document.getElementById('add-link').onclick = () => {
  urlInput.value = '';
  nameInput.value = '';
  dialog.returnValue = '';
  dialog.showModal();
};

dialog.onclose = async () => {
  let url = urlInput.value.trim();
  if (dialog.returnValue !== 'ok' || !url) return;
  if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
  let host;
  try {
    host = new URL(url).hostname.replace(/^www\./, '');
  } catch {
    showToast('Endereço inválido.', false);
    return;
  }
  const meta = await api(`/link-meta?url=${encodeURIComponent(url)}`).catch(() => ({}));
  const name = nameInput.value.trim() || meta.title?.slice(0, 30) || host;
  await createMany([
    { name, kind: 'launcher', iconUrl: meta.iconUrl ?? '', steps: [{ type: 'launch', target: url, monitor: 0, fullscreen: false }] },
  ]);
};
