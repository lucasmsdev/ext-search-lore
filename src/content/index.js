import { readTokenPage, pageKey } from './token-page.js';
import { LorePanel } from './panel.js';

const CHECK_INTERVAL_MS = 1000;
// Short wait so page links can render; token data itself comes from DexScreener, not the DOM.
const RENDER_DELAY_MS = 400;

let currentKey = null;
let currentPage = null;
let pendingTimer = null;
let port = null;
let deepPort = null;
let uiSettings = { autoRun: true, openMode: 'auto' };
// Token whose research was started on this page (idle panel or setup screen don't count).
let analyzedKey = null;

function extensionAlive() {
  return Boolean(chrome.runtime?.id);
}

function disconnect(activePort) {
  try {
    activePort?.disconnect();
  } catch {
    // Already closed.
  }
}

function closePort() {
  disconnect(port);
  disconnect(deepPort);
  port = null;
  deepPort = null;
}

async function loadUiSettings() {
  uiSettings = await chrome.runtime.sendMessage({ type: 'get-ui-settings' });
}

// Opens a research job in the service worker; isCurrent() turns stale ports into no-ops.
function startJob({ page, force, mode, onMessage, onDrop }) {
  const activePort = chrome.runtime.connect({ name: 'lore' });
  activePort.onMessage.addListener((message) => onMessage(message, activePort));
  activePort.onDisconnect.addListener(() => onDrop(activePort));
  activePort.postMessage({ type: 'analyze', page, force, mode });
  return activePort;
}

// The full research runs under the quick summary already on screen, without clearing it.
function deepen({ force = false } = {}) {
  if (!currentPage || !extensionAlive()) return;
  disconnect(deepPort);
  const page = readTokenPage() || currentPage;
  panel.startDeep();
  deepPort = startJob({
    page,
    force,
    mode: 'deep',
    onMessage: (message, activePort) => {
      if (deepPort !== activePort) return;
      if (message.type === 'step') panel.addDeepStep(message.text);
      if (message.type === 'holders') panel.setHolders(message.holders);
      if (message.type === 'result') panel.showResult(message.result, message.fromCache);
      if (message.type === 'error') panel.deepFailed(message.message);
    },
    onDrop: (activePort) => {
      if (deepPort === activePort && panel.deepRunning()) panel.deepFailed('A conexão com a extensão caiu. Tente de novo.');
    },
  });
}

function analyze({ force = false } = {}) {
  if (!currentPage || !extensionAlive()) return;
  closePort();
  analyzedKey = currentKey;
  const page = readTokenPage() || currentPage;
  panel.showLoading(page);
  const mode = uiSettings.openMode === 'deep' ? 'deep' : 'fast';

  port = startJob({
    page,
    force,
    mode,
    onMessage: (message, activePort) => {
      if (port !== activePort) return;
      if (message.type === 'step') panel.addStep(message.text);
      if (message.type === 'preview') panel.showPreview(message.tldr);
      if (message.type === 'holders') panel.setHolders(message.holders);
      if (message.type === 'result') {
        panel.showResult(message.result, message.fromCache);
        if (message.result.mode === 'fast' && uiSettings.openMode === 'auto') deepen({ force });
      }
      if (message.type === 'error' || message.type === 'needs-setup') analyzedKey = null;
      if (message.type === 'error') panel.showError(message.message);
      if (message.type === 'needs-setup') panel.showSetup();
    },
    onDrop: (activePort) => {
      if (port === activePort && panel.busy) panel.showError('A conexão com a extensão caiu. Tente de novo.');
    },
  });
}

const panel = new LorePanel({
  onRefresh: () => analyze({ force: true }),
  onRun: () => analyze(),
  onDeep: () => deepen({ force: true }),
  onOpenOptions: () => extensionAlive() && chrome.runtime.sendMessage({ type: 'open-options' }),
});

async function onTokenPage(page) {
  await loadUiSettings();
  if (pageKey(page) !== currentKey) return;
  if (uiSettings.autoRun) analyze();
  else panel.showIdle(page);
}

function checkLocation() {
  if (!extensionAlive()) return;
  // Single-page apps sometimes re-render the whole document and drop our panel: put it back.
  if (currentPage && panel.wantsVisible && !panel.isVisible()) panel.render();
  const page = readTokenPage();
  const key = page ? pageKey(page) : null;
  if (key === currentKey) return;

  currentKey = key;
  currentPage = page;
  clearTimeout(pendingTimer);
  closePort();

  if (!page) {
    panel.hide();
    return;
  }
  pendingTimer = setTimeout(() => {
    pendingTimer = null;
    onTokenPage(page);
  }, RENDER_DELAY_MS);
}

// Clicking the extension icon on Axiom opens the panel and researches right away, even with auto-run off.
async function showFromIcon() {
  await loadUiSettings();
  checkLocation();
  if (!currentPage) {
    panel.showNoToken(location.href);
    return;
  }
  if (analyzedKey !== currentKey || !panel.isVisible()) {
    clearTimeout(pendingTimer);
    pendingTimer = null;
    analyze();
  }
  panel.setMinimized(false);
}

// The icon may inject this script into a tab that already has it: run only once per page.
if (!window.__loreFinderLoaded) {
  window.__loreFinderLoaded = true;
  console.info(`[Lore Finder] v${chrome.runtime.getManifest().version} ativo em ${location.hostname}`);

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type !== 'show-panel') return false;
    panel.ready.then(showFromIcon);
    sendResponse({ ok: true });
    return false;
  });

  panel.ready.then(() => {
    checkLocation();
    setInterval(checkLocation, CHECK_INTERVAL_MS);
    window.addEventListener('popstate', checkLocation);
  });
}
