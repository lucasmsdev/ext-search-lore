import Anthropic from '@anthropic-ai/sdk';
import { getSettings } from '../shared/settings.js';
import { cacheKey, readCache, writeCache, clearCache, clearOldCache } from './cache.js';
import { collectContext } from './collect-context.js';
import { researchLore, testApiKey, LoreError } from './lore-agent.js';

const PORT_NAME = 'lore';
const KEEPALIVE_MS = 20_000;

// Same token opened in two tabs shares one research job (and one bill).
const runningJobs = new Map();

// The full research usually starts right after the quick summary: reuse the data collected for it.
const CONTEXT_TTL_MS = 5 * 60 * 1000;
const HOLDERS_WAIT_MS = 1500;
const DEEP_HOLDERS_WAIT_MS = 4000;
const contexts = new Map();

function getContext(page, onStep, fresh) {
  const key = cacheKey(page);
  const cached = contexts.get(key);
  if (!fresh && cached && Date.now() - cached.at < CONTEXT_TTL_MS) return cached.promise;
  const promise = collectContext(page, onStep);
  contexts.set(key, { at: Date.now(), promise });
  promise.catch(() => contexts.get(key)?.promise === promise && contexts.delete(key));
  return promise;
}

function settleWithin(promise, ms) {
  return Promise.race([promise, new Promise((resolve) => setTimeout(() => resolve(null), ms))]);
}

function friendlyError(error) {
  if (error instanceof LoreError) return error.message;
  if (error instanceof Anthropic.AuthenticationError) return 'Chave da API inválida. Confira nas configurações.';
  if (error instanceof Anthropic.PaymentRequiredError) return 'Sem créditos na conta da API da Anthropic.';
  if (error instanceof Anthropic.PermissionDeniedError) return 'Sua chave não tem acesso a esse modelo ou ferramenta.';
  if (error instanceof Anthropic.NotFoundError) return 'Modelo não encontrado. Escolha outro nas configurações.';
  if (error instanceof Anthropic.RateLimitError) return 'Limite de uso da API atingido. Tente de novo em alguns segundos.';
  if (error instanceof Anthropic.BadRequestError) return `A API recusou o pedido: ${error.message}`;
  if (error instanceof Anthropic.APIConnectionTimeoutError) return 'A pesquisa demorou demais. Tente atualizar.';
  if (error instanceof Anthropic.APIConnectionError) return 'Sem conexão com a API da Anthropic.';
  if (error instanceof Anthropic.APIError) return `Erro da API (${error.status ?? '?'}): ${error.message}`;
  console.error('[lore] unexpected error', error);
  return 'Algo deu errado ao pesquisar a lore.';
}

// MV3 service workers sleep after ~30s idle; an extension API call resets that timer.
function keepAlive() {
  const timer = setInterval(() => chrome.runtime.getPlatformInfo(), KEEPALIVE_MS);
  return () => clearInterval(timer);
}

// Adds the attached X profile to the people list, with followers and account age, so fresh accounts stand out.
function withXProfiles(keyFigures, twitter) {
  const profiles = twitter.filter((t) => t.kind === 'profile' && t.handle);
  const figures = keyFigures.map((figure) => {
    const profile = profiles.find((p) => p.handle.toLowerCase() === figure.xHandle.toLowerCase())?.profile;
    return profile ? { ...figure, followers: profile.followers ?? null, joined: profile.joined || null } : figure;
  });
  for (const { handle, profile } of profiles) {
    if (figures.some((f) => f.xHandle.toLowerCase() === handle.toLowerCase())) continue;
    figures.unshift({
      name: profile?.name || `@${handle}`,
      role: 'Perfil do X anexado à moeda',
      xHandle: handle,
      followers: profile?.followers ?? null,
      joined: profile?.joined || null,
    });
  }
  return figures.slice(0, 6);
}

async function runJob(page, settings, mode, force, notify) {
  const stopKeepAlive = keepAlive();
  const onStep = (text) => notify({ type: 'step', text });
  const onPreview = (tldr) => notify({ type: 'preview', tldr });
  try {
    const { context, holders } = await getContext(page, onStep, force && mode === 'fast');
    holders.then((summary) => summary && notify({ type: 'holders', holders: summary }));
    // The full research reads holder concentration too; the quick summary skips it to stay fast.
    const aiContext = mode === 'deep' ? { ...context, holders: await settleWithin(holders, DEEP_HOLDERS_WAIT_MS) } : context;
    const { report, usage, model } = await researchLore({ context: aiContext, settings, mode, onStep, onPreview });
    report.keyFigures = withXProfiles(report.keyFigures, context.twitter);
    const holderSummary = await settleWithin(holders, HOLDERS_WAIT_MS);
    const result = {
      mode,
      report,
      holders: holderSummary,
      usage,
      model,
      token: {
        name: context.name,
        symbol: context.symbol,
        chain: context.chain,
        imageUrl: context.token?.imageUrl || null,
        marketCap: context.token?.marketCap ?? null,
        pairCreatedAt: context.token?.pairCreatedAt || context.pumpFun?.createdAt || null,
      },
      // Profiles are shown with the people involved; tweets and communities keep their own section.
      twitter: context.twitter.filter((t) => t.kind !== 'profile').map(({ kind, url }) => ({ kind, url })),
      relatedTokens: context.relatedTokens.map((t) => ({
        name: t.name,
        symbol: t.symbol,
        chain: t.chain,
        marketCap: t.marketCap,
        pairCreatedAt: t.pairCreatedAt,
        url: t.dexscreenerUrl,
      })),
    };
    await writeCache(cacheKey(page), result);
    // Rugcheck can answer after a quick summary is done: add it to the cached result when it arrives.
    if (!holderSummary) {
      holders.then(async (summary) => {
        const cached = summary && (await readCache(cacheKey(page), Infinity));
        if (cached?.mode === result.mode && !cached.holders) await writeCache(cacheKey(page), { ...cached, holders: summary });
      });
    }
    return result;
  } finally {
    stopKeepAlive();
  }
}

