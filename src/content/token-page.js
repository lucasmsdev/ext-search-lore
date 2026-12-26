const SOLANA_ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const EVM_ADDRESS = /^0x[a-fA-F0-9]{40}$/;
// DexScreener lowercases addresses in its URLs; its API accepts them that way.
const LOOSE_ADDRESS = /^(?:0x[a-fA-F0-9]{40}|[A-Za-z0-9]{32,44})$/;

const CHAIN_ALIASES = {
  sol: 'solana',
  solana: 'solana',
  bnb: 'bsc',
  bsc: 'bsc',
  base: 'base',
  eth: 'ethereum',
  ethereum: 'ethereum',
};

// Explorer and launchpad links on the page often reveal the token mint.
const MINT_LINK_PATTERNS = [
  /pump\.fun\/(?:coin\/)?([1-9A-HJ-NP-Za-km-z]{32,44})/,
  /solscan\.io\/token\/([1-9A-HJ-NP-Za-km-z]{32,44})/,
  /(?:bscscan\.com|basescan\.org|etherscan\.io)\/token\/(0x[a-fA-F0-9]{40})/,
];

const ADDRESS_PARAMS = ['address', 'token', 'pair', 'mint', 'ca'];

function isAddress(value) {
  return SOLANA_ADDRESS.test(value) || EVM_ADDRESS.test(value);
}

// Axiom: /meme/<pair>, /token/<mint>, or an address in a query param.
function parseAxiom(url) {
  const parts = url.pathname.split('/').filter(Boolean);
  let address = null;
  for (const prefix of ['meme', 'token']) {
    const index = parts.indexOf(prefix);
    if (index >= 0 && isAddress(parts[index + 1] || '')) address = parts[index + 1];
  }
  address ||= ADDRESS_PARAMS.map((key) => url.searchParams.get(key)).find((v) => v && isAddress(v));
  address ||= parts.find(isAddress);
  if (!address) return null;

  const chainParam = (url.searchParams.get('chain') || '').toLowerCase();
  const chain = CHAIN_ALIASES[chainParam] || (SOLANA_ADDRESS.test(address) ? 'solana' : null);
  return { chain, address };
}

// DexScreener: /<chain>/<pair>, e.g. /solana/4vym...
function parseDexScreener(url) {
  const [chain, address] = url.pathname.split('/').filter(Boolean);
  if (!chain || !address || !LOOSE_ADDRESS.test(address)) return null;
  return { chain: CHAIN_ALIASES[chain] || chain, address };
}

const SITES = [
  {
    host: /(?:^|\.)axiom\.trade$/,
    parse: parseAxiom,
    ownHandles: ['axiomexchange', 'axiomtrade', 'axiom_trade', 'axiom'],
  },
  {
    host: /(?:^|\.)dexscreener\.com$/,
    parse: parseDexScreener,
    ownHandles: ['dexscreener'],
  },
];

function scrapeLinks(address, ownHandles) {
  const twitter = new Set();
  let mintHint = null;

  for (const anchor of document.querySelectorAll('a[href]')) {
    const href = anchor.href;
    if (/^https?:\/\/(?:www\.)?(?:x|twitter)\.com\//i.test(href)) {
      const handle = new URL(href).pathname.split('/').filter(Boolean)[0]?.toLowerCase();
      if (handle && !ownHandles.includes(handle)) twitter.add(href);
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

export function readTokenPage() {
  const url = new URL(location.href);
  const site = SITES.find((s) => s.host.test(url.hostname));
  const parsed = site?.parse(url);
  if (!parsed) return null;

  const { twitter, mintHint } = scrapeLinks(parsed.address, site.ownHandles);
  return {
    url: location.href,
    chain: parsed.chain,
    address: parsed.address,
    mintHint,
    title: document.title,
    titleHint: parseTitle(document.title),
    links: { twitter },
  };
}

export function pageKey(page) {
  return `${page.chain || 'any'}:${page.address}`;
}
