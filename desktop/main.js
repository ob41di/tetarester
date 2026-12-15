// TETA Rester desktop app: runs in the tray / menu bar, dims every screen during breaks.
const { app, BrowserWindow, Tray, Menu, ipcMain, screen, powerMonitor, nativeImage, globalShortcut, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
let autoUpdater = null;
try { ({ autoUpdater } = require('electron-updater')); } catch (e) { /* not installed in dev */ }

if (!app.requestSingleInstanceLock()) { app.quit(); process.exit(0); }
if (process.platform === 'win32') app.setAppUserModelId('au.teta.rester');

const isMac = process.platform === 'darwin';
const isStore = !!process.windowsStore;   // Microsoft Store (MSIX) build: the Store handles updates and start-up
const ICON = path.join(__dirname, 'build', 'icon.png');
const TRAY_ICON = path.join(__dirname, 'build', isMac ? 'trayTemplate.png' : 'tray.png');
const POPUP_PRELOAD = path.join(__dirname, 'popup-preload.js');

let win = null, tray = null, toastWin = null, toastTimer = null, toastBusy = false, overlays = [];
let quitting = false, locked = false, toldAboutTray = false, status = {}, menuKey = '';
let updState = { state: 'idle' }, autoCheck = true, updTimer = null, firstCheckDone = false;

const startedHidden = () =>
  process.argv.includes('--hidden') || (isMac && app.getLoginItemSettings().wasOpenedAtLogin) ||
  (isStore && os.uptime() < 240);   // Store start-up task passes no arguments, so treat a launch just after sign-in as a start-up launch

/* ---------------- main window ---------------- */
function createWindow() {
  const wa = screen.getPrimaryDisplay().workAreaSize;     // fit the window to this screen
  win = new BrowserWindow({
    width: Math.min(1240, Math.round(wa.width * 0.82)), height: Math.min(960, Math.round(wa.height * 0.9)),
    minWidth: 420, minHeight: 520, center: true, show: false,
    title: 'TETA Rester', icon: ICON, backgroundColor: '#0d1a1e', autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      backgroundThrottling: false,              // keep timers exact while hidden
      autoplayPolicy: 'no-user-gesture-required'
    }
  });
  win.loadFile(path.join(__dirname, 'ui', 'index.html'));
  win.once('ready-to-show', () => { if (!startedHidden()) showWin(); });
  win.on('close', e => {
    if (quitting) return;
    e.preventDefault();
    hideWin();
    if (!toldAboutTray) {
      toldAboutTray = true;
      showToast({ kind: 'info', title: 'Rester is still running', text: isMac ? 'Find it in your menu bar at the top of the screen.' : 'Find it in your system tray, near the clock.', actions: [], ms: 7000 });
    }
  });
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('file:')) { e.preventDefault(); shell.openExternal(url); } });
}
function showWin() {
  if (!win) return;
  if (isMac && app.dock) app.dock.show();
  if (win.isMinimized()) win.restore();
  win.show(); win.focus();
}
function hideWin() {
  if (!win) return;
  win.hide();
  if (isMac && app.dock) app.dock.hide();
}
const send = cmd => () => { if (win && !win.isDestroyed()) win.webContents.send('cmd', cmd); };

/* ---------------- full-screen break overlays (every display) ---------------- */
function closeOverlays() {
  overlays.forEach(w => { if (!w.isDestroyed()) w.destroy(); });
  overlays = [];
}
function showOverlays(data) {
  closeOverlays(); hideToast();
  const active = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
  for (const d of screen.getAllDisplays()) {
    const main = d.id === active.id;
    const w = new BrowserWindow({
      x: d.bounds.x, y: d.bounds.y, width: d.bounds.width, height: d.bounds.height,
      frame: false, transparent: true, backgroundColor: '#00000000', hasShadow: false,
      alwaysOnTop: true, skipTaskbar: true, resizable: false, movable: false, minimizable: false,
      maximizable: false, fullscreenable: false, enableLargerThanScreen: true, focusable: main, show: false,
      webPreferences: { preload: POPUP_PRELOAD, contextIsolation: true, backgroundThrottling: false }
    });
    w.setAlwaysOnTop(true, 'screen-saver');
    w.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: true });
    w.loadFile(path.join(__dirname, 'overlay.html'));
    w.webContents.once('did-finish-load', () => {
      if (w.isDestroyed()) return;
      w.webContents.send('data', { ...data, main });
      w.setBounds(d.bounds);
      if (main) { w.show(); w.focus(); } else w.showInactive();
    });
    overlays.push(w);
  }
}

