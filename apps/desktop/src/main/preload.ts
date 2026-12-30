import { contextBridge, ipcRenderer } from 'electron';
import type { AuditorApi, Progress } from '../shared/types.js';

const api: AuditorApi = {
  start: (settings) => ipcRenderer.invoke('audit:start', settings),
  cancel: () => ipcRenderer.invoke('audit:cancel'),
  onProgress: (listener) => {
    const handler = (_event: unknown, progress: Progress): void => listener(progress);
    ipcRenderer.on('audit:progress', handler);
    return () => { ipcRenderer.removeListener('audit:progress', handler); };
  },
  list: () => ipcRenderer.invoke('audit:list'),
  open: (id) => ipcRenderer.invoke('audit:open', id),
  remove: (id) => ipcRenderer.invoke('audit:remove', id),
  exportAudit: (id, format) => ipcRenderer.invoke('audit:export', id, format),
  openLink: (url) => ipcRenderer.invoke('app:link', url),
  version: () => ipcRenderer.invoke('app:version'),
};

contextBridge.exposeInMainWorld('auditor', api);
