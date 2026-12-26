import { searchPairs, normalizePair } from './sources/dexscreener.js';
import { getProfile, getTweet, parseTwitterUrl } from './sources/twitter.js';
import { truncate } from './http.js';

// Client-side tools the full research can call, plus the checks that keep their output honest.

export const X_LOOKUP_TOOL_NAME = 'lookup_x';
export const TOKEN_SEARCH_TOOL_NAME = 'search_tokens';

const MAX_X_ITEMS_PER_CALL = 8;
const MAX_X_CALLS = 3;
const MAX_TOKEN_SEARCHES = 4;
const TOKENS_PER_SEARCH = 8;
const MAX_BIG_ACCOUNTS = 8;
const MAX_SIMILAR_TOKENS = 6;
const X_HANDLE = /^[A-Za-z0-9_]{1,15}$/;

export const RESEARCH_TOOLS = [
  {
    name: X_LOOKUP_TOOL_NAME,
    description: `Confere no X os posts e perfis que você achou nas buscas. Devolve, para cada post: autor, seguidores do autor, data, texto, curtidas e views; para cada perfil: nome, bio, seguidores e data de criação. Mande links de posts (x.com/usuario/status/123) ou @usuarios. Até ${MAX_X_ITEMS_PER_CALL} por chamada.`,
    strict: true,
    input_schema: {
      type: 'object',
      additionalProperties: false,
      required: ['items'],
      properties: {
        items: { type: 'array', items: { type: 'string' }, description: 'Links de posts do X ou @usuarios.' },
      },
    },
  },
  {
    name: TOKEN_SEARCH_TOOL_NAME,
    description: `Busca moedas na DexScreener por palavra-chave (nome, ticker ou tema, como "neon" ou "openai"). Devolve até ${TOKENS_PER_SEARCH} moedas com chain, endereço, market cap e data de criação. Use para achar moedas com a mesma ideia, mesmo com outro nome.`,
    strict: true,
    input_schema: {
      type: 'object',
      additionalProperties: false,
      required: ['query'],
      properties: { query: { type: 'string', description: 'Uma ou duas palavras-chave.' } },
    },
  },
];

export const RESEARCH_REPORT_FIELDS = {
  bigAccounts: {
    type: 'array',
    description: `Contas grandes do X (influenciadores e KOLs de cripto, fundadores, celebridades) que postaram, citaram ou responderam sobre esta moeda. Só quem você achou nas buscas ou conferiu com ${X_LOOKUP_TOOL_NAME}. No máximo ${MAX_BIG_ACCOUNTS}.`,
    items: {
      type: 'object',
      additionalProperties: false,
      required: ['handle', 'postUrl', 'interaction'],
      properties: {
        handle: { type: 'string', description: 'Usuário do X sem o @.' },
        postUrl: { type: 'string', description: 'Link do post sobre a moeda. Texto vazio se não tiver.' },
        interaction: { type: 'string', description: 'O que a conta fez, em poucas palavras, por exemplo: "postou o contrato", "citou o ticker", "respondeu o criador".' },
      },
    },
  },
  similarTokens: {
    type: 'array',
    description: `Moedas com ideia ou narrativa parecida, mesmo com outro nome, achadas com ${TOKEN_SEARCH_TOOL_NAME}. No máximo ${MAX_SIMILAR_TOKENS}.`,
    items: {
      type: 'object',
      additionalProperties: false,
      required: ['chain', 'address', 'why'],
      properties: {
        chain: { type: 'string', description: `chain exatamente como veio de ${TOKEN_SEARCH_TOOL_NAME}.` },
        address: { type: 'string', description: `address exatamente como veio de ${TOKEN_SEARCH_TOOL_NAME}.` },
        why: { type: 'string', description: 'Em poucas palavras, o que ela tem em comum com esta moeda.' },
      },
    },
  },
};

function tokenKey(chain, address) {
  return `${String(chain).toLowerCase()}:${String(address).toLowerCase()}`;
}