/* ---------------- small corner nudges ---------------- */
function hideToast() {
  clearTimeout(toastTimer);
  if (toastWin && !toastWin.isDestroyed()) toastWin.destroy();
  toastWin = null; toastBusy = false;
}
function placeToast(w, h) {
  if (!toastWin || toastWin.isDestroyed()) return;
  const wa = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea;
  const W = Math.min(440, Math.max(80, Math.ceil(w))), H = Math.min(280, Math.max(80, Math.ceil(h)));
  toastWin.setBounds({ x: wa.x + wa.width - W - 8, y: wa.y + wa.height - H - 8, width: W, height: H });
}
function showToast(t) {
  hideToast();
  toastBusy = !!(t.actions && t.actions.length);
  toastWin = new BrowserWindow({
    width: 420, height: 150, frame: false, transparent: true, backgroundColor: '#00000000', hasShadow: false,
    alwaysOnTop: true, skipTaskbar: true, resizable: false, movable: false, minimizable: false, maximizable: false,
    fullscreenable: false, focusable: false, show: false,
    webPreferences: { preload: POPUP_PRELOAD, contextIsolation: true }
  });
  toastWin.setAlwaysOnTop(true, 'floating');
  toastWin.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: true });
  if (t.kind === 'water') placeToast(100, 100); else placeToast(420, 150);
  toastWin.loadFile(path.join(__dirname, 'toast.html'));
  const w = toastWin;
  w.webContents.once('did-finish-load', () => { if (!w.isDestroyed()) { w.webContents.send('data', t); w.showInactive(); } });
  if (t.ms) toastTimer = setTimeout(() => { if (toastWin === w) hideToast(); }, t.ms);
}

/* ---------------- tray / menu bar ---------------- */
function createTray() {
  const img = nativeImage.createFromPath(TRAY_ICON);
  if (isMac) img.setTemplateImage(true);
  tray = new Tray(isMac ? img : img.resize({ width: 16, height: 16 }));
  tray.setToolTip('TETA Rester');
  if (!isMac) tray.on('click', showWin);
  updateMenu(true);
}
function updateMenu(force) {
  if (!tray) return;
  const s = status;
  tray.setToolTip('TETA Rester\n' + (s.tooltip || ''));
  if (isMac) tray.setTitle(s.title ? ' ' + s.title : '');
  const key = [s.line, s.paused, s.focusing, s.inBreak, s.notify, s.launch].join('|');
  if (!force && key === menuKey) return;
  menuKey = key;
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: s.line || 'TETA Rester', enabled: false },
    { type: 'separator' },
    { label: 'Take a break now', click: send('break-now'), enabled: !s.inBreak, accelerator: 'CommandOrControl+Alt+B' },
    s.paused
      ? { label: 'Resume', click: send('resume'), accelerator: 'CommandOrControl+Alt+P' }
      : { label: 'Pause', submenu: [
          { label: 'For 30 minutes', click: send('pause-30') },
          { label: 'For 1 hour (meeting)', click: send('pause-60') },
          { label: 'Until tomorrow', click: send('pause-tomorrow') },
          { label: 'Until I resume', click: send('pause-toggle'), accelerator: 'CommandOrControl+Alt+P' }
        ] },
    s.focusing
      ? { label: 'End focus mode', click: send('focus-end') }
      : { label: 'Focus mode', submenu: [
          { label: '45 minutes', click: send('focus-45') },
          { label: '90 minutes', click: send('focus-90') }
        ] },
    { type: 'separator' },
    { label: 'Notifications', type: 'checkbox', checked: s.notify !== false, click: send('toggle-notify') },
    { label: isMac ? 'Start at login' : 'Start with Windows', type: 'checkbox', checked: s.launch !== false, click: send('toggle-login') },
    { type: 'separator' },
    { label: 'Open Rester', click: showWin },
    { label: 'Settings…', click: () => { showWin(); send('settings')(); } },
    { label: 'Start fresh…', click: () => { showWin(); send('start-fresh')(); } },
    { type: 'separator' },
    { label: 'Quit TETA Rester', click: () => { quitting = true; app.quit(); } }
  ]));
}

