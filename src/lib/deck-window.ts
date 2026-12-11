import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pickAppBrowser } from './executor.js';
import { logError } from './log.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SCRIPTS_DIR = path.join(__dirname, '..', '..', 'scripts');
const HOTKEY_SCRIPT = path.join(SCRIPTS_DIR, 'deck-hotkey.ps1');

export function deckHotkeyArgs(script: string, url: string, browser: string, parentPid: number): string[] {
  return [
    '-NoProfile',
    '-ExecutionPolicy',
    'Bypass',
    '-WindowStyle',
    'Hidden',
    '-File',
    script,
    '-Url',
    url,
    '-Browser',
    browser,
    '-ParentPid',
    String(parentPid),
  ];
}

export function startDeckHotkey(port: number): void {
  const browser = pickAppBrowser();
  if (!browser) {
    logError('atalho do deck: nenhum navegador de app encontrado');
    return;
  }
  const child = spawn(
    'powershell.exe',
    deckHotkeyArgs(HOTKEY_SCRIPT, `http://localhost:${port}/`, browser, process.pid),
    { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] }
  );
  child.stderr.on('data', (chunk) => logError('deck-hotkey:', String(chunk).trim()));
}
