import { resolveToken, findRelatedTokens } from './sources/dexscreener.js';
import { getPumpFunCoin } from './sources/pumpfun.js';
import { describeTwitterLinks } from './sources/twitter.js';

function isTwitterUrl(url) {
  return /^https?:\/\/(?:www\.|mobile\.)?(?:x|twitter)\.com\//i.test(url || '');
}

function guessSolanaMint(page, token) {
  if (token?.chain === 'solana') return token.tokenAddress;
  if (page.chain && page.chain !== 'solana') return null;
  return page.mintHint || null;
}

// Gathers everything public about the token before asking Claude, so the model starts from facts.
export async function collectContext(page, onStep) {
  onStep('Buscando dados do token na DexScreener…');
  const token = await resolveToken(page);

  onStep('Lendo descrição do criador (pump.fun)…');
  const pumpFun = await getPumpFunCoin(guessSolanaMint(page, token));

  const name = token?.name || pumpFun?.name || page.titleHint?.name || null;
  const symbol = token?.symbol || pumpFun?.symbol || page.titleHint?.symbol || null;

  const apiTwitterUrls = [
    ...(token?.socials || []).filter((s) => s.type === 'twitter' || isTwitterUrl(s.url)).map((s) => s.url),
    pumpFun?.twitter,
  ].filter(isTwitterUrl);
  // Page links are only a fallback: Axiom's own UI also links to X.
  const twitterUrls = apiTwitterUrls.length ? apiTwitterUrls : page.links?.twitter || [];

  onStep(twitterUrls.length ? 'Lendo o Twitter anexado…' : 'Nenhum Twitter anexado, seguindo…');
  const twitter = twitterUrls.length ? await describeTwitterLinks(twitterUrls) : [];

  onStep('Procurando moedas com o mesmo nome em outras chains…');
  const relatedTokens =
    name || symbol
      ? await findRelatedTokens({ name, symbol, tokenAddress: token?.tokenAddress || page.mintHint || page.address })
      : [];

  return {
    axiomUrl: page.url,
    pageTitle: page.title || null,
    chain: token?.chain || page.chain || null,
    addressFromUrl: page.address,
    name,
    symbol,
    token,
    pumpFun,
    twitter,
    websites: [...new Set([...(token?.websites || []), pumpFun?.website, ...(page.links?.websites || [])].filter(Boolean))].slice(0, 5),
    telegram: [...new Set([pumpFun?.telegram, ...(token?.socials || []).filter((s) => s.type === 'telegram').map((s) => s.url)].filter(Boolean))],
    relatedTokens,
  };
}