function tweetSummary(tweet) {
  return {
    authorName: tweet.authorName,
    authorHandle: tweet.authorHandle,
    authorFollowers: tweet.authorFollowers,
    authorJoined: tweet.authorJoined,
    createdAt: tweet.createdAt,
    text: truncate(tweet.text, 500),
    likes: tweet.likes,
    views: tweet.views,
  };
}

// Remembers what the tools returned, so the final report can only cite things that were really looked up.
export function createToolState() {
  return { tweets: new Map(), profiles: new Map(), tokens: new Map(), xCalls: 0, tokenSearches: 0 };
}

async function lookupTweet(state, id) {
  if (!state.tweets.has(id)) state.tweets.set(id, await getTweet(id));
  return state.tweets.get(id);
}

async function lookupProfile(state, handle) {
  const key = handle.toLowerCase();
  if (!state.profiles.has(key)) state.profiles.set(key, await getProfile(handle));
  return state.profiles.get(key);
}

async function lookupXItem(state, raw) {
  const value = String(raw || '').trim();
  const handle = value.replace(/^@/, '');
  const link = parseTwitterUrl(value) || (X_HANDLE.test(handle) ? { kind: 'profile', handle } : null);
  if (link?.kind === 'tweet') {
    const tweet = await lookupTweet(state, link.id);
    return tweet ? { item: value, post: tweetSummary(tweet) } : { item: value, error: 'Post não encontrado.' };
  }
  if (link?.kind === 'profile') {
    const profile = await lookupProfile(state, link.handle);
    return profile ? { item: value, profile } : { item: value, error: 'Perfil não encontrado.' };
  }
  return { item: value, error: 'Não é um link do X nem um @usuario.' };
}

async function runXLookup(state, input) {
  if (state.xCalls >= MAX_X_CALLS) return { error: true, content: 'Limite de consultas ao X atingido. Siga com o que já tem.' };
  state.xCalls += 1;
  const items = (Array.isArray(input?.items) ? input.items : []).slice(0, MAX_X_ITEMS_PER_CALL);
  const results = await Promise.all(items.map((item) => lookupXItem(state, item)));
  return { error: false, content: JSON.stringify(results) };
}

async function runTokenSearch(state, input, context) {
  if (state.tokenSearches >= MAX_TOKEN_SEARCHES) return { error: true, content: 'Limite de buscas de moedas atingido. Siga com o que já tem.' };
  state.tokenSearches += 1;
  const query = String(input?.query || '').trim().slice(0, 60);
  if (!query) return { error: true, content: 'Mande uma palavra-chave.' };

  const ownAddress = context.token?.tokenAddress || context.addressFromUrl;
  const seen = new Set();
  const tokens = [];
  for (const pair of await searchPairs(query)) {
    const token = normalizePair(pair);
    if (!token || seen.has(tokenKey(token.chain, token.tokenAddress))) continue;
    if (ownAddress && tokenKey(token.chain, token.tokenAddress) === tokenKey(token.chain, ownAddress)) continue;
    seen.add(tokenKey(token.chain, token.tokenAddress));
    state.tokens.set(tokenKey(token.chain, token.tokenAddress), token);
    tokens.push(token);
    if (tokens.length >= TOKENS_PER_SEARCH) break;
  }
  const results = tokens.map((t) => ({
    name: t.name,
    symbol: t.symbol,
    chain: t.chain,
    address: t.tokenAddress,
    marketCap: t.marketCap,
    createdAt: t.pairCreatedAt ? new Date(t.pairCreatedAt).toISOString().slice(0, 10) : null,
  }));
  return { error: false, content: JSON.stringify(results) };
}

