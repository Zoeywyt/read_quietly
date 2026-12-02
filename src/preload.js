'use strict';

const { ipcRenderer } = require('electron');

const STYLE_ID = 'rq-style';
const TOOLBAR_ID = 'rq-toolbar';
let current = { mode: 'normal', passthrough: false,
  settings: { fontSize: 17, textOpacity: 0.86, textColor: '#ffffff' } };

function trusted() { return location.protocol === 'https:' && location.hostname === 'weread.qq.com'; }
function onReaderPage() { return location.pathname.startsWith('/web/reader/'); }
function command(action, value) { return trusted() ? ipcRenderer.invoke('reader:command', action, value) : Promise.resolve(); }

const css = `
  #${TOOLBAR_ID} {
    position: fixed !important; top: 0 !important; left: 0 !important;
    right: 0 !important; height: 35px !important; z-index: 2147483647 !important;
    display: flex !important; align-items: center !important; gap: 3px !important;
    box-sizing: border-box !important; padding: 0 8px !important;
    background: #26323d !important; color: #fff !important;
    font: 12px/1.3 system-ui, sans-serif !important;
    user-select: none !important; -webkit-user-select: none !important;
    -webkit-app-region: drag;
  }
  #${TOOLBAR_ID} button { all: unset !important; box-sizing: border-box !important;
    cursor: pointer !important; -webkit-app-region: no-drag !important;
    padding: 4px 7px !important; border-radius: 5px !important;
    font: 12px system-ui, sans-serif !important; color: inherit !important; }
  #${TOOLBAR_ID} button:hover { background: #ffffff33 !important; }
  #${TOOLBAR_ID} .rq-opacity-control {
    display: flex !important; align-items: center !important; gap: 4px !important;
    -webkit-app-region: no-drag !important;
  }
  #${TOOLBAR_ID} .rq-opacity-slider {
    width: 90px !important; height: 16px !important; margin: 0 !important;
    cursor: pointer !important; accent-color: currentColor !important;
    -webkit-app-region: no-drag !important;
  }
  #${TOOLBAR_ID} .rq-opacity-value {
    width: 34px !important; text-align: right !important; font: 11px system-ui, sans-serif !important;
  }
  .rq-resize-handle { position: fixed !important; z-index: 2147483647 !important; -webkit-app-region: no-drag !important; }
  .rq-resize-n, .rq-resize-s { left: 7px !important; right: 7px !important; height: 7px !important; cursor: ns-resize !important; }
  .rq-resize-e, .rq-resize-w { top: 7px !important; bottom: 7px !important; width: 7px !important; cursor: ew-resize !important; }
  .rq-resize-n { top: 0 !important; } .rq-resize-s { bottom: 0 !important; }
  .rq-resize-e { right: 0 !important; } .rq-resize-w { left: 0 !important; }
  .rq-resize-ne, .rq-resize-nw, .rq-resize-se, .rq-resize-sw { width: 10px !important; height: 10px !important; }
  .rq-resize-ne { top: 0 !important; right: 0 !important; cursor: nesw-resize !important; }
  .rq-resize-nw { top: 0 !important; left: 0 !important; cursor: nwse-resize !important; }
  .rq-resize-se { bottom: 0 !important; right: 0 !important; cursor: nwse-resize !important; }
  .rq-resize-sw { bottom: 0 !important; left: 0 !important; cursor: nesw-resize !important; }
  #${TOOLBAR_ID} .rq-title { pointer-events: none !important; margin-right: auto !important; white-space: nowrap !important; }
  html[data-rq-mode="quiet"], body[data-rq-mode="quiet"] {
    background: transparent !important; background-color: transparent !important;
    background-image: none !important;
  }
  body[data-rq-mode="quiet"] *:not(#rq-toolbar):not(#rq-toolbar *) {
    background-color: transparent !important; background-image: none !important;
    box-shadow: none !important; color: var(--rq-color) !important;
  }
  body[data-rq-mode="quiet"] #${TOOLBAR_ID} {
    top: 0 !important; left: 0 !important; right: auto !important;
    width: 100% !important; height: 24px !important; padding: 0 6px !important;
    background: transparent !important; color: var(--rq-color) !important;
    opacity: .12 !important; transition: opacity .15s ease !important;
  }
  body[data-rq-mode="quiet"] #${TOOLBAR_ID}:hover,
  body[data-rq-mode="quiet"] #${TOOLBAR_ID}:focus-within {
    opacity: 1 !important; background: #edf0f2ed !important; color: #26323d !important;
  }
  body[data-rq-mode="quiet"] #${TOOLBAR_ID} .rq-title { font-size: 0 !important; }
  body[data-rq-mode="quiet"] #${TOOLBAR_ID} .rq-title::after { content: "⋮⋮ 拖动"; font-size: 11px !important; }
  body[data-rq-mode="quiet"] #${TOOLBAR_ID} button { padding: 2px 5px !important; }
  body[data-rq-mode="quiet"] :is(html, body, #app, .app, .app_content, .reader,
    .readerContent, .readerChapter, .readerChapterContent, .readerChapterContent_container,
    .readerTopBar, .readerContent .app_content) {
    background: transparent !important; background-color: transparent !important;
    background-image: none !important; box-shadow: none !important;
  }
  body[data-rq-mode="quiet"] :is(.readerTopBar, .readerControls, .readerCatalog,
    .readerFooter, .readerBottomBar, .readerHeader, .readerBookInfo,
    .readerSideBar, .readerRightBar, .readerSettingPanel, .readerProgress) {
    visibility: hidden !important; pointer-events: none !important;
  }
  body[data-rq-mode="quiet"] .readerToolbar {
    visibility: visible !important; pointer-events: auto !important;
    background: #26323ded !important; color: #fff !important;
  }
  body[data-rq-mode="quiet"] :is(.readerChapterContent, .readerChapterContent *) {
    color: var(--rq-color) !important;
    opacity: 1 !important; text-shadow: none !important;
  }
  body[data-rq-mode="quiet"] .readerChapterContent { opacity: var(--rq-opacity) !important; }
  body[data-rq-mode="quiet"] .readerChapterContent img { opacity: .6 !important; }
  body[data-rq-mode="quiet"] :is(.readerChapterContent, .readerChapterContent *):not(#${TOOLBAR_ID}) {
    background-color: transparent !important; background-image: none !important;
  }
  body[data-rq-mode="quiet"] #${TOOLBAR_ID} * { background-color: transparent !important; }
`;

