import { fetchJson } from '../http.js';

const API = 'https://api.dexscreener.com';

function sameAddress(a, b) {
  if (!a || !b) return false;
  return a.startsWith('0x') ? a.toLowerCase() === b.toLowerCase() : a === b;
}

function byLiquidityDesc(a, b) {
  return (b.liquidity?.usd || 0) - (a.liquidity?.usd || 0);
}

export function normalizePair(pair) {
  if (!pair?.baseToken) return null;
  return {
    chain: pair.chainId,
    dexId: pair.dexId,
    pairAddress: pair.pairAddress,
    tokenAddress: pair.baseToken.address,
    name: pair.baseToken.name,
    symbol: pair.baseToken.symbol,
    imageUrl: pair.info?.imageUrl || null,
    priceUsd: pair.priceUsd ? Number(pair.priceUsd) : null,
    marketCap: pair.marketCap ?? pair.fdv ?? null,
    liquidityUsd: pair.liquidity?.usd ?? null,
    volume24h: pair.volume?.h24 ?? null,
    pairCreatedAt: pair.pairCreatedAt || null,
    dexscreenerUrl: pair.url || null,
    websites: (pair.info?.websites || []).map((w) => w.url).filter(Boolean),
    socials: (pair.info?.socials || [])
      .map((s) => ({ type: s.type, url: s.url }))
      .filter((s) => s.url),
  };
}

async function getPair(chain, pairAddress) {
  const data = await fetchJson(`${API}/latest/dex/pairs/${chain}/${pairAddress}`);
  return data?.pairs?.[0] || data?.pair || null;
}

async function getTokenPairs(chain, tokenAddress) {
  const data = await fetchJson(`${API}/tokens/v1/${chain}/${tokenAddress}`);
  return Array.isArray(data) ? data.sort(byLiquidityDesc) : [];
}

export async function searchPairs(query) {
  const data = await fetchJson(`${API}/latest/dex/search?q=${encodeURIComponent(query)}`);
  return Array.isArray(data?.pairs) ? data.pairs : [];
}

// Axiom URLs carry a pair address, but some pages carry the token mint; try both.
export async function resolveToken({ chain, address, mintHint }) {
  const candidates = [address, mintHint].filter(Boolean);

  for (const candidate of candidates) {
    if (chain) {
      const pair = (await getPair(chain, candidate)) || (await getTokenPairs(chain, candidate))[0];
      if (pair) return normalizePair(pair);
    }
    const found = (await searchPairs(candidate))
      .filter((p) => sameAddress(p.pairAddress, candidate) || sameAddress(p.baseToken?.address, candidate))
      .sort(byLiquidityDesc)[0];
    if (found) return normalizePair(found);
  }
  return null;
}

// Tokens with the same ticker or name on any chain: the oldest one is often the "original" lore.
export async function findRelatedTokens({ name, symbol, tokenAddress }) {
  const queries = [...new Set([symbol, name].filter(Boolean).map((q) => q.trim()))];
  const results = await Promise.all(queries.map(searchPairs));
  const wantedSymbol = symbol?.toLowerCase();
  const wantedName = name?.toLowerCase();

  const byToken = new Map();
  for (const pair of results.flat()) {
    const base = pair.baseToken;
    if (!base || sameAddress(base.address, tokenAddress)) continue;
    const matches =
      base.symbol?.toLowerCase() === wantedSymbol || base.name?.toLowerCase() === wantedName;
    if (!matches) continue;
    const key = `${pair.chainId}:${base.address}`;
    const current = byToken.get(key);
    if (!current || byLiquidityDesc(pair, current) < 0) byToken.set(key, pair);
  }

  return [...byToken.values()]
    .map(normalizePair)
    .filter(Boolean)
    .sort((a, b) => (a.pairCreatedAt || Infinity) - (b.pairCreatedAt || Infinity))
    .slice(0, 8);
}
