'use strict';

const { app, BrowserWindow, Menu, Tray, globalShortcut, ipcMain, shell, nativeImage, screen } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { bounded, isTrustedPage } = require('./logic');

const HOME = 'https://weread.qq.com/';
const SHORTCUTS = {
  visibility: 'CommandOrControl+Alt+Q',
  mode: 'CommandOrControl+Alt+R',
  previous: 'CommandOrControl+Alt+Up',
  next: 'CommandOrControl+Alt+Down',
  passthrough: 'CommandOrControl+Alt+X'
};

let reader;
let tray;
let mode = 'normal';
let passthrough = false;
let settings;

function settingsPath() { return path.join(app.getPath('userData'), 'settings.json'); }

function loadSettings() {
  let saved = {};
  try { saved = JSON.parse(fs.readFileSync(settingsPath(), 'utf8')); } catch { /* first run */ }
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) saved = {};
  const { width = 650, height = 680, x, y, fontSize = 17, textOpacity = 0.86, textColor = '#25313b' } = saved;
  const bounds = { width: bounded(width, 650, 280, 1800), height: bounded(height, 680, 150, 1200) };
  if (Number.isFinite(x) && Number.isFinite(y)) {
    const point = screen.getDisplayNearestPoint({ x, y }).workArea;
    bounds.x = Math.round(Math.max(point.x, Math.min(x, point.x + point.width - 100)));
    bounds.y = Math.round(Math.max(point.y, Math.min(y, point.y + point.height - 40)));
  }
  return { bounds, fontSize: bounded(fontSize, 17, 11, 32),
    textOpacity: bounded(textOpacity, 0.86, 0.2, 1),
    textColor: /^#[\da-fA-F]{6}$/.test(textColor) ? textColor : '#25313b' };
}

function saveSettings() {
  if (!reader || reader.isDestroyed()) return;
  settings.bounds = reader.getBounds();
  try {
    fs.mkdirSync(app.getPath('userData'), { recursive: true });
    fs.writeFileSync(settingsPath(), JSON.stringify(settings, null, 2));
  } catch (error) { console.error('Unable to save settings:', error); }
}

function sendState() {
  if (reader && !reader.isDestroyed()) reader.webContents.send('reader:state', {
    mode, passthrough, settings: { fontSize: settings.fontSize, textOpacity: settings.textOpacity, textColor: settings.textColor }
  });
  updateTray();
}

function setMode(next) {
  if (!reader || reader.isDestroyed()) return;
  mode = next;
  if (mode === 'normal' && passthrough) setPassthrough(false);
  reader.setAlwaysOnTop(mode === 'quiet', 'floating');
  reader.setSkipTaskbar(mode === 'quiet');
  sendState();
}

function setPassthrough(value) {
  if (!reader || reader.isDestroyed()) return;
  passthrough = mode === 'quiet' && !!value;
  reader.setIgnoreMouseEvents(passthrough, { forward: true });
  sendState();
}

function toggleVisibility() {
  if (!reader || reader.isDestroyed()) return;
  if (reader.isVisible()) reader.hide();
  else { reader.show(); reader.focus(); }
  updateTray();
}

