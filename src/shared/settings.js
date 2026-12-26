export const MODEL_OPTIONS = [
  { id: 'claude-opus-5-5', label: 'Claude Opus 5.5 (melhor análise)' },
  { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5 (equilíbrio custo/qualidade)' },
  { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5 (mais barato e rápido)' },
];

export const EFFORT_OPTIONS = [
  { id: 'low', label: 'Baixo (mais rápido)' },
  { id: 'medium', label: 'Médio' },
  { id: 'high', label: 'Alto (mais completo)' },
];

export const OPEN_MODE_OPTIONS = [
  { id: 'auto', label: 'Resumo rápido e depois a pesquisa completa (recomendado)' },
  { id: 'fast', label: 'Só o resumo rápido (pesquisa completa no botão)' },
  { id: 'deep', label: 'Só a pesquisa completa (1 a 2 minutos)' },
];

export const DEFAULT_SETTINGS = {
  apiKey: '',
  // Replaces the old "mode" setting, so earlier saved choices don't turn the automatic research off.
  openMode: 'auto',
  model: 'claude-opus-5-5',
  effort: 'medium',
  autoRun: true,
  cacheHours: 12,
  maxWebSearches: 5,
};

const SETTINGS_KEY = 'settings';

// chrome.storage.local (not sync) so the API key never leaves this browser profile.
export async function getSettings() {
  const stored = await chrome.storage.local.get(SETTINGS_KEY);
  return { ...DEFAULT_SETTINGS, ...(stored[SETTINGS_KEY] || {}) };
}

export async function saveSettings(partial) {
  const current = await getSettings();
  const next = { ...current, ...partial };
  await chrome.storage.local.set({ [SETTINGS_KEY]: next });
  return next;
}
