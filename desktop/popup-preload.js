const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('popup', {
  onData: cb => ipcRenderer.on('data', (_e, d) => cb(d)),
  end: how => ipcRenderer.send('overlay:end', how),
  click: id => ipcRenderer.send('toast:click', id),
  size: h => ipcRenderer.send('toast:size', h)
});
