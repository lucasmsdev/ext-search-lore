import { DEFAULT_SETTINGS, EFFORT_OPTIONS, MODEL_OPTIONS, OPEN_MODE_OPTIONS, getSettings, saveSettings } from '../shared/settings.js';

const form = document.getElementById('settings-form');
const statusEl = document.getElementById('status');
const apiKeyInput = document.getElementById('api-key');

function setStatus(text, kind = '') {
  statusEl.textContent = text;
  statusEl.className = `status ${kind}`;
}

function fillSelect(select, options) {
  select.replaceChildren(...options.map(({ id, label }) => new Option(label, id)));
}

function clampInt(value, min, max, fallback) {
  const number = Number.parseInt(value, 10);
  return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
}

function readForm() {
  const data = new FormData(form);
  return {
    apiKey: String(data.get('apiKey') || '').trim(),
    openMode: OPEN_MODE_OPTIONS.some((m) => m.id === data.get('openMode')) ? data.get('openMode') : DEFAULT_SETTINGS.openMode,
    model: MODEL_OPTIONS.some((m) => m.id === data.get('model')) ? data.get('model') : DEFAULT_SETTINGS.model,
    effort: EFFORT_OPTIONS.some((e) => e.id === data.get('effort')) ? data.get('effort') : DEFAULT_SETTINGS.effort,
    maxWebSearches: clampInt(data.get('maxWebSearches'), 1, 10, DEFAULT_SETTINGS.maxWebSearches),
    cacheHours: clampInt(data.get('cacheHours'), 0, 168, DEFAULT_SETTINGS.cacheHours),
    autoRun: data.get('autoRun') === 'on',
  };
}

function validate(settings) {
  if (!settings.apiKey) return 'Cole sua chave da API para continuar.';
  if (!settings.apiKey.startsWith('sk-ant-')) return 'Essa chave não parece da Anthropic (começa com sk-ant-).';
  return null;
}

async function init() {
  document.getElementById('version').textContent = `v${chrome.runtime.getManifest().version}`;
  fillSelect(form.openMode, OPEN_MODE_OPTIONS);
  fillSelect(form.model, MODEL_OPTIONS);
  fillSelect(form.effort, EFFORT_OPTIONS);
  const settings = await getSettings();
  form.apiKey.value = settings.apiKey;
  form.openMode.value = settings.openMode;
  form.model.value = settings.model;
  form.effort.value = settings.effort;
  form.maxWebSearches.value = settings.maxWebSearches;
  form.cacheHours.value = settings.cacheHours;
  form.autoRun.checked = settings.autoRun;
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const settings = readForm();
  const problem = validate(settings);
  if (problem) {
    setStatus(problem, 'error');
    apiKeyInput.focus();
    return;
  }
  await saveSettings(settings);
  form.maxWebSearches.value = settings.maxWebSearches;
  form.cacheHours.value = settings.cacheHours;
  setStatus('Salvo! Abra uma moeda na Axiom para ver a lore.', 'ok');
});

document.getElementById('toggle-key').addEventListener('click', (event) => {
  const showing = apiKeyInput.type === 'text';
  apiKeyInput.type = showing ? 'password' : 'text';
  event.currentTarget.textContent = showing ? 'Mostrar' : 'Ocultar';
});

document.getElementById('test-key').addEventListener('click', async () => {
  const settings = readForm();
  const problem = validate(settings);
  if (problem) return setStatus(problem, 'error');
  setStatus('Testando…');
  const response = await chrome.runtime.sendMessage({ type: 'test-key', settings });
  setStatus(response.ok ? `Chave funcionando com ${response.name}.` : response.message, response.ok ? 'ok' : 'error');
});

document.getElementById('remove-key').addEventListener('click', async () => {
  await saveSettings({ apiKey: '' });
  form.apiKey.value = '';
  setStatus('Chave removida deste navegador. A extensão para de pesquisar até você colar uma nova.', 'ok');
});

document.getElementById('clear-cache').addEventListener('click', async () => {
  const response = await chrome.runtime.sendMessage({ type: 'clear-cache' });
  setStatus(`Cache limpo (${response.count} moedas).`, 'ok');
});

init();