// Runs one tool call from the model and returns its tool_result block.
export async function runResearchTool(call, state, context, onStep) {
  let outcome;
  if (call.name === X_LOOKUP_TOOL_NAME) {
    const count = Array.isArray(call.input?.items) ? Math.min(call.input.items.length, MAX_X_ITEMS_PER_CALL) : 0;
    onStep(`Conferindo ${count} ${count === 1 ? 'conta ou post' : 'contas e posts'} no X…`);
    outcome = await runXLookup(state, call.input);
  } else if (call.name === TOKEN_SEARCH_TOOL_NAME) {
    onStep(`Procurando moedas parecidas: "${String(call.input?.query || '').slice(0, 40)}"…`);
    outcome = await runTokenSearch(state, call.input, context);
  } else {
    outcome = { error: true, content: 'Ferramenta indisponível.' };
  }
  return { type: 'tool_result', tool_use_id: call.id, is_error: outcome.error, content: outcome.content };
}

function mentionedInSearch(handle, searchedSources) {
  const pattern = new RegExp(`(?:x|twitter)\\.com/${handle}(?:[/?#]|$)|@${handle}\\b`, 'i');
  return searchedSources.some((s) => pattern.test(s.url) || pattern.test(s.title));
}

// Keeps only accounts backed by a real post or a profile that showed up in the searches, with follower counts.
export async function resolveBigAccounts(value, state, searchedSources) {
  const entries = (Array.isArray(value) ? value : []).slice(0, MAX_BIG_ACCOUNTS * 2);
  const resolved = await Promise.all(entries.map(async (entry) => {
    const handle = String(entry?.handle || '').trim().replace(/^@/, '');
    if (!X_HANDLE.test(handle)) return null;
    const interaction = String(entry?.interaction || '').trim().slice(0, 120);
    const link = parseTwitterUrl(String(entry?.postUrl || ''));
    const tweet = link?.kind === 'tweet' ? await lookupTweet(state, link.id) : null;

    if (tweet && tweet.authorHandle?.toLowerCase() === handle.toLowerCase()) {
      return {
        handle: tweet.authorHandle,
        name: tweet.authorName || handle,
        followers: tweet.authorFollowers ?? null,
        joined: tweet.authorJoined || null,
        interaction,
        postUrl: link.url,
        postDate: tweet.createdAt || null,
        postText: truncate(tweet.text, 220),
        likes: tweet.likes ?? null,
        views: tweet.views ?? null,
        verified: true,
      };
    }
    if (!mentionedInSearch(handle, searchedSources) && !state.profiles.get(handle.toLowerCase())) return null;
    const profile = await lookupProfile(state, handle);
    return {
      handle: profile?.handle || handle,
      name: profile?.name || handle,
      followers: profile?.followers ?? null,
      joined: profile?.joined || null,
      interaction,
      postUrl: link?.url || '',
      postDate: null,
      postText: '',
      likes: null,
      views: null,
      verified: false,
    };
  }));

  const unique = new Map();
  for (const account of resolved.filter(Boolean)) {
    const key = account.handle.toLowerCase();
    if (!unique.has(key) || (account.verified && !unique.get(key).verified)) unique.set(key, account);
  }
  return [...unique.values()]
    .sort((a, b) => (b.followers ?? -1) - (a.followers ?? -1))
    .slice(0, MAX_BIG_ACCOUNTS);
}

// Keeps only tokens that the token search really returned, with their market data.
export function resolveSimilarTokens(value, state) {
  const seen = new Set();
  const tokens = [];
  for (const entry of Array.isArray(value) ? value : []) {
    const key = tokenKey(entry?.chain, entry?.address);
    const token = state.tokens.get(key);
    if (!token || seen.has(key)) continue;
    seen.add(key);
    tokens.push({
      name: token.name,
      symbol: token.symbol,
      chain: token.chain,
      marketCap: token.marketCap,
      pairCreatedAt: token.pairCreatedAt,
      url: token.dexscreenerUrl,
      why: String(entry?.why || '').trim().slice(0, 160),
    });
    if (tokens.length >= MAX_SIMILAR_TOKENS) break;
  }
  return tokens;
}
