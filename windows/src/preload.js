'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('dnApp', {
  onQuit: f => { ipcRenderer.on('quit', async () => { try { await f(); } catch {} ipcRenderer.send('quit-ok'); }); },
  writeBackup: (name, data) => ipcRenderer.invoke('backup', name, data),
  openBackups: () => ipcRenderer.invoke('open-backups'),
});
