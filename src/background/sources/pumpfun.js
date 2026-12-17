import { fetchJson, truncate } from '../http.js';

// Public pump.fun metadata: the creator's description is often the whole lore.
export async function getPumpFunCoin(mint) {
  if (!mint) return null;
  const coin = await fetchJson(`https://frontend-api-v3.pump.fun/coins/${mint}`);
  if (!coin?.mint) return null;
  return {
    mint: coin.mint,
    name: coin.name,
    symbol: coin.symbol,
    description: truncate(coin.description, 1500),
    twitter: coin.twitter || null,
    telegram: coin.telegram || null,
    website: coin.website || null,
    createdAt: coin.created_timestamp || null,
    replyCount: coin.reply_count ?? null,
    isComplete: Boolean(coin.complete),
  };
}
