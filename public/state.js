import { getPref } from './prefs.js';
function loadCollapsedFolders() {
  const saved = getPref('rigdeck-collapsed-folders');
  return new Set(Array.isArray(saved) ? saved : []);
}

export const STAT_KEYS = ['cpu', 'ram', 'disk', 'fps', 'claude5h', 'claudeWeek'];

function loadVisibleStats() {
  try {
    const hidden = JSON.parse(localStorage.getItem('rigdeck-hidden-stats'));
    if (Array.isArray(hidden)) return new Set(STAT_KEYS.filter((k) => !hidden.includes(k)));
  } catch {
  }
  return new Set(STAT_KEYS);
}

export function saveVisibleStats(visible) {
  const hidden = STAT_KEYS.filter((k) => !visible.has(k));
  localStorage.setItem('rigdeck-hidden-stats', JSON.stringify(hidden));
  return hidden;
}

export const state = {
  knownVersion: null,
  monitors: [],
  programs: [],
  programsByTarget: {},
  programsByProcessName: {},
  presets: [],
  obsScenes: [],
  editingId: null,
  steps: [],
  currentFolderId: null,
  currentFsPath: null,
  collapsedFolders: loadCollapsedFolders(),
  autoSwitched: false,
  visibleStats: loadVisibleStats(),
};
