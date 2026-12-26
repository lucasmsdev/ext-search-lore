const SOLANA_ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const EVM_ADDRESS = /^0x[a-fA-F0-9]{40}$/;

const CHAIN_ALIASES = {
  sol: 'solana',
  solana: 'solana',
  bnb: 'bsc',
  bsc: 'bsc',
  base: 'base',
  eth: 'ethereum',
  ethereum: 'ethereum',
};

// Explorer and launchpad links on the page usually reveal the token mint, which Axiom's URL lacks.
const MINT_LINK_PATTERNS = [
  /pump\.fun\/(?:coin\/)?([1-9A-HJ-NP-Za-km-z]{32,44})/,
  /solscan\.io\/token\/([1-9A-HJ-NP-Za-km-z]{32,44})/,
  /(?:bscscan\.com|basescan\.org|etherscan\.io)\/token\/(0x[a-fA-F0-9]{40})/,
];

const AXIOM_OWN_HANDLES = new Set(['axiomexchange', 'axiomtrade', 'axiom_trade', 'axiom']);

function isAddress(value) {
  return SOLANA_ADDRESS.test(value) || EVM_ADDRESS.test(value);
}

const ADDRESS_PARAMS = ['address', 'token', 'pair', 'mint', 'ca'];

// Known format first (/meme/<pair>), then query params, then any path segment shaped like an address.
function findAddress(url) {
  const parts = url.pathname.split('/').filter(Boolean);
  const memeIndex = parts.indexOf('meme');
  if (memeIndex >= 0 && isAddress(parts[memeIndex + 1] || '')) return parts[memeIndex + 1];
  for (const key of ADDRESS_PARAMS) {
    const value = url.searchParams.get(key);
    if (value && isAddress(value)) return value;
  }
  return parts.find(isAddress) || null;
}

function scrapeLinks(address) {
  const twitter = new Set();
  let mintHint = null;

  for (const anchor of document.querySelectorAll('a[href]')) {
    const href = anchor.href;
    if (/^https?:\/\/(?:www\.)?(?:x|twitter)\.com\//i.test(href)) {
      const handle = new URL(href).pathname.split('/').filter(Boolean)[0]?.toLowerCase();
      if (handle && !AXIOM_OWN_HANDLES.has(handle)) twitter.add(href);
      continue;
    }
    if (!mintHint) {
      for (const pattern of MINT_LINK_PATTERNS) {
        const match = href.match(pattern);
        if (match && match[1] !== address) {
          mintHint = match[1];
          break;
        }
      }
    }
  }
  return { twitter: [...twitter].slice(0, 6), mintHint };
}

function parseTitle(title) {
  const head = (title || '').split('|')[0].trim();
  const ticker = head.match(/\$?([A-Za-z0-9]{2,12})\b/);
  return ticker ? { symbol: ticker[1] } : null;
}

export function readAxiomPage() {
  const url = new URL(location.href);
  const address = findAddress(url);
  if (!address) return null;

  const chainParam = (url.searchParams.get('chain') || '').toLowerCase();
  const chain = CHAIN_ALIASES[chainParam] || (SOLANA_ADDRESS.test(address) ? 'solana' : null);
  const { twitter, mintHint } = scrapeLinks(address);

  return {
    url: location.href,
    chain,
    address,
    mintHint,
    title: document.title,
    titleHint: parseTitle(document.title),
    links: { twitter },
  };
}

export function pageKey(page) {
  return `${page.chain || 'any'}:${page.address}`;
}