/* ---------------- auto-update ---------------- */
function sendUpd(s) {
  updState = { ...s, current: app.getVersion() };
  if (win && !win.isDestroyed()) win.webContents.send('update', updState);
}
function releaseUrl() {
  try {
    const y = fs.readFileSync(path.join(process.resourcesPath, 'app-update.yml'), 'utf8');
    const o = /owner:\s*(.+)/.exec(y), r = /repo:\s*(.+)/.exec(y);
    if (o && r) return `https://github.com/${o[1].trim()}/${r[1].trim()}/releases/latest`;
  } catch (e) {}
  return null;
}
const shortErr = e => String((e && e.message) || e).split('\n')[0];
function setupUpdater() {
  if (isStore) { sendUpd({ state: 'store' }); return; }
  if (!autoUpdater || !app.isPackaged) return;
  autoUpdater.autoDownload = !isMac;          // Mac apps must be signed to self-install; offer a download instead
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on('checking-for-update', () => sendUpd({ state: 'checking' }));
  autoUpdater.on('update-not-available', () => sendUpd({ state: 'none' }));
  autoUpdater.on('update-available', info => {
    if (isMac) {
      sendUpd({ state: 'mac-available', version: info.version });
      showToast({ kind: 'update', title: `Rester ${info.version} is available`, text: 'Download it and drag it into Applications to update. Your settings are kept.', actions: [{ id: 'upd-later', label: 'Later' }, { id: 'upd-download', label: 'Download', primary: true }], ms: 30000 });
    } else sendUpd({ state: 'downloading', version: info.version, percent: 0 });
  });
  autoUpdater.on('download-progress', p => sendUpd({ state: 'downloading', version: updState.version, percent: Math.round(p.percent) }));
  autoUpdater.on('update-downloaded', info => {
    sendUpd({ state: 'ready', version: info.version });
    showToast({ kind: 'update', title: `Rester ${info.version} is ready`, text: 'Restart to finish updating. It takes a few seconds, and your settings are kept.', actions: [{ id: 'upd-later', label: 'Later' }, { id: 'upd-install', label: 'Restart now', primary: true }], ms: 0 });
  });
  autoUpdater.on('error', e => sendUpd({ state: 'error', message: shortErr(e) }));
}
function checkUpdates() {
  if (isStore) { sendUpd({ state: 'store' }); return; }
  if (!app.isPackaged || !autoUpdater) { sendUpd({ state: 'dev' }); return; }
  if (updState.state === 'ready' || updState.state === 'downloading') { sendUpd(updState); return; }
  autoUpdater.checkForUpdates().catch(e => sendUpd({ state: 'error', message: shortErr(e) }));
}
function installUpdate() {
  if (isMac) { const u = releaseUrl(); if (u) shell.openExternal(u); return; }
  if (updState.state === 'ready' && autoUpdater) { quitting = true; closeOverlays(); hideToast(); autoUpdater.quitAndInstall(true, true); }
}
function scheduleChecks() {
  clearInterval(updTimer);
  if (!autoCheck) return;
  if (!firstCheckDone) { firstCheckDone = true; setTimeout(checkUpdates, 15000); }
  updTimer = setInterval(checkUpdates, 6 * 60 * 60 * 1000);
}

/* ---------------- IPC ---------------- */
ipcMain.on('break:show', (_e, d) => showOverlays(d));
ipcMain.on('break:close', () => closeOverlays());
ipcMain.on('overlay:end', (_e, how) => { closeOverlays(); if (win && !win.isDestroyed()) win.webContents.send('break:ended', how); });
ipcMain.on('toast:show', (_e, t) => {
  if (overlays.length) return;                                // never over a break
  if (t.kind === 'water' && toastWin && toastBusy) return;    // don't cover a pop-up that's waiting for you
  showToast(t);
});
ipcMain.on('toast:hide', () => hideToast());
ipcMain.on('toast:size', (_e, s) => placeToast(s.w, s.h));
ipcMain.on('tray:set', (_e, on) => {
  if (on && !tray) createTray();
  else if (!on && tray) { tray.destroy(); tray = null; menuKey = ''; }
});
ipcMain.on('toast:click', (_e, id) => {
  hideToast();
  if (id === 'upd-install') return installUpdate();
  if (id === 'upd-download') return installUpdate();
  if (id === 'upd-later') return;
  if (win && !win.isDestroyed()) win.webContents.send('toast:action', id);
});
ipcMain.handle('app:version', () => app.getVersion());
ipcMain.handle('update:state', () => ({ ...updState, current: app.getVersion() }));
ipcMain.on('update:check', () => checkUpdates());
ipcMain.on('update:install', () => installUpdate());
ipcMain.on('update:auto', (_e, on) => { autoCheck = !!on; scheduleChecks(); });
ipcMain.on('status', (_e, s) => { status = s || {}; updateMenu(false); });
ipcMain.on('win:show', () => showWin());
ipcMain.on('login-item', (_e, on) => {
  if (!app.isPackaged || isStore) return;   // dev build: don't register; Store build: Windows' startup task handles it
  app.setLoginItemSettings({ openAtLogin: !!on, openAsHidden: true, args: ['--hidden'] });
});

/* ---------------- lifecycle ---------------- */
app.on('second-instance', showWin);
app.on('activate', showWin);
app.on('before-quit', () => { quitting = true; });
app.on('window-all-closed', () => { /* keep running in the tray */ });
app.on('will-quit', () => globalShortcut.unregisterAll());

app.whenReady().then(() => {
  if (!isMac) Menu.setApplicationMenu(null);
  createWindow();
  createTray();
  setupUpdater();
  try {
    globalShortcut.register('CommandOrControl+Alt+B', send('break-now'));
    globalShortcut.register('CommandOrControl+Alt+P', send('pause-toggle'));
  } catch (e) { /* shortcut taken by another app */ }

  powerMonitor.on('lock-screen', () => { locked = true; });
  powerMonitor.on('unlock-screen', () => { locked = false; });
  setInterval(() => {
    if (win && !win.isDestroyed()) win.webContents.send('sys', { idle: powerMonitor.getSystemIdleTime(), locked });
  }, 1000);
});
