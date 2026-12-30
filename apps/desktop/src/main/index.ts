import { randomUUID } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { app, BrowserWindow, dialog, ipcMain, Menu, session, shell, utilityProcess, type IpcMainInvokeEvent, type UtilityProcess } from 'electron';
import { toCsv, toHtml, toMarkdown } from '../shared/reports.js';
import { parseSettings } from '../shared/settings.js';
import type { AuditSettings, ExportFormat, SavedAudit, StartResult, WorkerMessage } from '../shared/types.js';
import { AuditStore } from './store.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const pageUrl = pathToFileURL(path.join(here, 'index.html')).toString();
const CANCEL_GRACE_MS = 4000;

if (!app.isPackaged && process.env['YOGI_USER_DATA'] !== undefined) app.setPath('userData', process.env['YOGI_USER_DATA']);

let window: BrowserWindow | null = null;
let running: { worker: UtilityProcess; cancel: () => void } | null = null;

function runWorker(settings: AuditSettings): Promise<StartResult> {
  const startedAt = new Date().toISOString();
  return new Promise((resolve) => {
    const env = { ...process.env };
    // Test-only switches must have no effect in the installed app.
    if (app.isPackaged) {
      delete env['YOGI_TEST_SITE'];
      delete env['YOGI_BROWSER_PATH'];
    }
    const worker = utilityProcess.fork(path.join(here, 'worker.mjs'), [], { serviceName: 'Website audit', env: env as Record<string, string> });
    let settled = false;
    let cancelled = false;
    const finish = (result: StartResult): void => {
      if (settled) return;
      settled = true;
      running = null;
      window?.setProgressBar(-1);
      worker.kill();
      resolve(result);
    };
    running = {
      worker,
      cancel: () => {
        cancelled = true;
        worker.postMessage({ type: 'cancel' });
        setTimeout(() => finish({ status: 'cancelled' }), CANCEL_GRACE_MS);
      },
    };
    worker.on('message', (message: WorkerMessage) => {
      if (settled) return;
      if (message.type === 'progress') {
        const { done, total, phase } = message.progress;
        window?.setProgressBar(phase === 'reading' && total > 0 ? done / total : 2);
        window?.webContents.send('audit:progress', message.progress);
      } else if (cancelled) {
        finish({ status: 'cancelled' });
      } else if (message.type === 'error') {
        finish({ status: 'error', message: message.message });
      } else {
        const audit: SavedAudit = { id: randomUUID(), version: 1, startedAt, finishedAt: new Date().toISOString(), settings, ...message.outcome };
        store.save(audit).then(
          () => finish({ status: 'done', id: audit.id }),
          () => finish({ status: 'error', message: 'The audit finished but could not be saved. Check that your disk is not full.' }),
        );
      }
    });
    worker.on('exit', () => finish(cancelled ? { status: 'cancelled' } : { status: 'error', message: 'The audit stopped unexpectedly. Try again with fewer pages.' }));
    worker.postMessage({ type: 'start', settings });
  });
}

let store: AuditStore;

async function toPdf(audit: SavedAudit): Promise<Buffer> {
  const page = new BrowserWindow({ show: false, webPreferences: { sandbox: true, contextIsolation: true, javascript: false } });
  try {
    await page.loadURL(`data:text/html;charset=utf-8;base64,${Buffer.from(toHtml(audit), 'utf8').toString('base64')}`);
    return Buffer.from(await page.webContents.printToPDF({
      pageSize: 'A4',
      printBackground: true,
      margins: { top: 0.7, bottom: 0.7, left: 0.7, right: 0.7 },
    }));
  } finally {
    page.destroy();
  }
}

const EXPORTS: Readonly<Record<ExportFormat, { name: string; extension: string; make: (audit: SavedAudit) => Promise<Buffer | string> | string }>> = {
  pdf: { name: 'PDF report', extension: 'pdf', make: toPdf },
  csv: { name: 'Spreadsheet (CSV)', extension: 'csv', make: toCsv },
  markdown: { name: 'Markdown', extension: 'md', make: toMarkdown },
  json: { name: 'JSON data', extension: 'json', make: (audit) => JSON.stringify(audit, null, 2) },
};

