const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  // Window controls
  minimize: () => ipcRenderer.send('window:minimize'),
  maximize: () => ipcRenderer.send('window:maximize'),
  close: () => ipcRenderer.send('window:close'),

  // Dialogs
  selectFolder: () => ipcRenderer.invoke('dialog:selectFolder'),
  selectTextFile: () => ipcRenderer.invoke('dialog:selectTextFile'),
  openFolder: (path) => ipcRenderer.invoke('shell:openFolder', path),

  // Video Renamer
  renamerPreview: (data) => ipcRenderer.invoke('renamer:preview', data),
  renamerExecute: (data) => ipcRenderer.invoke('renamer:execute', data),
  onRenamerProgress: (callback) => {
    ipcRenderer.on('renamer:progress', (event, data) => callback(data));
  },

  // Prompt Merger
  mergerScan: (data) => ipcRenderer.invoke('merger:scan', data),
  mergerPreview: (data) => ipcRenderer.invoke('merger:preview', data),
  mergerStart: (data) => ipcRenderer.invoke('merger:start', data),
  mergerStop: () => ipcRenderer.invoke('merger:stop'),
  onMergerProgress: (callback) => {
    ipcRenderer.on('merger:progress', (event, data) => callback(data));
  },

  // System
  checkFfmpeg: () => ipcRenderer.invoke('system:checkFfmpeg'),
  exportLog: (data) => ipcRenderer.invoke('logger:export', data),
});