async function handleAnalyze(port, { page, force, mode: requestedMode }) {
  const send = (message) => {
    try {
      port.postMessage(message);
    } catch {
      // Tab closed or navigated away: nothing left to update.
    }
  };

  const settings = await getSettings();
  if (!settings.apiKey) {
    send({ type: 'needs-setup' });
    return;
  }

  const mode = requestedMode === 'deep' ? 'deep' : 'fast';
  const key = cacheKey(page);
  if (!force) {
    const cached = await readCache(key, settings.cacheHours);
    // A full research also answers a quick-summary request; a quick summary doesn't answer a full one.
    if (cached && (mode === 'fast' || cached.mode !== 'fast')) {
      send({ type: 'result', result: cached, fromCache: true });
      return;
    }
  }

  const jobKey = `${key}:${mode}`;
  let job = runningJobs.get(jobKey);
  if (!job || force) {
    const listeners = new Set();
    const notify = (event) => listeners.forEach((listener) => listener(event));
    job = { listeners, promise: runJob(page, settings, mode, force, notify) };
    runningJobs.set(jobKey, job);
    job.promise.finally(() => runningJobs.get(jobKey) === job && runningJobs.delete(jobKey)).catch(() => {});
  }

  const onEvent = (event) => send(event);
  job.listeners.add(onEvent);
  port.onDisconnect.addListener(() => job.listeners.delete(onEvent));

  try {
    send({ type: 'result', result: await job.promise, fromCache: false });
  } catch (error) {
    send({ type: 'error', message: friendlyError(error) });
  } finally {
    job.listeners.delete(onEvent);
  }
}

chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== PORT_NAME) return;
  port.onMessage.addListener((message) => {
    if (message?.type === 'analyze') handleAnalyze(port, message);
  });
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === 'open-options') {
    chrome.runtime.openOptionsPage();
    return false;
  }
  if (message?.type === 'get-ui-settings') {
    // Content scripts only get what the page UI needs, never the API key.
    getSettings().then(({ autoRun, openMode }) => sendResponse({ autoRun, openMode }));
    return true;
  }
  if (message?.type === 'test-key') {
    getSettings()
      .then((settings) => testApiKey({ ...settings, ...message.settings }))
      .then((name) => sendResponse({ ok: true, name }))
      .catch((error) => sendResponse({ ok: false, message: friendlyError(error) }));
    return true;
  }
  if (message?.type === 'clear-cache') {
    clearCache().then((count) => sendResponse({ ok: true, count }));
    return true;
  }
  return false;
});

const SUPPORTED_URL = /^https:\/\/(?:[a-z0-9-]+\.)?(?:axiom\.trade|dexscreener\.com)\//i;
const SUPPORTED_TAB_PATTERNS = ['https://axiom.trade/*', 'https://*.axiom.trade/*', 'https://dexscreener.com/*'];

// Tabs opened before install or update have no content script until reload: add it now.
async function injectContentScript(tabId) {
  await chrome.scripting.executeScript({ target: { tabId }, files: ['content.js'] });
}

// On Axiom or DexScreener the icon opens the research panel; anywhere else it opens the settings.
chrome.action.onClicked.addListener(async (tab) => {
  if (!tab?.id || !SUPPORTED_URL.test(tab.url || '')) {
    chrome.runtime.openOptionsPage();
    return;
  }
  try {
    await chrome.tabs.sendMessage(tab.id, { type: 'show-panel' });
  } catch {
    await injectContentScript(tab.id);
    await chrome.tabs.sendMessage(tab.id, { type: 'show-panel' });
  }
});

chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  await clearOldCache();
  // Every install starts without a key: send the person straight to paste their own.
  if (reason === chrome.runtime.OnInstalledReason.INSTALL) chrome.runtime.openOptionsPage();
  const tabs = await chrome.tabs.query({ url: SUPPORTED_TAB_PATTERNS });
  await Promise.allSettled(tabs.map((tab) => injectContentScript(tab.id)));
});
