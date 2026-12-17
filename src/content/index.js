import { readAxiomPage, pageKey } from './axiom-page.js';
import { LorePanel } from './panel.js';

const CHECK_INTERVAL_MS = 1000;
// Axiom renders the token header after navigation; wait so the social links are in the DOM.
const RENDER_DELAY_MS = 1500;

let currentKey = null;
let currentPage = null;
let pendingTimer = null;
let port = null;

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

function analyze({ force = false } = {}) {
  if (!currentPage || !extensionAlive()) return;
  closePort();
  // Re-read the page so links that rendered late are included.
  const page = readAxiomPage() || currentPage;
  panel.showLoading(page);

  const activePort = chrome.runtime.connect({ name: 'lore' });
  port = activePort;
  activePort.onMessage.addListener((message) => {
    if (port !== activePort) return;
    if (message.type === 'step') panel.addStep(message.text);
    if (message.type === 'result') panel.showResult(message.result, message.fromCache);
    if (message.type === 'error') panel.showError(message.message);
    if (message.type === 'needs-setup') panel.showSetup();
  });
  activePort.onDisconnect.addListener(() => {
    if (port === activePort && panel.busy) panel.showError('A conexão com a extensão caiu. Tente de novo.');
  });
  activePort.postMessage({ type: 'analyze', page, force });
}

const panel = new LorePanel({
  onRefresh: () => analyze({ force: true }),
  onRun: () => analyze(),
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
  const page = readAxiomPage();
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
  pendingTimer = setTimeout(() => onTokenPage(page), RENDER_DELAY_MS);
}

panel.ready.then(() => {
  checkLocation();
  setInterval(checkLocation, CHECK_INTERVAL_MS);
  window.addEventListener('popstate', checkLocation);
});
