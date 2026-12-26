import { fetchJson } from '../http.js';

const API = 'https://api.rugcheck.xyz/v1/tokens';
const TIMEOUT_MS = 10_000;
const WALLET_ALERT_PCT = 5;
const TOP10_ALERT_PCT = 30;
const GROUP_ALERT_PCT = 5;
const CREATOR_ALERT_PCT = 1;
const SHOWN_WALLETS = 5;
const SHOWN_GROUPS = 3;

const KIND_BY_TYPE = { AMM: 'pool', LOCKER: 'locker', CREATOR: 'creator' };

function round(value) {
  return Math.round(value * 100) / 100;
}

function formatPct(value) {
  return `${value.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`;
}

// Addresses that belong to liquidity pools: the market itself, its vaults and the vaults' owner.
function poolAddresses(markets) {
  const addresses = new Set();
  for (const market of markets || []) {
    for (const value of [market.pubkey, market.liquidityA, market.liquidityB, market.liquidityAAccount?.owner, market.liquidityBAccount?.owner]) {
      if (value) addresses.add(value);
    }
  }
  return addresses;
}

function classify(holder, knownAccounts, pools) {
  const tag = knownAccounts[holder.owner] || knownAccounts[holder.address];
  if (tag) return { kind: KIND_BY_TYPE[tag.type] || 'other', label: tag.name || '' };
  if (pools.has(holder.owner) || pools.has(holder.address)) return { kind: 'pool', label: 'Pool de liquidez' };
  return { kind: 'wallet', label: '' };
}

function buildAlerts({ wallets, top10WalletsPct, groups, creatorPct, mintAuthority, freezeAuthority }) {
  const alerts = [];
  const largest = wallets[0];
  if (largest && largest.pct >= WALLET_ALERT_PCT) alerts.push(`Uma carteira tem ${formatPct(largest.pct)} do supply`);
  if (top10WalletsPct >= TOP10_ALERT_PCT) alerts.push(`As 10 maiores carteiras têm ${formatPct(top10WalletsPct)} do supply`);
  for (const group of groups) {
    if (group.pct >= GROUP_ALERT_PCT) alerts.push(`${group.size} carteiras ligadas entre si têm ${formatPct(group.pct)} do supply`);
  }
  if (creatorPct >= CREATOR_ALERT_PCT) alerts.push(`O criador ainda segura ${formatPct(creatorPct)} do supply`);
  if (mintAuthority) alerts.push('O criador ainda pode emitir mais moedas (mint authority ativa)');
  if (freezeAuthority) alerts.push('O criador pode congelar carteiras (freeze authority ativa)');
  return alerts;
}

// Holder concentration for a Solana token, from Rugcheck's free public report.
export async function getHolderSummary(mint) {
  if (!mint) return null;
  const data = await fetchJson(`${API}/${encodeURIComponent(mint)}/report`, { timeoutMs: TIMEOUT_MS });
  const supply = Number(data?.token?.supply);
  if (!Array.isArray(data?.topHolders) || !(supply > 0)) return null;

  const knownAccounts = data.knownAccounts || {};
  const pools = poolAddresses(data.markets);
  const holders = data.topHolders
    .filter((h) => h && typeof h.owner === 'string' && Number.isFinite(h.pct))
    .map((h) => ({ owner: h.owner, pct: round(h.pct), insider: h.insider === true, ...classify(h, knownAccounts, pools) }));

  const wallets = holders.filter((h) => h.kind === 'wallet' || h.kind === 'creator');
  const top10WalletsPct = round(wallets.slice(0, 10).reduce((sum, h) => sum + h.pct, 0));
  const poolPct = round(holders.filter((h) => h.kind === 'pool').reduce((sum, h) => sum + h.pct, 0));
  const groups = (data.insiderNetworks || [])
    .map((g) => ({ size: Number(g.activeAccounts ?? g.size) || 0, pct: round((Number(g.currentHolding) / supply) * 100) }))
    .filter((g) => g.size > 1 && g.pct >= 0.1)
    .sort((a, b) => b.pct - a.pct)
    .slice(0, SHOWN_GROUPS);
  const creatorPct = round((Number(data.creatorBalance) / supply) * 100) || 0;

  return {
    totalHolders: Number(data.totalHolders) || null,
    topWallets: wallets.slice(0, SHOWN_WALLETS),
    top10WalletsPct,
    poolPct,
    groups,
    alerts: buildAlerts({ wallets, top10WalletsPct, groups, creatorPct, mintAuthority: data.mintAuthority, freezeAuthority: data.freezeAuthority }),
    rugcheckUrl: `https://rugcheck.xyz/tokens/${mint}`,
    bubblemapsUrl: `https://app.bubblemaps.io/sol/token/${mint}`,
  };
}
