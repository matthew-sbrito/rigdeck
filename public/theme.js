import { api } from './api.js';
import { state } from './state.js';
import { showToast } from './toast.js';

export const THEMES = [
  { id: 'padrao', label: 'Padrão' },
  { id: 'aurora', label: 'Aurora' },
  { id: 'meia-noite', label: 'Meia-noite' },
  { id: 'crepusculo', label: 'Crepúsculo' },
  { id: 'brasa', label: 'Brasa' },
  { id: 'lagoa', label: 'Lagoa' },
  { id: 'obsidiana', label: 'Obsidiana' },
  { id: 'prisma', label: 'Prisma' },
];

// o tema fica salvo no perfil; o localStorage so evita piscar ao abrir a pagina
const KEY = 'rigdeck.theme';
const select = document.getElementById('theme-select');

function applyTheme(id) {
  if (id === 'padrao') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = id;
  document.querySelector('meta[name="theme-color"]').content =
    getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
}

for (const t of THEMES) select.add(new Option(t.label, t.id));

const known = (id) => (THEMES.some((t) => t.id === id) ? id : 'padrao');

function show(id) {
  localStorage.setItem(KEY, id);
  select.value = id;
  applyTheme(id);
}

const save = async (theme) => {
  await api('/theme', { method: 'POST', body: JSON.stringify({ theme }) });
  // a versao mudou por nossa causa: nao precisa recarregar este aparelho
  state.knownVersion = null;
};

export function applyProfileTheme({ active, profiles }) {
  let theme = profiles.find((p) => p.id === active)?.theme;
  // primeira vez: guarda no perfil ativo o tema que este aparelho ja usava
  if (!theme && !profiles.some((p) => p.theme)) {
    theme = known(localStorage.getItem(KEY));
    if (theme !== 'padrao') save(theme).catch(() => {});
  }
  show(known(theme));
}

show(known(localStorage.getItem(KEY)));

select.addEventListener('change', () => {
  show(select.value);
  save(select.value).catch((e) => showToast(`Erro salvando o tema: ${e.message}`, false));
});
