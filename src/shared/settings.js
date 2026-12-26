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

export const MODE_OPTIONS = [
  { id: 'fast', label: 'Resumo rápido (cerca de 5 segundos)' },
  { id: 'deep', label: 'Pesquisa completa (30 a 90 segundos)' },
];

export const DEFAULT_SETTINGS = {
  apiKey: '',
  mode: 'fast',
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
