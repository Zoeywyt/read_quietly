'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('readQuietly', {
  hasKey: () => ipcRenderer.invoke('shelf:has-key'),
  load: (key) => ipcRenderer.invoke('shelf:load', key),
  open: (link) => ipcRenderer.invoke('shelf:open', link),
  reader: () => ipcRenderer.invoke('shelf:reader')
});