async function exportAudit(id: string, format: ExportFormat): Promise<string | null> {
  const target = Object.hasOwn(EXPORTS, format) ? EXPORTS[format] : undefined;
  const audit = await store.get(id);
  if (target === undefined || audit === null || window === null) throw new Error('This audit could not be found.');
  const name = `${new URL(audit.settings.url).hostname}-audit-${audit.finishedAt.slice(0, 10)}.${target.extension}`;
  const choice = await dialog.showSaveDialog(window, {
    defaultPath: path.join(app.getPath('documents'), name),
    filters: [{ name: target.name, extensions: [target.extension] }],
  });
  if (choice.canceled || choice.filePath === '') return null;
  try {
    await writeFile(choice.filePath, await target.make(audit));
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    throw new Error(code === 'EBUSY' || code === 'EPERM' ? 'That file is open in another program. Close it and export again.' : 'The report could not be saved there. Choose another folder.');
  }
  return choice.filePath;
}

async function openLink(url: string): Promise<void> {
  let parsed: URL;
  try { parsed = new URL(url); } catch { return; }
  if (parsed.protocol === 'https:' || parsed.protocol === 'http:') await shell.openExternal(parsed.toString());
}

/** Only this app's own page may call into the main process. */
function handle<T extends unknown[]>(channel: string, listener: (...args: T) => unknown): void {
  ipcMain.handle(channel, (event: IpcMainInvokeEvent, ...args: unknown[]) => {
    if (event.senderFrame?.url !== pageUrl) throw new Error('Not allowed.');
    return listener(...(args as T));
  });
}

function createWindow(): void {
  window = new BrowserWindow({
    width: 1240,
    height: 820,
    minWidth: 940,
    minHeight: 600,
    show: false,
    backgroundColor: '#eef2f6',
    title: 'Yogi Network Auditor',
    icon: path.join(here, 'icon.png'),
    webPreferences: { preload: path.join(here, 'preload.cjs'), sandbox: true, contextIsolation: true, nodeIntegration: false, spellcheck: false },
  });
  window.once('ready-to-show', () => window?.show());
  window.on('closed', () => { window = null; });
  window.webContents.setWindowOpenHandler(({ url }) => { void openLink(url); return { action: 'deny' }; });
  window.webContents.on('will-navigate', (event) => event.preventDefault());
  void window.loadURL(pageUrl);
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (window?.isMinimized()) window.restore();
    window?.focus();
  });
  app.on('window-all-closed', () => app.quit());
  app.on('before-quit', () => running?.worker.kill());
  void app.whenReady().then(() => {
    app.setAppUserModelId('in.yoginetwork.auditor');
    store = new AuditStore(path.join(app.getPath('userData'), 'audits'));
    // Stops Chromium from downloading dictionaries; the app only connects to the website being audited.
    session.defaultSession.setSpellCheckerEnabled(false);
    session.defaultSession.setPermissionRequestHandler((_contents, _permission, done) => done(false));
    if (app.isPackaged) Menu.setApplicationMenu(null);
    handle('audit:start', async (input: unknown): Promise<StartResult> => {
      if (running !== null) return { status: 'error', message: 'An audit is already running.' };
      let settings: AuditSettings;
      try { settings = parseSettings(input); } catch (error) { return { status: 'error', message: (error as Error).message }; }
      return runWorker(settings);
    });
    handle('audit:cancel', () => { running?.cancel(); });
    handle('audit:list', () => store.list());
    handle('audit:open', (id: string) => store.view(String(id)));
    handle('audit:remove', (id: string) => store.remove(String(id)));
    handle('audit:export', (id: string, format: ExportFormat) => exportAudit(String(id), format));
    handle('app:link', (url: string) => openLink(String(url)));
    handle('app:version', () => app.getVersion());
    createWindow();
  });
}
