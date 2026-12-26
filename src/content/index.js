import { readTokenPage, pageKey } from './token-page.js';
import { LorePanel } from './panel.js';

const CHECK_INTERVAL_MS = 1000;
// Short wait so page links can render; token data itself comes from DexScreener, not the DOM.
const RENDER_DELAY_MS = 400;

let currentKey = null;
let currentPage = null;
let pendingTimer = null;
let port = null;
// Token whose research was started on this page (idle panel or setup screen don't count).
let analyzedKey = null;

function extensionAlive() {
  return Boolean(chrome.runtime?.id);
}

function closePort() {
  if (!port) return;
  try {
    port.disconnect();
  } catch {
    // Already closed.
  }
  port = null;
}

function analyze({ force = false, mode } = {}) {
  if (!currentPage || !extensionAlive()) return;
  closePort();
  analyzedKey = currentKey;
  // Re-read the page so links that rendered late are included.
  const page = readTokenPage() || currentPage;
  panel.showLoading(page);

  const activePort = chrome.runtime.connect({ name: 'lore' });
  port = activePort;
  activePort.onMessage.addListener((message) => {
    if (port !== activePort) return;
    if (message.type === 'step') panel.addStep(message.text);
    if (message.type === 'preview') panel.showPreview(message.tldr);
    if (message.type === 'result') panel.showResult(message.result, message.fromCache);
    if (message.type === 'error' || message.type === 'needs-setup') analyzedKey = null;
    if (message.type === 'error') panel.showError(message.message);
    if (message.type === 'needs-setup') panel.showSetup();
  });
  activePort.onDisconnect.addListener(() => {
    if (port === activePort && panel.busy) panel.showError('A conexão com a extensão caiu. Tente de novo.');
  });
  activePort.postMessage({ type: 'analyze', page, force, mode });
}

const panel = new LorePanel({
  onRefresh: () => analyze({ force: true }),
  onRun: () => analyze(),
  onDeep: () => analyze({ force: true, mode: 'deep' }),
  onOpenOptions: () => extensionAlive() && chrome.runtime.sendMessage({ type: 'open-options' }),
});

async function onTokenPage(page) {
  const { autoRun } = await chrome.runtime.sendMessage({ type: 'get-ui-settings' });
  if (pageKey(page) !== currentKey) return;
  if (autoRun) analyze();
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
function showFromIcon() {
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
