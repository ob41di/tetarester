const { contextBridge, ipcRenderer } = require('electron');
const on = (ch, cb) => ipcRenderer.on(ch, (_e, v) => cb(v));
contextBridge.exposeInMainWorld('resterDesktop', {
  platform: process.platform,
  showBreak: d => ipcRenderer.send('break:show', d),
  closeBreak: () => ipcRenderer.send('break:close'),
  toast: t => ipcRenderer.send('toast:show', t),
  hideToast: () => ipcRenderer.send('toast:hide'),
  status: s => ipcRenderer.send('status', s),
  setLoginItem: v => ipcRenderer.send('login-item', v),
  show: () => ipcRenderer.send('win:show'),
  setTray: v => ipcRenderer.send('tray:set', v),
  version: () => ipcRenderer.invoke('app:version'),
  updateState: () => ipcRenderer.invoke('update:state'),
  checkUpdate: () => ipcRenderer.send('update:check'),
  installUpdate: () => ipcRenderer.send('update:install'),
  setAutoUpdate: v => ipcRenderer.send('update:auto', v),
  onUpdate: cb => on('update', cb),
  onBreakEnd: cb => on('break:ended', cb),
  onToastAction: cb => on('toast:action', cb),
  onCommand: cb => on('cmd', cb),
  onSys: cb => on('sys', cb)
});
