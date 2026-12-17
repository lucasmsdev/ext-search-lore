const DEFAULT_TIMEOUT_MS = 8000;

// Returns parsed JSON, or null on any network/HTTP/parse failure. Sources are best-effort.
export async function fetchJson(url, { timeoutMs = DEFAULT_TIMEOUT_MS, headers = {} } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      headers: { accept: 'application/json', ...headers },
      signal: controller.signal,
      credentials: 'omit',
    });
    if (!response.ok) return null;
    return await response.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export function truncate(text, max = 1200) {
  if (typeof text !== 'string') return '';
  const clean = text.trim();
  return clean.length > max ? `${clean.slice(0, max)}…` : clean;
}
