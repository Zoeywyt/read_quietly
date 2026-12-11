'use strict';

const { app, BrowserWindow, Menu, Tray, globalShortcut, ipcMain, shell, nativeImage, screen, safeStorage } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { bounded, isTrustedPage } = require('./logic');

const HOME = 'https://weread.qq.com/';
const SHORTCUTS = {
  visibility: 'CommandOrControl+Alt+Q',
  mode: 'CommandOrControl+Alt+R',
  passthrough: 'CommandOrControl+Alt+X'
};

let reader;
let annotationWindow;
let dockingAnnotation = false;
let annotationKey = '';
let annotationTypography = { fontFamily: 'system-ui, sans-serif', fontWeight: '400', fontStyle: 'normal' };
const failedDirectionShortcuts = new Set();
let tray;
let mode = 'quiet';
let passthrough = false;
let settings;
let shelfWindow;
let apiKey = '';

const GATEWAY = 'https://i.weread.qq.com/api/agent/gateway';
const SKILL_VERSION = '1.0.6';
function keyPath() { return path.join(app.getPath('userData'), 'weread-key.bin'); }
function loadKey() {
  try {
    if (safeStorage.isEncryptionAvailable()) apiKey = safeStorage.decryptString(fs.readFileSync(keyPath()));
  } catch { apiKey = ''; }
}
function saveKey(key) {
  if (!safeStorage.isEncryptionAvailable()) throw new Error('系统加密存储不可用，暂时无法保存 Key');
  fs.mkdirSync(app.getPath('userData'), { recursive: true });
  fs.writeFileSync(keyPath(), safeStorage.encryptString(key), { mode: 0o600 });
  apiKey = key;
}
async function fetchShelf(key) {
  const response = await fetch(GATEWAY, {
    method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ api_name: '/shelf/sync', skill_version: SKILL_VERSION }),
    signal: AbortSignal.timeout(15000)
  });
  if (!response.ok) throw new Error(response.status === 401 || response.status === 403
    ? 'Key 无效或授权已失效，请重新获取' : `微信读书接口返回 HTTP ${response.status}`);
  const data = await response.json();
  if (data.errcode !== 0) throw new Error(String(data.errmsg || `微信读书接口错误 ${data.errcode}`).slice(0, 180));
  if (!Array.isArray(data.books) || !Array.isArray(data.albums)) throw new Error('书架响应格式发生变化，请检查官方 Skill 版本');
  const books = data.books.map((book) => ({ title: String(book.title || ''), author: String(book.author || ''),
    readerLink: isTrustedPage(book.readerLink) ? book.readerLink : '',
    deepLink: isTrustedPage(book.deepLink) ? book.deepLink : '' }));
  const albums = data.albums.map((album) => ({ title: String(album.albumInfo?.name || ''),
    author: String(album.albumInfo?.authorName || '') }));
  return { books, albums, hasMp: !!data.mp, upgradeInfo: data.upgrade_info ? '官方 Skill 有可用更新' : '' };
}
function showShelf() {
  if (shelfWindow && !shelfWindow.isDestroyed()) { shelfWindow.show(); shelfWindow.focus(); return; }
  shelfWindow = new BrowserWindow({ width: 720, height: 650, minWidth: 500, minHeight: 440,
    title: 'Read Quietly · 我的书架', autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'shelf-preload.js'), contextIsolation: true,
      nodeIntegration: false, sandbox: true } });
  shelfWindow.loadFile(path.join(__dirname, 'shelf.html'));
  shelfWindow.on('closed', () => { shelfWindow = undefined; });
  shelfWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  shelfWindow.webContents.on('will-navigate', (event) => event.preventDefault());
}

function settingsPath() { return path.join(app.getPath('userData'), 'settings.json'); }

function loadSettings() {
  let saved = {};
  try { saved = JSON.parse(fs.readFileSync(settingsPath(), 'utf8')); } catch { /* first run */ }
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) saved = {};
  const savedBounds = saved.bounds && typeof saved.bounds === 'object' ? saved.bounds : saved;
  const { width = 650, height = 680, x, y } = savedBounds;
  const { fontSize = 17, textOpacity = 0.86 } = saved;
  const bounds = { width: bounded(width, 650, 280, 1800), height: bounded(height, 680, 150, 1200) };
  if (Number.isFinite(x) && Number.isFinite(y)) {
    const point = screen.getDisplayNearestPoint({ x, y }).workArea;
    bounds.x = Math.round(Math.max(point.x, Math.min(x, point.x + point.width - 100)));
    bounds.y = Math.round(Math.max(point.y, Math.min(y, point.y + point.height - 40)));
  }
  return { bounds, fontSize: bounded(fontSize, 17, 11, 32),
    textOpacity: bounded(textOpacity, 0.86, 0.2, 1),
    textColor: '#ffffff' };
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
  updateAnnotationAppearance();
  updateTray();
}