function button(label, title, action, value) {
  const element = document.createElement('button');
  element.type = 'button'; element.textContent = label; element.title = title;
  element.addEventListener('click', (event) => {
    event.preventDefault(); event.stopPropagation();
    if (action === 'font') {
      current.settings.fontSize = Math.max(11, Math.min(32, current.settings.fontSize + Number(value)));
      document.body.style.setProperty('--rq-font-size', `${current.settings.fontSize}px`);
      applyReaderFontSize();
    }
    command(action, value);
  });
  return element;
}

function opacityControl() {
  const wrapper = document.createElement('label');
  wrapper.className = 'rq-opacity-control';
  wrapper.title = '拖动调节文字透明度';
  const slider = document.createElement('input');
  slider.className = 'rq-opacity-slider';
  slider.type = 'range'; slider.min = '0.2'; slider.max = '1'; slider.step = '0.01';
  slider.value = String(current.settings.textOpacity);
  const value = document.createElement('span');
  value.className = 'rq-opacity-value';
  value.textContent = `${Math.round(current.settings.textOpacity * 100)}%`;
  slider.addEventListener('input', (event) => {
    event.stopPropagation();
    const opacity = Number(slider.value);
    value.textContent = `${Math.round(opacity * 100)}%`;
    document.body.style.setProperty('--rq-opacity', String(opacity));
    command('opacity-set', opacity);
  });
  slider.addEventListener('click', (event) => event.stopPropagation());
  wrapper.append(slider, value);
  return wrapper;
}

