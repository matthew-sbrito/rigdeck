// Preferencias ficam no perfil (no servidor), iguais em todos os aparelhos. Quem
// importa este modulo ja encontra elas carregadas. As chaves sao as mesmas que
// antes iam pro localStorage, pra aproveitar o que cada aparelho tinha salvo.
import { api } from './api.js';

let cache = null;
let pending = 0;

export async function loadPrefs() {
  const { prefs } = await api('/prefs');
  // nao passa por cima de uma gravacao que ainda esta indo
  if (!pending) cache = prefs;
}

export function getPref(key) {
  if (cache && key in cache) return cache[key];
  const old = localStorage.getItem(key);
  if (old === null) return undefined;
  let value = old;
  try {
    value = JSON.parse(old);
  } catch {
  }
  // primeira vez: leva pro perfil o que este aparelho ja tinha
  if (cache) setPref(key, value);
  return value;
}

export function setPref(key, value) {
  cache ??= {};
  cache[key] = value;
  localStorage.removeItem(key);
  pending++;
  api('/prefs', { method: 'PUT', body: JSON.stringify({ key, value }) })
    .catch((e) => console.warn('preferencia nao salva:', key, e.message))
    .finally(() => pending--);
}

await loadPrefs().catch(() => {});
