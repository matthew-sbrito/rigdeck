import { pack, place, sizeOf } from './layout.js';
import { enableTileResize, addHandles } from './tile-resize.js';
import { icon, setIcon } from './icons.js';
import { api } from './api.js';
import { state } from './state.js';
import { showToast } from './toast.js';
import { enableTileDrag } from './tile-drag.js';
import { buildWidgetTile, refreshWidgetTiles } from './widgets/registry.js';
import './widgets/timers.js';
import './widgets/games.js';
import './widgets/cs2.js';
import './widgets/system.js';
import './widgets/clock.js';

const grid = document.getElementById('grid');
const gridDots = document.getElementById('grid-dots');
const breadcrumbEl = document.getElementById('breadcrumb');

const TILE_PALETTE = ['#ff8a1e', '#3ecf8e', '#4ea1ff', '#ff5c8a', '#c792ea', '#ffd166', '#5ee6d0'];

export function colorFor(key) {
  let h = 0;
  for (const c of String(key)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return TILE_PALETTE[h % TILE_PALETTE.length];
}


document.fonts?.ready?.then(() => {
  if (grid.scrollLeft > 0 && grid.scrollLeft < 100) grid.scrollLeft = 0;
});

function haptic(pattern) {
  if (navigator.vibrate) navigator.vibrate(pattern);
}

function buildFolderTile(folder, i, childCount) {
  const btn = document.createElement('button');
  btn.className = 'tile folder';
  btn.dataset.presetId = folder.id;
  btn.style.setProperty('--i', i);
  btn.style.setProperty('--tile-accent', colorFor(folder.id || folder.name));

  const idx = document.createElement('span');
  idx.className = 'idx';
  idx.textContent = String(i + 1).padStart(2, '0');

  const iconWrap = document.createElement('div');
  iconWrap.className = 'icon-wrap fallback';
  if (folder.icon) iconWrap.textContent = folder.icon;
  else setIcon(iconWrap, 'folder');

  const label = document.createElement('span');
  label.className = 'tile-label';
  label.textContent = `${folder.name} (${childCount})`;

  btn.append(idx, iconWrap, label);
  if (folder.pinned) btn.classList.add('pinned');
  btn.onclick = () => {
    haptic(15);
    state.currentFolderId = folder.id;
    state.autoSwitched = false; // navegacao manual sobrepoe a troca automatica de perfil
    renderGrid();
  };
  return btn;
}

function buildFsFolderTile(item, i) {
  const btn = document.createElement('button');
  btn.className = 'tile folder';
  btn.dataset.presetId = item.id;
  btn.style.setProperty('--i', i);
  btn.style.setProperty('--tile-accent', colorFor(item.id || item.name));

  const idx = document.createElement('span');
  idx.className = 'idx';
  idx.textContent = String(i + 1).padStart(2, '0');

  const iconWrap = document.createElement('div');
  iconWrap.className = 'icon-wrap fallback';
  if (item.icon) iconWrap.textContent = item.icon;
  else setIcon(iconWrap, 'hard-drive');

  const label = document.createElement('span');
  label.className = 'tile-label';
  label.textContent = item.name;

  btn.append(idx, iconWrap, label);
  if (item.pinned) btn.classList.add('pinned');
  btn.onclick = () => {
    haptic(15);
    state.currentFolderId = item.id;
    state.currentFsPath = item.path;
    state.autoSwitched = false; // navegacao manual sobrepoe a troca automatica de perfil
    renderGrid();
  };
  return btn;
}

function parentPath(p) {
  const trimmed = p.replace(/[\\/]+$/, '');
  const idx = Math.max(trimmed.lastIndexOf('\\'), trimmed.lastIndexOf('/'));
  return idx > 0 ? trimmed.slice(0, idx) : trimmed;
}

function buildFsBackTile() {
  const btn = document.createElement('button');
  btn.className = 'tile back-tile';
  const iconWrap = document.createElement('div');
  iconWrap.className = 'icon-wrap fallback';
  setIcon(iconWrap, 'arrow-left');
  const label = document.createElement('span');
  label.className = 'tile-label';
  label.textContent = 'VOLTAR';
  btn.append(iconWrap, label);
  btn.onclick = () => {
    haptic(15);
    const rootFolder = state.presets.find((p) => p.id === state.currentFolderId);
    if (rootFolder && state.currentFsPath === rootFolder.path) {
      state.currentFsPath = null;
      state.currentFolderId = rootFolder.parentId || null;
    } else {
      state.currentFsPath = parentPath(state.currentFsPath);
    }
    renderGrid();
  };
  return btn;
}

function buildFsDirTile(entry, i) {
  const btn = document.createElement('button');
  btn.className = 'tile folder';
  btn.style.setProperty('--i', i);
  btn.style.setProperty('--tile-accent', colorFor(entry.path));

  const idx = document.createElement('span');
  idx.className = 'idx';
  idx.textContent = String(i + 1).padStart(2, '0');

  const iconWrap = document.createElement('div');
  iconWrap.className = 'icon-wrap fallback';
  setIcon(iconWrap, 'folder');

  const label = document.createElement('span');
  label.className = 'tile-label';
  label.textContent = entry.name;

  btn.append(idx, iconWrap, label);
  btn.onclick = () => {
    haptic(15);
    state.currentFsPath = entry.path;
    renderGrid();
  };
  return btn;
}

function buildFsFileTile(entry, i) {
  const btn = document.createElement('button');
  btn.className = 'tile';
  btn.style.setProperty('--i', i);
  btn.style.setProperty('--tile-accent', colorFor(entry.path));

  const idx = document.createElement('span');
  idx.className = 'idx';
  idx.textContent = String(i + 1).padStart(2, '0');

  const iconWrap = document.createElement('div');
  iconWrap.className = 'icon-wrap';
  const monogram = (entry.name || '?').trim().charAt(0).toUpperCase() || '?';
  const img = document.createElement('img');
  img.className = 'icon';
  img.alt = '';
  img.src = `/api/icon?path=${encodeURIComponent(entry.path)}`;
  img.onerror = () => {
    iconWrap.textContent = monogram;
    iconWrap.classList.add('fallback');
    img.remove();
  };
  iconWrap.appendChild(img);

  const label = document.createElement('span');
  label.className = 'tile-label';
  label.textContent = entry.name;

  const fill = document.createElement('span');
  fill.className = 'press-fill';

  btn.append(idx, iconWrap, label, fill);

  let pressTimer = null;
  let longPressed = false;
  const startPress = () => {
    longPressed = false;
    btn.classList.add('pressing');
    pressTimer = setTimeout(() => {
      longPressed = true;
      btn.classList.remove('pressing');
      haptic([30, 40, 30]);
      killFsFileAction(entry.path, btn);
    }, 650);
  };
  const cancelPress = () => {
    clearTimeout(pressTimer);
    btn.classList.remove('pressing');
  };
  btn.addEventListener('mousedown', startPress);
  btn.addEventListener('touchstart', startPress, { passive: true });
  btn.addEventListener('mouseup', cancelPress);
  btn.addEventListener('mouseleave', cancelPress);
  btn.addEventListener('touchend', cancelPress);
  btn.addEventListener('touchmove', cancelPress);
  btn.addEventListener('contextmenu', (e) => e.preventDefault());

  btn.onclick = async () => {
    if (longPressed) return;
    if (btn.classList.contains('loading')) return;
    haptic(20);
    btn.classList.add('firing', 'loading');
    setTimeout(() => btn.classList.remove('firing'), 200);
    try {
      await api(`/fs/open`, { method: 'POST', body: JSON.stringify({ path: entry.path }) });
      showToast('OK — aberto.');
    } catch (e) {
      showToast(`Erro abrindo: ${e.message}`, false);
    } finally {
      btn.classList.remove('loading');
    }
  };
  return btn;
}

async function killFsFileAction(filePath, btn) {
  btn.classList.add('killed');
  setTimeout(() => btn.classList.remove('killed'), 300);
  try {
    const result = await api(`/fs/kill`, { method: 'POST', body: JSON.stringify({ path: filePath }) });
    showToast(result.ok ? 'Encerrado.' : result.error || 'Nada rodando pra encerrar', result.ok);
  } catch (e) {
    showToast(`Erro encerrando: ${e.message}`, false);
  }
}

function buildBackTile() {
  const btn = document.createElement('button');
  btn.className = 'tile back-tile';
  const iconWrap = document.createElement('div');
  iconWrap.className = 'icon-wrap fallback';
  setIcon(iconWrap, 'arrow-left');
  const label = document.createElement('span');
  label.className = 'tile-label';
  label.textContent = 'VOLTAR';
  btn.append(iconWrap, label);
  btn.onclick = () => {
    haptic(15);
    const current = state.presets.find((p) => p.id === state.currentFolderId);
    state.currentFolderId = current ? current.parentId || null : null;
    state.autoSwitched = false; // navegacao manual sobrepoe a troca automatica de perfil
    renderGrid();
  };
  return btn;
}

function buildTile(preset, i) {
  const btn = document.createElement('button');
  btn.className = 'tile';
  btn.dataset.presetId = preset.id;
  btn.style.setProperty('--i', i);
  btn.style.setProperty('--tile-accent', colorFor(preset.id || preset.name));

  const idx = document.createElement('span');
  idx.className = 'idx';
  idx.textContent = String(i + 1).padStart(2, '0');

  const iconWrap = document.createElement('div');
  iconWrap.className = 'icon-wrap';
  const monogram = (preset.name || '?').trim().charAt(0).toUpperCase() || '?';
  if (preset.icon) {
    iconWrap.textContent = preset.icon;
    iconWrap.classList.add('fallback');
  } else {
    const iconSources = (preset.steps || [])
      .map((s) => {
        const t = s.target || '';
        const steamId = t.match(/^steam:\/\/rungameid\/(\d+)/i);
        if (steamId) return { type: 'steam', target: steamId[1] };
        if (/^[a-zA-Z]:\\/.test(t) && !/[\\/]$/.test(t)) return { type: 'exe', target: t };
        if (/^shell:AppsFolder\\/i.test(t)) return { type: 'exe', target: t };
        if (/^https?:\/\//i.test(t)) return { type: 'url', target: t };
        return null;
      })
      .filter(Boolean)
      .slice(0, 4);

    const makeIcon = (source, onFail) => {
      const img = document.createElement('img');
      img.className = 'icon';
      img.alt = '';
      if (source.type === 'steam') {
        img.src = `https://cdn.cloudflare.steamstatic.com/steam/apps/${source.target}/header.jpg`;
        img.onerror = onFail;
      } else if (source.type === 'exe') {
        img.src = `/api/icon?path=${encodeURIComponent(source.target)}`;
        img.onerror = onFail;
      } else {
        let url;
        try {
          url = new URL(source.target);
        } catch {
          setTimeout(onFail, 0);
          return img;
        }
        img.src = preset.iconUrl || `${url.origin}/favicon.ico`;
        img.onerror = () => {
          img.src = `https://www.google.com/s2/favicons?sz=64&domain=${encodeURIComponent(url.hostname)}`;
          img.onerror = onFail;
        };
      }
      return img;
    };

    const showOnlineFallback = () => {
      const primaryTarget = (preset.steps || [])[0]?.target || '';
      const img = document.createElement('img');
      img.className = 'icon';
      img.alt = '';
      img.src = `/api/icon/lookup?name=${encodeURIComponent(preset.name)}&target=${encodeURIComponent(primaryTarget)}`;
      img.onerror = () => {
        img.remove();
        iconWrap.textContent = monogram;
        iconWrap.classList.add('fallback');
      };
      iconWrap.appendChild(img);
    };
    const hasUnresolvedLaunchTarget = (preset.steps || []).some((s) => !!s.target && !/^shell:/i.test(s.target));

    if (iconSources.length === 0) {
      if (hasUnresolvedLaunchTarget) {
        showOnlineFallback();
      } else {
        iconWrap.textContent = monogram;
        iconWrap.classList.add('fallback');
      }
    } else if (iconSources.length === 1) {
      const source = iconSources[0];
      if (source.type === 'url') {
        const img = makeIcon(source, () => {
          iconWrap.textContent = monogram;
          iconWrap.classList.add('fallback');
        });
        iconWrap.appendChild(img);
      } else {
        let img;
        img = makeIcon(source, () => {
          img.remove();
          showOnlineFallback();
        });
        iconWrap.appendChild(img);
      }
    } else {
      iconWrap.classList.add('multi');
      iconSources.forEach((s) => {
        const img = makeIcon(s, () => img.remove());
        iconWrap.appendChild(img);
      });
    }
  }

  const label = document.createElement('span');
  label.className = 'tile-label';
  label.textContent = preset.name;

  const fill = document.createElement('span');
  fill.className = 'press-fill';

  btn.append(idx, iconWrap, label, fill);
  if (preset.pinned) btn.classList.add('pinned');

  let pressTimer = null;
  let longPressed = false;
  const startPress = () => {
    longPressed = false;
    btn.classList.add('pressing');
    pressTimer = setTimeout(() => {
      longPressed = true;
      btn.classList.remove('pressing');
      haptic([30, 40, 30]);
      killPresetAction(preset.id, btn);
    }, 650);
  };
  const cancelPress = () => {
    clearTimeout(pressTimer);
    btn.classList.remove('pressing');
  };
  btn.addEventListener('mousedown', startPress);
  btn.addEventListener('touchstart', startPress, { passive: true });
  btn.addEventListener('mouseup', cancelPress);
  btn.addEventListener('mouseleave', cancelPress);
  btn.addEventListener('touchend', cancelPress);
  btn.addEventListener('touchmove', cancelPress);
  btn.addEventListener('contextmenu', (e) => e.preventDefault());
  btn.onclick = () => {
    if (longPressed) return;
    haptic(20);
    runPreset(preset.id, btn);
  };
  return btn;
}

function decorateTile(tile, item) {
  if (item.color) {
    tile.classList.add('colored');
    tile.style.setProperty('--tile-accent', item.color);
  }
}

// Um arranjo so por perfil, igual em todos os aparelhos: a grade tem as mesmas celulas
// em todo lugar e, em tela menor, a pagina inteira encolhe (zoom) pra caber.
const CELL = 140;
const GAP = 16;
const PAD = 12;
const span = (n) => n * CELL + (n - 1) * GAP;

// arranjos salvos antes eram um por formato de tela
const savedLayout = (preset) => {
  const l = preset?.layout;
  return l?.x !== undefined ? l : l?.wide ?? l?.tall ?? l?.short;
};

let current = null;

function setCell(el, { x, y, w, h }) {
  el.style.gridColumn = `${x + 1} / span ${w}`;
  el.style.gridRow = `${y + 1} / span ${h}`;
}

function paginate(tiles) {
  grid.classList.add('placed');
  const presets = new Map(state.presets.map((p) => [p.id, p]));
  const found = tiles.map((tile, i) => {
    const preset = presets.get(tile.dataset.presetId);
    return { id: preset?.id ?? `_${i}`, tile, preset, saved: savedLayout(preset) };
  });

  // colunas: o que o arranjo usa; no PC, tambem o que sobrar de tela pra soltar coisas
  const width = grid.clientWidth;
  const height = grid.clientHeight;
  const used = found.map((f) => (f.saved ? f.saved.x + sizeOf(f.preset, 99, 99, f.saved).w : 0));
  const room = matchMedia('(pointer: coarse)').matches ? 3 : Math.floor((width - 2 * PAD + GAP) / (CELL + GAP));
  const cols = Math.max(3, room, ...used);
  // deitado, garante que pelo menos duas linhas aparecam
  const zoom = Math.min(1, width / (span(cols) + 2 * PAD), Math.max(0.4, height / (span(2) + 2 * PAD)));

  const items = found.map((f) => ({ ...f, pos: f.saved, ...sizeOf(f.preset, cols, Infinity, f.saved) }));
  const placed = pack(items, cols);
  const fixed = new Set(items.filter((i) => !i.preset).map((i) => i.id));
  const mode = { cols, rows: Infinity, zoom };
  current = { mode, items, placed, fixed, width, height };

  const page = document.createElement('div');
  page.className = 'grid-page';
  const bottom = Math.max(0, ...[...placed.values()].map((b) => b.y + b.h));
  const fit = Math.floor((height / zoom - 2 * PAD + GAP) / (CELL + GAP));
  page.style.setProperty('--cols', cols);
  page.style.setProperty('--cell', `${CELL}px`);
  page.style.setProperty('--rows', Math.max(1, fit, bottom));
  page.style.zoom = zoom;
  for (const { id, tile } of items) {
    const box = placed.get(id);
    setCell(tile, box);
    tile.classList.toggle('size-wide', box.w > 1 && box.h === 1);
    tile.classList.toggle('size-big', box.w > 1 && box.h > 1);
    if (tile.dataset.presetId) addHandles(tile);
    page.append(tile);
  }
  grid.append(page);
  grid.onscroll = null;
}

// arrastar: mostra onde o botao vai cair e grava o arranjo inteiro ao soltar
let drop = null;

const dragging = {
  // redimensionar: w/h saem de onde o ponteiro esta, a partir do canto do botao
  resize(tile, edge, x, y) {
    const { mode, placed, fixed } = current;
    const id = tile.dataset.presetId;
    const from = placed.get(id);
    const page = tile.closest('.grid-page');
    const style = getComputedStyle(page);
    const cell = (prop) => parseFloat(style[prop].split(' ')[0]) * mode.zoom;
    const gap = GAP * mode.zoom;
    const rect = tile.getBoundingClientRect();
    const count = (length, size) => Math.max(1, Math.round((length + gap) / (size + gap)));
    const w = edge.includes('e') ? Math.min(count(x - rect.left, cell('gridTemplateColumns')), mode.cols - from.x) : from.w;
    const h = edge.includes('s') ? count(y - rect.top, cell('gridTemplateRows')) : from.h;
    const next = place(placed, id, { x: from.x, y: from.y, w, h }, mode.cols, mode.rows, fixed);
    drop ??= { marker: Object.assign(document.createElement('div'), { className: 'drop-marker resize' }) };
    drop.next = next;
    drop.marker.classList.toggle('bad', !next);
    setCell(drop.marker, next?.get(id) ?? { x: from.x, y: from.y, w, h });
    page.append(drop.marker);
  },
  start() {
    const page = grid.querySelector('.grid-page');
    const bottom = Math.max(...[...current.placed.values()].map((b) => b.y + b.h));
    page.style.setProperty('--rows', Math.max(Number(page.style.getPropertyValue('--rows')), bottom + 2));
  },
  over(tile, left, top, x, y) {
    const { mode, placed, fixed } = current;
    const page = document.elementFromPoint(x, y)?.closest('.grid-page');
    if (!page) return;
    const rect = page.getBoundingClientRect();
    const step = (CELL + GAP) * mode.zoom;
    const cx = Math.round((left - rect.left - PAD * mode.zoom) / step);
    const cy = Math.max(0, Math.round((top - rect.top - PAD * mode.zoom) / step));
    const id = tile.dataset.presetId;
    const size = placed.get(id);
    const next = place(placed, id, { x: cx, y: cy, w: size.w, h: size.h }, mode.cols, mode.rows, fixed);
    drop ??= { marker: Object.assign(document.createElement('div'), { className: 'drop-marker' }) };
    drop.next = next;
    drop.marker.classList.toggle('bad', !next);
    setCell(drop.marker, next?.get(id) ?? { x: Math.max(0, Math.min(cx, mode.cols - size.w)), y: cy, w: size.w, h: size.h });
    page.append(drop.marker);
  },
  async end(commit) {
    const next = drop?.next;
    drop?.marker.remove();
    drop = null;
    const { items } = current;
    if (commit && next) {
      try {
        for (const { id, preset } of items) {
          if (!preset) continue;
          const { x, y, w, h } = next.get(id);
          const old = preset.layout;
          if (old && old.x === x && old.y === y && old.w === w && old.h === h) continue;
          preset.layout = { x, y, w, h };
          await api(`/presets/${id}`, { method: 'PUT', body: JSON.stringify({ layout: preset.layout }) });
        }
      } catch (e) {
        showToast(`Erro salvando a posição: ${e.message}`, false);
      }
    }
    const scroll = grid.scrollTop;
    await renderGrid();
    grid.scrollTop = scroll;
  },
};

async function renderFsLevel() {
  const rootFolder = state.presets.find((p) => p.id === state.currentFolderId);
  breadcrumbEl.style.display = 'block';
  setIcon(breadcrumbEl, 'hard-drive', `${rootFolder ? rootFolder.name : ''} / ${state.currentFsPath.split(/[\\/]/).pop()}`);

  let entries = [];
  try {
    const res = await api(`/fs/list?path=${encodeURIComponent(state.currentFsPath)}`);
    entries = res.entries;
  } catch (e) {
    showToast(`Erro lendo pasta: ${e.message}`, false);
  }

  const tiles = [buildFsBackTile(), ...entries.map((entry, i) => (entry.isDir ? buildFsDirTile(entry, i) : buildFsFileTile(entry, i)))];
  paginate(tiles);
}

export async function renderGrid() {
  grid.innerHTML = '';
  gridDots.innerHTML = '';

  if (state.currentFsPath) {
    await renderFsLevel();
    applyRunning();
    return;
  }

  const here = state.presets.filter((p) => (p.parentId || null) === state.currentFolderId);
  const currentFolder = state.currentFolderId ? state.presets.find((p) => p.id === state.currentFolderId) : null;

  breadcrumbEl.innerHTML = '';
  if (currentFolder) {
    breadcrumbEl.style.display = 'block';
    setIcon(breadcrumbEl, 'folder', currentFolder.name);
  } else {
    breadcrumbEl.style.display = 'none';
  }

  if (!here.length && !currentFolder) {
    const hint = document.createElement('div');
    hint.className = 'empty-hint';
    hint.textContent = 'Nenhum preset ainda — clique em EDITAR pra criar o primeiro.';
    grid.appendChild(hint);
    return;
  }

  const ordered = [...here].sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0));
  const tiles = ordered.map((item, i) => {
    if (item.kind === 'folder') return buildFolderTile(item, i, state.presets.filter((p) => p.parentId === item.id).length);
    if (item.kind === 'fs-folder') return buildFsFolderTile(item, i);
    if (item.kind === 'widget') return buildWidgetTile(item, i);
    return buildTile(item, i);
  });
  tiles.forEach((tile, i) => decorateTile(tile, ordered[i]));
  if (currentFolder) tiles.unshift(buildBackTile());

  paginate(tiles);
  refreshWidgetTiles();
  applyRunning();
}