function applyReaderFontSize() {
  if (!trusted() || !document.body) return;
  const size = `${current.settings.fontSize}px`;
  const applyToRoot = (root) => {
    for (const element of root.querySelectorAll('*')) {
      if (!element.closest?.(`#${TOOLBAR_ID}`) && !element.classList?.contains('rq-resize-handle') &&
          !['SCRIPT', 'STYLE', 'LINK', 'META'].includes(element.tagName)) {
        element.style.setProperty('font-size', size, 'important');
      }
      if (element.shadowRoot) applyToRoot(element.shadowRoot);
      if (element.tagName === 'IFRAME') {
        try { if (element.contentDocument) applyToRoot(element.contentDocument); } catch { /* cross-origin frame */ }
      }
    }
  };
  applyToRoot(document);
}

function underlinedTextTarget(event) {
  for (const target of event.composedPath()) {
    if (!(target instanceof Element) || target.closest?.(`#${TOOLBAR_ID}`)) continue;
    const className = typeof target.className === 'string' ? target.className : '';
    const decoration = getComputedStyle(target).textDecorationLine;
    if (target.tagName === 'MARK' || decoration.includes('underline') ||
        /(?:underline|highlight|mark)/i.test(className)) return target;
  }
  return null;
}

function visibleOverlayElements() {
  const result = new Set();
  for (const element of document.body.querySelectorAll('*')) {
    if (element.closest(`#${TOOLBAR_ID}`) || element.classList.contains('rq-resize-handle')) continue;
    const style = getComputedStyle(element);
    const rect = element.getBoundingClientRect();
    const overlayClass = /(?:dialog|popup|popover|modal|review|bookmark|note|mask)/i.test(
      typeof element.className === 'string' ? element.className : '');
    if (rect.width >= 120 && rect.height >= 45 && style.display !== 'none' && style.visibility !== 'hidden' &&
        (style.position === 'fixed' || element.getAttribute('role') === 'dialog' || overlayClass)) result.add(element);
  }
  return result;
}

const suppressedOverlays = new Set();

document.addEventListener('click', (event) => {
  if (!trusted() || !onReaderPage() || event.target.closest?.(`#${TOOLBAR_ID}`)) return;
  const markedTarget = underlinedTextTarget(event);
  if (!markedTarget) return;
  const fallbackText = (markedTarget?.innerText || markedTarget?.textContent || '').trim();
  const computed = getComputedStyle(markedTarget);
  const typography = { fontFamily: computed.fontFamily, fontWeight: computed.fontWeight, fontStyle: computed.fontStyle };
  const existing = new Map([...visibleOverlayElements(), ...suppressedOverlays]
    .map((element) => [element, (element.innerText || element.textContent || '').trim()]));
  let captured = false;
  const capture = () => {
    if (captured) return;
    const candidates = [...visibleOverlayElements(), ...suppressedOverlays];
    const added = [...new Set(candidates)].filter((element) => {
      const text = (element.innerText || element.textContent || '').trim();
      return text && (!existing.has(element) || existing.get(element) !== text);
    });
    const withText = added.map((element) => ({ element, text: (element.innerText || element.textContent || '').trim() }))
      .filter((item) => item.text.length > 0).sort((a, b) => b.text.length - a.text.length);
    if (!withText.length) return;
    captured = true;
    const text = withText[0].text;
    for (const item of added) {
      item.style.setProperty('display', 'none', 'important');
      suppressedOverlays.add(item);
    }
    ipcRenderer.send('reader:annotation', { text, key: fallbackText || text, typography });
  };
  setTimeout(capture, 30); setTimeout(capture, 120); setTimeout(capture, 350);
  setTimeout(() => {
    if (!captured && fallbackText) {
      ipcRenderer.send('reader:annotation', { text: fallbackText, key: fallbackText, typography });
    }
  }, 500);
}, true);

function ensureResizeHandles() {
  for (const direction of ['n', 'e', 's', 'w', 'ne', 'nw', 'se', 'sw']) {
    if (document.querySelector(`.rq-resize-${direction}`)) continue;
    const handle = document.createElement('div');
    handle.className = `rq-resize-handle rq-resize-${direction}`;
    handle.addEventListener('pointerdown', async (event) => {
      if (event.button !== 0) return;
      event.preventDefault(); event.stopPropagation();
      const bounds = await command('get-bounds');
      if (!bounds) return;
      const startX = event.screenX; const startY = event.screenY;
      handle.setPointerCapture(event.pointerId);
      const move = (moveEvent) => command('resize', {
        direction, bounds, dx: moveEvent.screenX - startX, dy: moveEvent.screenY - startY
      });
      const stop = () => {
        handle.removeEventListener('pointermove', move);
        handle.removeEventListener('pointerup', stop);
        handle.removeEventListener('pointercancel', stop);
      };
      handle.addEventListener('pointermove', move);
      handle.addEventListener('pointerup', stop);
      handle.addEventListener('pointercancel', stop);
    });
    document.body.append(handle);
  }
}