function updateAnnotationAppearance() {
  if (!annotationWindow || annotationWindow.isDestroyed() || !settings) return;
  const appearance = JSON.stringify({
    fontSize: settings.fontSize, textOpacity: settings.textOpacity, textColor: '#ffffff',
    fontFamily: annotationTypography.fontFamily, fontWeight: annotationTypography.fontWeight,
    fontStyle: annotationTypography.fontStyle
  });
  annotationWindow.webContents.executeJavaScript(`(() => {
    const value = ${appearance};
    document.documentElement.style.setProperty('--rq-font-size', value.fontSize + 'px');
    document.documentElement.style.setProperty('--rq-opacity', String(value.textOpacity));
    document.documentElement.style.setProperty('--rq-color', value.textColor);
    document.documentElement.style.setProperty('--rq-font-family', value.fontFamily);
    document.documentElement.style.setProperty('--rq-font-weight', value.fontWeight);
    document.documentElement.style.setProperty('--rq-font-style', value.fontStyle);
  })()`).catch(() => {});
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

function cursorInsideReader() {
  if (!reader || reader.isDestroyed()) return false;
  if (reader.isFocused() || (annotationWindow && !annotationWindow.isDestroyed() && annotationWindow.isFocused())) return true;
  const point = screen.getCursorScreenPoint();
  const windows = [reader];
  if (annotationWindow && !annotationWindow.isDestroyed() && annotationWindow.isVisible()) windows.push(annotationWindow);
  return windows.some((window) => {
    const bounds = window.getBounds();
    return point.x >= bounds.x && point.x < bounds.x + bounds.width &&
      point.y >= bounds.y && point.y < bounds.y + bounds.height;
  });
}

function turnPage(direction) {
  if (!reader || reader.isDestroyed()) return;
  const keyCode = direction === 'previous' ? 'Left' : 'Right';
  reader.webContents.focus();
  reader.webContents.sendInputEvent({ type: 'keyDown', keyCode });
  reader.webContents.sendInputEvent({ type: 'keyUp', keyCode });
}

function attachLocalShortcutFallback(webContents) {
  webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown' || !input.control || input.alt || input.meta || input.shift) return;
    const direction = String(input.key || '').replace(/^Arrow/, '').toLowerCase();
    if (!failedDirectionShortcuts.has(direction)) return;
    event.preventDefault();
    pageOrMove(direction);
  });
}

function pageOrMove(direction) {
  if (!reader || reader.isDestroyed()) return;
  if (cursorInsideReader()) {
    turnPage(['up', 'left'].includes(direction) ? 'previous' : 'next');
    return;
  }
  const bounds = reader.getBounds();
  const distance = 24;
  if (direction === 'up') bounds.y -= distance;
  if (direction === 'down') bounds.y += distance;
  if (direction === 'left') bounds.x -= distance;
  if (direction === 'right') bounds.x += distance;
  reader.setBounds(bounds);
  saveSettings();
}

function dockAnnotationWindow() {
  if (dockingAnnotation || !reader || reader.isDestroyed() || !annotationWindow || annotationWindow.isDestroyed()) return;
  dockingAnnotation = true;
  try {
    const host = reader.getBounds();
    const work = screen.getDisplayMatching(host).workArea;
    const width = Math.min(440, Math.max(220, work.width - host.width));
    const rightEdge = work.x + work.width;
    if (host.x + host.width + width > rightEdge) {
      host.x = Math.max(work.x, rightEdge - host.width - width);
      reader.setBounds(host);
    }
    const y = Math.max(work.y, Math.min(host.y, work.y + work.height - 180));
    const height = Math.max(180, Math.min(host.height, work.y + work.height - y));
    annotationWindow.setBounds({
      x: Math.round(host.x + host.width), y: Math.round(y),
      width: Math.round(width), height: Math.round(height)
    });
  } finally { dockingAnnotation = false; }
}

