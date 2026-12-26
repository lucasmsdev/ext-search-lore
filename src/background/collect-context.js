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

  const dexTwitterUrls = (token?.socials || []).filter((s) => s.type === 'twitter' || isTwitterUrl(s.url)).map((s) => s.url);
  const nameHint = token?.name || page.titleHint?.name || null;
  const symbolHint = token?.symbol || page.titleHint?.symbol || null;

  onStep('Lendo o X anexado e procurando moedas parecidas…');
  const [pumpFun, dexTwitter, relatedTokens] = await Promise.all([
    getPumpFunCoin(guessSolanaMint(page, token)),
    dexTwitterUrls.length ? describeTwitterLinks(dexTwitterUrls) : [],
    nameHint || symbolHint
      ? findRelatedTokens({ name: nameHint, symbol: symbolHint, tokenAddress: token?.tokenAddress || page.mintHint || page.address })
      : [],
  ]);

  const name = nameHint || pumpFun?.name || null;
  const symbol = symbolHint || pumpFun?.symbol || null;

  // Without X links from DexScreener, fall back to pump.fun, then to links on the page (Axiom's own UI also links to X).
  let twitter = dexTwitter;
  if (!dexTwitterUrls.length) {
    const fallbackUrls = [pumpFun?.twitter].filter(isTwitterUrl);
    const urls = fallbackUrls.length ? fallbackUrls : page.links?.twitter || [];
    twitter = urls.length ? await describeTwitterLinks(urls) : [];
  }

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