function ensureUI() {
  if (!trusted() || !document.body) return;
  if (!document.getElementById(STYLE_ID)) {
    const style = document.createElement('style'); style.id = STYLE_ID; style.textContent = css;
    (document.head || document.documentElement).appendChild(style);
  }
  if (!document.getElementById(TOOLBAR_ID)) {
    const bar = document.createElement('div'); bar.id = TOOLBAR_ID;
    const title = document.createElement('span'); title.className = 'rq-title'; title.textContent = 'Read Quietly · 微信读书';
    bar.append(title,
      button('⌂', '微信读书首页', 'home'),
      button('←', '返回上一页', 'back'),
      button('A−', '缩小文字', 'font', -1),
      button('A+', '放大文字', 'font', 1),
      button('◐−', '降低文字透明度', 'opacity', -0.1),
      button('◐+', '提高文字透明度', 'opacity', 0.1),
      opacityControl(),
      button('▣', '切换正常 / 透明模式', 'toggle-mode'),
      button('×', '隐藏到托盘', 'hide'));
    document.body.append(bar);
  }
  ensureResizeHandles();
  const root = document.body;
  root.style.setProperty('--rq-color', current.settings.textColor);
  root.style.setProperty('--rq-opacity', String(current.settings.textOpacity));
  root.style.setProperty('--rq-font-size', `${current.settings.fontSize}px`);
  const opacitySlider = document.querySelector(`#${TOOLBAR_ID} .rq-opacity-slider`);
  const opacityValue = document.querySelector(`#${TOOLBAR_ID} .rq-opacity-value`);
  if (opacitySlider) opacitySlider.value = String(current.settings.textOpacity);
  if (opacityValue) opacityValue.textContent = `${Math.round(current.settings.textOpacity * 100)}%`;
  applyReaderFontSize();
  const readerPage = onReaderPage();
  root.dataset.rqReader = String(readerPage);
  root.dataset.rqMode = current.mode === 'quiet' ? 'quiet' : 'normal';
  document.documentElement.dataset.rqMode = root.dataset.rqMode;
}

function page(direction) {
  if (!trusted() || !onReaderPage()) return;
  const selectors = direction === 'next'
    ? ['.readerFooter_button_right', '.readerControls_next', '.readerPageButton_next', '[aria-label="下一页"]']
    : ['.readerFooter_button_left', '.readerControls_prev', '.readerPageButton_prev', '[aria-label="上一页"]'];
  for (const selector of selectors) {
    const target = document.querySelector(selector);
    if (target && target.getClientRects().length) { target.click(); return; }
  }
  // WeRead's own keyboard handler remains responsible for pagination and progress.
  const code = direction === 'next' ? 'ArrowRight' : 'ArrowLeft';
  document.dispatchEvent(new KeyboardEvent('keydown', { key: code, code, bubbles: true }));
}

ipcRenderer.on('reader:state', (_event, state) => { current = state; ensureUI(); });
ipcRenderer.on('reader:page', (_event, direction) => page(direction));

window.addEventListener('DOMContentLoaded', () => {
  ensureUI();
  let previousUrl = location.href;
  let fontRefresh;
  const observer = new MutationObserver(() => {
    clearTimeout(fontRefresh);
    fontRefresh = setTimeout(applyReaderFontSize, 80);
  });
  observer.observe(document.body, { childList: true, subtree: true });
  // WeRead is a SPA: observe route changes without touching account data or its network requests.
  setInterval(() => {
    if (location.href !== previousUrl) { previousUrl = location.href; ensureUI(); }
    if (!document.getElementById(TOOLBAR_ID)) ensureUI();
  }, 700);
});