let runningIds = new Set();

function applyRunning() {
  grid.querySelectorAll('.tile[data-preset-id]').forEach((tile) => {
    tile.classList.toggle('running', runningIds.has(tile.dataset.presetId));
  });
}

export async function pollRunning() {
  try {
    const { ids } = await api('/presets/running');
    runningIds = new Set(ids);
    applyRunning();
  } catch {
  }
}

async function runPreset(id, btn) {
  if (btn.classList.contains('loading')) return;
  btn.classList.add('firing', 'loading');
  setTimeout(() => btn.classList.remove('firing'), 200);
  try {
    const res = await fetch(`/api/presets/${id}/run`, { method: 'POST' });
    if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let finalResults = null;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let nlIndex;
      while ((nlIndex = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, nlIndex);
        buffer = buffer.slice(nlIndex + 1);
        if (!line.trim()) continue;
        const msg = JSON.parse(line);
        if (msg.type === 'error') throw new Error(msg.error);
        if (msg.type === 'done') {
          finalResults = msg.results;
        } else if (msg.type === 'step' && msg.total > 1) {
          showToast(`Passo ${msg.index + 1}/${msg.total}: ${msg.ok ? 'OK' : 'FALHOU'} — ${msg.step}`, msg.ok);
        }
      }
    }

    const failed = (finalResults || []).filter((r) => !r.ok);
    showToast(
      failed.length ? `FALHOU: ${failed.map((f) => f.step + ' - ' + f.error).join('; ')}` : 'OK — disparado.',
      !failed.length
    );
  } catch (e) {
    showToast(`PC OFFLINE OU ERRO: ${e.message}`, false);
  } finally {
    btn.classList.remove('loading');
  }
}

async function killPresetAction(id, btn) {
  btn.classList.add('killed');
  setTimeout(() => btn.classList.remove('killed'), 300);
  try {
    const { results } = await api(`/presets/${id}/kill`, { method: 'POST' });
    const closed = results.filter((r) => r.ok).length;
    showToast(closed ? `Encerrado (${closed}/${results.length})` : 'Nada rodando pra encerrar', closed > 0);
  } catch (e) {
    showToast(`PC OFFLINE OU ERRO: ${e.message}`, false);
  }
}

enableTileDrag(grid, dragging);
enableTileResize(grid, dragging);

// girar o celular muda quantos botoes cabem por pagina
// a area da grade muda ao girar o celular, abrir a tela cheia ou quando as barras carregam
let resizeTimer = null;
new ResizeObserver(() => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    if (drop || !current || document.querySelector('.tile-ghost')) return;
    if (grid.clientWidth !== current.width || grid.clientHeight !== current.height) renderGrid();
  }, 200);
}).observe(grid);