function showAnnotation(payload) {
  const input = payload && typeof payload === 'object' ? payload : { text: payload };
  const content = String(input.text || '').trim().slice(0, 12000);
  const key = String(input.key || content).trim().slice(0, 2000);
  if (input.typography && typeof input.typography === 'object') {
    const family = String(input.typography.fontFamily || '').slice(0, 300);
    const weight = String(input.typography.fontWeight || '').slice(0, 20);
    const style = String(input.typography.fontStyle || '').slice(0, 20);
    if (family && !/[<>{};]/.test(family)) annotationTypography.fontFamily = family;
    if (/^(?:normal|bold|[1-9]00)$/.test(weight)) annotationTypography.fontWeight = weight;
    if (/^(?:normal|italic|oblique)$/.test(style)) annotationTypography.fontStyle = style;
  }
  if (!content) return;
  if (annotationWindow && !annotationWindow.isDestroyed() && annotationWindow.isVisible() && key === annotationKey) {
    annotationWindow.hide();
    return;
  }
  annotationKey = key;
  if (!annotationWindow || annotationWindow.isDestroyed()) {
    annotationWindow = new BrowserWindow({
      show: false, width: 440, height: 320, minWidth: 220, minHeight: 180,
      title: '划线内容', autoHideMenuBar: true, frame: false, transparent: true,
      backgroundColor: '#00000000', hasShadow: false, alwaysOnTop: true, skipTaskbar: true,
      parent: reader, modal: false, movable: false, resizable: false,
      minimizable: false, maximizable: false,
      webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true }
    });
    attachLocalShortcutFallback(annotationWindow.webContents);
    annotationWindow.on('closed', () => { annotationWindow = undefined; });
  }
  const escaped = content.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  const color = '#ffffff';
  const opacity = settings.textOpacity;
  const fontSize = settings.fontSize;
  const html = `<!doctype html><meta charset="utf-8"><title>划线内容</title><style>
    :root{--rq-color:${color};--rq-opacity:${opacity};--rq-font-size:${fontSize}px;--rq-font-family:system-ui,sans-serif;--rq-font-weight:400;--rq-font-style:normal}
    html,body{margin:0;min-height:100%;background:transparent;color:var(--rq-color);font-family:var(--rq-font-family);
      font-size:var(--rq-font-size);font-weight:var(--rq-font-weight);font-style:var(--rq-font-style);line-height:1.8}
    body{box-sizing:border-box;padding:22px;white-space:pre-wrap}
    .rq-close{position:fixed;right:6px;top:4px;width:24px;height:24px;padding:0;border:0;border-radius:5px;
      background:transparent;color:#fff;font:20px/24px system-ui,sans-serif;cursor:pointer;opacity:.3;-webkit-app-region:no-drag}
    .rq-close:hover{opacity:1;background:#ffffff26}
    main{background:transparent;opacity:var(--rq-opacity)}
  </style><button class="rq-close" title="关闭详情" aria-label="关闭详情" onclick="window.close()">×</button><main>${escaped}</main>`;
  annotationWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`).then(updateAnnotationAppearance);
  dockAnnotationWindow();
  annotationWindow.show(); annotationWindow.focus();
}

function createReader() {
  reader = new BrowserWindow({
    ...settings.bounds,
    show: false, frame: false, transparent: true, backgroundColor: '#00000000',
    alwaysOnTop: mode === 'quiet', skipTaskbar: mode === 'quiet',
    resizable: true, minWidth: 280, minHeight: 150, autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'), contextIsolation: true,
      nodeIntegration: false, sandbox: true, spellcheck: false,
      partition: 'persist:weread'
    }
  });
  // The bookshelf is the first-run entry point; open the reader on demand.
  reader.on('close', (event) => { event.preventDefault(); reader.hide(); updateTray(); });
  reader.on('move', () => { saveSettings(); dockAnnotationWindow(); });
  reader.on('resize', () => { saveSettings(); dockAnnotationWindow(); });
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
    { label: '我的书架 / 设置 Key', click: showShelf },
    { label: visible ? '隐藏窗口  Ctrl+Alt+Q' : '显示窗口  Ctrl+Alt+Q', click: toggleVisibility },
    { label: mode === 'quiet' ? '返回正常模式  Ctrl+Alt+R' : '进入透明模式  Ctrl+Alt+R', click: () => setMode(mode === 'quiet' ? 'normal' : 'quiet') },
    { label: '鼠标穿透  Ctrl+Alt+X', enabled: mode === 'quiet', type: 'checkbox', checked: passthrough, click: () => setPassthrough(!passthrough) },
    { type: 'separator' },
    { label: '上一页  Ctrl+↑ / Ctrl+←', click: () => turnPage('previous') },
    { label: '下一页  Ctrl+↓ / Ctrl+→', click: () => turnPage('next') },
    { type: 'separator' },
    { label: '打开微信读书首页', click: () => navigate(HOME) },
    { label: '退出', click: () => { saveSettings(); reader.removeAllListeners('close'); app.quit(); } }
  ]));
}

function registerShortcuts() {
  const actions = {
    visibility: toggleVisibility,
    mode: () => setMode(mode === 'quiet' ? 'normal' : 'quiet'),
    passthrough: () => setPassthrough(!passthrough)
  };
  for (const [key, accelerator] of Object.entries(SHORTCUTS)) {
    if (!globalShortcut.register(accelerator, actions[key])) console.warn(`Shortcut unavailable: ${accelerator}`);
  }
  for (const direction of ['Up', 'Down', 'Left', 'Right']) {
    const accelerator = `CommandOrControl+${direction}`;
    if (!globalShortcut.register(accelerator, () => pageOrMove(direction.toLowerCase()))) {
      failedDirectionShortcuts.add(direction.toLowerCase());
      console.warn(`Shortcut unavailable: ${accelerator}`);
    }
  }
  attachLocalShortcutFallback(reader.webContents);
}

app.whenReady().then(() => {
  if (!app.requestSingleInstanceLock()) { app.quit(); return; }
  settings = loadSettings();
  loadKey();
  ipcMain.handle('shelf:has-key', (event) => event.sender === shelfWindow?.webContents && !!apiKey);
  ipcMain.handle('shelf:load', async (event, submitted) => {
    if (event.sender !== shelfWindow?.webContents) return { error: '无效请求' };
    const key = submitted === undefined ? apiKey : String(submitted || '').trim();
    if (!/^wrk-[A-Za-z0-9_-]{12,}$/.test(key)) return { error: '请输入 wrk- 开头的微信读书 API Key' };
    try {
      const shelf = await fetchShelf(key);
      if (submitted !== undefined) saveKey(key);
      return { shelf };
    } catch (error) { return { error: error.name === 'TimeoutError' ? '连接超时，请检查网络' : error.message }; }
  });
  ipcMain.handle('shelf:open', (event, url) => {
    if (event.sender !== shelfWindow?.webContents || !isTrustedPage(url)) return false;
    navigate(url); reader.show(); reader.focus(); shelfWindow.hide(); return true;
  });
  ipcMain.handle('shelf:reader', (event) => {
    if (event.sender !== shelfWindow?.webContents) return;
    reader.show(); reader.focus(); shelfWindow.hide();
  });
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
      case 'opacity-set': settings.textOpacity = bounded(Number(value), 0.86, 0.2, 1); sendState(); saveSettings(); break;
      case 'get-bounds': return reader.getBounds();
      case 'resize': {
        const request = value && typeof value === 'object' ? value : {};
        const start = request.bounds && typeof request.bounds === 'object' ? request.bounds : {};
        const direction = typeof request.direction === 'string' ? request.direction : '';
        const dx = Number(request.dx); const dy = Number(request.dy);
        if (!Number.isFinite(dx) || !Number.isFinite(dy) ||
            !Number.isFinite(start.x) || !Number.isFinite(start.y) ||
            !Number.isFinite(start.width) || !Number.isFinite(start.height)) break;
        let x = start.x; let y = start.y; let width = start.width; let height = start.height;
        if (direction.includes('e')) width = Math.max(280, start.width + dx);
        if (direction.includes('s')) height = Math.max(150, start.height + dy);
        if (direction.includes('w')) { width = Math.max(280, start.width - dx); x = start.x + start.width - width; }
        if (direction.includes('n')) { height = Math.max(150, start.height - dy); y = start.y + start.height - height; }
        reader.setBounds({ x: Math.round(x), y: Math.round(y), width: Math.round(width), height: Math.round(height) });
        break;
      }
    }
  });
  ipcMain.on('reader:annotation', (event, text) => {
    if (reader && event.sender === reader.webContents) showAnnotation(text);
  });
  createReader();
  showShelf();
  tray = new Tray(trayIcon());
  tray.setToolTip('Read Quietly');
  tray.on('double-click', toggleVisibility);
  updateTray();
  registerShortcuts();
  app.on('second-instance', () => { reader.show(); reader.focus(); });
});

app.on('window-all-closed', () => {});
app.on('will-quit', () => globalShortcut.unregisterAll());
