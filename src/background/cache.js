const PREFIX = 'lore:';

export function cacheKey(page) {
  return `${PREFIX}${page.chain || 'any'}:${page.address}`;
}

export async function readCache(key, maxAgeHours) {
  const stored = (await chrome.storage.local.get(key))[key];
  if (!stored) return null;
  const ageMs = Date.now() - stored.savedAt;
  return ageMs < maxAgeHours * 3600 * 1000 ? stored : null;
}

export async function writeCache(key, value) {
  await chrome.storage.local.set({ [key]: { ...value, savedAt: Date.now() } });
}

export async function clearCache() {
  const all = await chrome.storage.local.get(null);
  const keys = Object.keys(all).filter((k) => k.startsWith(PREFIX));
  if (keys.length) await chrome.storage.local.remove(keys);
  return keys.length;
}
