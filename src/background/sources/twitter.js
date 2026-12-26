import { fetchJson, truncate } from '../http.js';

const TWITTER_HOST = /^(?:www\.|mobile\.)?(?:x|twitter)\.com$/i;
const RESERVED_PATHS = new Set(['home', 'search', 'i', 'intent', 'share', 'explore', 'hashtag', 'settings', 'messages']);
const FXTWITTER = 'https://api.fxtwitter.com';

export function parseTwitterUrl(raw) {
  let url;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (!TWITTER_HOST.test(url.hostname)) return null;

  const parts = url.pathname.split('/').filter(Boolean);
  const statusIndex = parts.findIndex((p) => p === 'status' || p === 'statuses');
  if (statusIndex >= 0 && /^\d+$/.test(parts[statusIndex + 1] || '')) {
    return { kind: 'tweet', id: parts[statusIndex + 1], url: url.href };
  }
  if (parts[0] === 'i' && parts[1] === 'communities' && /^\d+$/.test(parts[2] || '')) {
    return { kind: 'community', id: parts[2], url: url.href };
  }
  if (parts[0] && /^[A-Za-z0-9_]{1,15}$/.test(parts[0]) && !RESERVED_PATHS.has(parts[0].toLowerCase())) {
    return { kind: 'profile', handle: parts[0], url: url.href };
  }
  return null;
}

export async function getTweet(id) {
  const data = await fetchJson(`${FXTWITTER}/i/status/${id}`);
  const tweet = data?.tweet;
  if (!tweet) return null;
  return {
    author: tweet.author ? `${tweet.author.name} (@${tweet.author.screen_name})` : null,
    authorName: tweet.author?.name || null,
    authorHandle: tweet.author?.screen_name || null,
    authorFollowers: tweet.author?.followers ?? null,
    authorJoined: tweet.author?.joined || null,
    text: truncate(tweet.text, 1500),
    createdAt: tweet.created_at || null,
    likes: tweet.likes ?? null,
    retweets: tweet.retweets ?? null,
    views: tweet.views ?? null,
    quotedTweet: tweet.quote
      ? { author: tweet.quote.author?.screen_name || null, text: truncate(tweet.quote.text, 800) }
      : null,
    hasMedia: Boolean(tweet.media?.all?.length || tweet.media?.photos?.length || tweet.media?.videos?.length),
  };
}

export async function getProfile(handle) {
  const data = await fetchJson(`${FXTWITTER}/${handle}`);
  const user = data?.user;
  if (!user) return null;
  return {
    name: user.name,
    handle: user.screen_name,
    bio: truncate(user.description, 600),
    followers: user.followers ?? null,
    joined: user.joined || null,
    website: user.website?.url || null,
  };
}

// Returns one entry per distinct Twitter link, enriched when the public mirror answers.
export async function describeTwitterLinks(urls) {
  const parsed = [];
  const seen = new Set();
  for (const raw of urls) {
    const link = parseTwitterUrl(raw);
    if (!link) continue;
    const key = `${link.kind}:${link.id || link.handle?.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    parsed.push(link);
  }

  return Promise.all(
    parsed.slice(0, 4).map(async (link) => {
      if (link.kind === 'tweet') return { ...link, tweet: await getTweet(link.id) };
      if (link.kind === 'profile') return { ...link, profile: await getProfile(link.handle) };
      // Communities have no public API: Claude searches them by name instead.
      return link;
    }),
  );
}
