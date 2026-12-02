'use strict';

const { ipcRenderer } = require('electron');

const STYLE_ID = 'rq-style';
const TOOLBAR_ID = 'rq-toolbar';
let current = { mode: 'normal', passthrough: false,
  settings: { fontSize: 17, textOpacity: 0.86, textColor: '#25313b' } };

function trusted() { return location.protocol === 'https:' && location.hostname === 'weread.qq.com'; }
function onReaderPage() { return location.pathname.startsWith('/web/reader/'); }
function command(action, value) { if (trusted()) ipcRenderer.invoke('reader:command', action, value); }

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
  #${TOOLBAR_ID} .rq-title { pointer-events: none !important; margin-right: auto !important; white-space: nowrap !important; }
  html[data-rq-mode="quiet"], body[data-rq-mode="quiet"] {
    background: transparent !important; background-color: transparent !important;
    background-image: none !important;
  }
  body[data-rq-mode="quiet"] *:not(#rq-toolbar):not(#rq-toolbar *) {
    background-color: transparent !important; background-image: none !important;
    box-shadow: none !important;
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
    .readerFooter, .readerBottomBar, .readerToolbar, .readerHeader, .readerBookInfo,
    .readerSideBar, .readerRightBar, .readerSettingPanel, .readerProgress) {
    visibility: hidden !important; pointer-events: none !important;
  }
  body[data-rq-mode="quiet"] :is(.readerChapterContent, .readerChapterContent *) {
    color: var(--rq-color) !important; font-size: var(--rq-font-size) !important;
    opacity: 1 !important; text-shadow: none !important;
  }
  body[data-rq-mode="quiet"] .readerChapterContent { opacity: var(--rq-opacity) !important; }
  body[data-rq-mode="quiet"] .readerChapterContent img { opacity: .6 !important; }
  body[data-rq-mode="quiet"] :is(.readerChapterContent, .readerContent .app_content) {
    max-width: none !important; width: auto !important;
  }
  body[data-rq-mode="quiet"] .readerContent { padding-top: 19px !important; }
  body[data-rq-mode="quiet"] :is(.readerChapterContent, .readerChapterContent *):not(#${TOOLBAR_ID}) {
    background-color: transparent !important; background-image: none !important;
  }
  body[data-rq-mode="quiet"] #${TOOLBAR_ID} * { background-color: transparent !important; }
`;

function button(label, title, action, value) {
  const element = document.createElement('button');
  element.type = 'button'; element.textContent = label; element.title = title;
  element.addEventListener('click', (event) => { event.preventDefault(); event.stopPropagation(); command(action, value); });
  return element;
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
      button('☼', '切换深浅文字', 'color'),
      button('▣', '切换正常 / 透明模式', 'toggle-mode'),
      button('×', '隐藏到托盘', 'hide'));
    document.body.append(bar);
  }
  const root = document.body;
  root.style.setProperty('--rq-color', current.settings.textColor);
  root.style.setProperty('--rq-opacity', String(current.settings.textOpacity));
  root.style.setProperty('--rq-font-size', `${current.settings.fontSize}px`);
  // Keep the book selection and QR login legible even when the reading window is transparent.
  root.dataset.rqMode = current.mode === 'quiet' && onReaderPage() ? 'quiet' : 'normal';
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
  // WeRead is a SPA: observe route changes without touching account data or its network requests.
  setInterval(() => {
    if (location.href !== previousUrl) { previousUrl = location.href; ensureUI(); }
    if (!document.getElementById(TOOLBAR_ID)) ensureUI();
  }, 700);
});