function navigate(url) {
  if (isTrustedPage(url)) reader.loadURL(url);
  else if (/^https:\/\//.test(url)) shell.openExternal(url);
}

function createReader() {
  reader = new BrowserWindow({
    ...settings.bounds,
    show: false, frame: false, transparent: true, backgroundColor: '#00000000',
    resizable: true, minWidth: 280, minHeight: 150, autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'), contextIsolation: true,
      nodeIntegration: false, sandbox: true, spellcheck: false,
      partition: 'persist:weread'
    }
  });
  reader.once('ready-to-show', () => reader.show());
  reader.on('close', (event) => { event.preventDefault(); reader.hide(); updateTray(); });
  reader.on('move', saveSettings);
  reader.on('resize', saveSettings);
  reader.webContents.on('did-finish-load', sendState);
  reader.webContents.on('will-navigate', (event, url) => {
    if (isTrustedPage(url)) return;
    event.preventDefault();
    if (/^https:\/\//.test(url)) shell.openExternal(url);
  });
  reader.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  reader.loadURL(HOME);
}

function trayIcon() {
  // A simple embedded 16x16 PNG; packaged applications need no external icon file.
  return nativeImage.createFromDataURL('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAAqUlEQVR4nO2XMQ6AIAxFwXgW3XXWw8OMO15GJxMJrdRIQU3/BpL+ZyHho5SosnRqQTdM21OTdbGoD/ohhzEFpClljtWNALjMsfpgB0oqAOD+e8iH3AHvjPLOkE2o69+1Bbl0p1MtZ3EWgH6cg7F3Jpo75il6vAWQ+R398xAKgAAIQHWA794F62J1KpTkuAvO4TRKqSVS0RkgOgNXGT63OQjACQHVrf4yEu0LrkmnwRsi/gAAAABJRU5ErkJggg==');
}

function updateTray() {
  if (!tray) return;
  const visible = reader && !reader.isDestroyed() && reader.isVisible();
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: visible ? '隐藏窗口  Ctrl+Alt+Q' : '显示窗口  Ctrl+Alt+Q', click: toggleVisibility },
    { label: mode === 'quiet' ? '返回正常模式  Ctrl+Alt+R' : '进入透明模式  Ctrl+Alt+R', click: () => setMode(mode === 'quiet' ? 'normal' : 'quiet') },
    { label: '鼠标穿透  Ctrl+Alt+X', enabled: mode === 'quiet', type: 'checkbox', checked: passthrough, click: () => setPassthrough(!passthrough) },
    { type: 'separator' },
    { label: '上一页  Ctrl+Alt+↑', click: () => reader.webContents.send('reader:page', 'previous') },
    { label: '下一页  Ctrl+Alt+↓', click: () => reader.webContents.send('reader:page', 'next') },
    { type: 'separator' },
    { label: '打开微信读书首页', click: () => navigate(HOME) },
    { label: '退出', click: () => { saveSettings(); reader.removeAllListeners('close'); app.quit(); } }
  ]));
}

function registerShortcuts() {
  const actions = {
    visibility: toggleVisibility,
    mode: () => setMode(mode === 'quiet' ? 'normal' : 'quiet'),
    previous: () => reader.webContents.send('reader:page', 'previous'),
    next: () => reader.webContents.send('reader:page', 'next'),
    passthrough: () => setPassthrough(!passthrough)
  };
  for (const [key, accelerator] of Object.entries(SHORTCUTS)) {
    if (!globalShortcut.register(accelerator, actions[key])) console.warn(`Shortcut unavailable: ${accelerator}`);
  }
}

app.whenReady().then(() => {
  if (!app.requestSingleInstanceLock()) { app.quit(); return; }
  settings = loadSettings();
  ipcMain.handle('reader:command', (event, action, value) => {
    if (!reader || event.sender !== reader.webContents) return;
    switch (action) {
      case 'toggle-mode': setMode(mode === 'quiet' ? 'normal' : 'quiet'); break;
      case 'hide': reader.hide(); updateTray(); break;
      case 'home': navigate(HOME); break;
      case 'back': {
        const history = reader.webContents.navigationHistory;
        if (history.canGoBack()) history.goBack();
        break;
      }
      case 'passthrough': setPassthrough(!passthrough); break;
      case 'font': settings.fontSize = bounded(settings.fontSize + Number(value), 17, 11, 32); sendState(); saveSettings(); break;
      case 'opacity': settings.textOpacity = bounded(settings.textOpacity + Number(value), 0.86, 0.2, 1); sendState(); saveSettings(); break;
      case 'color': settings.textColor = settings.textColor === '#25313b' ? '#e8e9ea' : '#25313b'; sendState(); saveSettings(); break;
    }
  });
  createReader();
  tray = new Tray(trayIcon());
  tray.setToolTip('Read Quietly');
  tray.on('double-click', toggleVisibility);
  updateTray();
  registerShortcuts();
  app.on('second-instance', () => { reader.show(); reader.focus(); });
});

app.on('window-all-closed', () => {});
app.on('will-quit', () => globalShortcut.unregisterAll());
