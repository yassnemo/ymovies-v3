import {
  mediaKey,
  mediaType,
  mediaTitle,
  type Media,
  type Episode,
  type MediaType
} from './types/media.ts';
import { decodeEmbedding, mixRevision } from './movie-mix.ts';
import type { StoryClient } from './story-client.ts';

export type Match = {
  item: Media;
  score: number;
  runtime?: number;
  link?: string;
};
type Vector = Float32Array;
export type Encoder = Pick<StoryClient, 'encode'>;
type IndexFile = {
  version: number;
  revision: string;
  dimensions: number;
  movies: Media[];
  vectors: string[];
};

export function readStories(files: IndexFile[]) {
  const catalog = new Map<string, { item: Media; vector: Vector }>();
  for (const file of files) {
    if (
      file.version !== 1 ||
      file.revision !== mixRevision ||
      file.dimensions !== 384 ||
      file.movies.length !== file.vectors.length
    )
      throw new Error('Incompatible story catalog. Refresh this page.');
    file.movies.forEach((item, i) => {
      const key = mediaKey(item);
      if (!item.overview || !item.id || catalog.has(key))
        throw new Error('Invalid story catalog.');
      catalog.set(key, { item, vector: decodeEmbedding(file.vectors[i]) });
    });
  }
  return catalog;
}
type Catalog = ReturnType<typeof readStories>;
let index: Promise<Catalog> | undefined;
export function stories() {
  return (index ??= Promise.all(
    ['/movie-mix-v1.json', '/story-catalog-v1.json'].map(async (path) => {
      const response = await fetch(path);
      if (!response.ok)
        throw new Error('Could not load the story catalog. Try again.');
      return response.json();
    })
  )
    .then(readStories)
    .catch((error) => {
      index = undefined;
      throw error;
    }));
}

// All vectors have unit length. Never confuse a series with a film sharing its ID.
export function similarity(a: Vector, b: Vector) {
  let score = 0;
  for (let i = 0; i < a.length; i++) score += a[i] * b[i];
  return score;
}

export function storyIntent(text: string) {
  const simple =
    /\b(easier|simpler?|easy to follow|less complex|less complicated|straightforward|less confusing)\b/i.test(
      text
    );
  const funny =
    /\b(comedy|comedies|lighter|funny|funnier|laugh|hilarious|lighthearted|cheerful|comedic|humou?r)\b/i.test(
      text
    );
  const scary = /\b(scarier|spooky|horror|terrifying)\b/i.test(text);
  const romantic = /\b(romance|romantic)\b/i.test(text);
  const dark = /\b(grittier|darker|tense|suspenseful|thriller)\b/i.test(text);
  const concepts = [
    simple &&
      'A straightforward adventure with a clear goal and an easy story to follow.',
    funny && 'A lighthearted comedy full of jokes and laughter.',
    scary && 'A terrifying horror story.',
    romantic && 'Two people fall in love.',
    dark && 'A tense thriller with suspense and danger.'
  ].filter(Boolean);
  const genres = [
    funny && 35,
    scary && 27,
    romantic && 10749,
    dark && 53
  ].filter((id): id is number => !!id);
  return { prompt: [text, ...concepts].join(' '), genres, simple };
}

// A rare clue in a short query can disappear in an embedding of a long plot.
// Use term coverage weighted by inverse document frequency as a second signal.
function terms(text: string) {
  return new Set(text.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? []);
}
function clueScores(query: string, items: Media[]) {
  const clues = terms(query);
  const hits = new Map<string, number[]>();
  items.forEach((item, i) => {
    for (const term of terms(item.overview ?? '')) {
      if (!clues.has(term)) continue;
      if (!hits.has(term)) hits.set(term, []);
      hits.get(term)!.push(i);
    }
  });
  const scores = new Float32Array(items.length);
  let total = 0;
  for (const rows of hits.values()) {
    const weight = Math.log((items.length + 1) / (rows.length + 1));
    total += weight;
    for (const row of rows) scores[row] += weight;
  }
  return scores.map((value) => value / Math.max(total, 5));
}

function tagsFor(item: Media, data: Catalog) {
  return (
    item.genre_ids ??
    item.genres?.map((g) => g.id) ??
    data.get(mediaKey(item))?.item.genre_ids ??
    []
  );
}

export async function discoverStories(
  client: Encoder,
  signal: AbortSignal,
  query: string,
  options: {
    media?: Media[];
    seed?: Media;
    type?: MediaType | 'all';
  } = {}
): Promise<Match[]> {
  const input = storyIntent(query);
  const prompts = [input.prompt];
  if (input.simple)
    prompts.push(
      'A complex psychological mystery with a confusing timeline, alternate realities and unexpected twists.',
      'A mission to manipulate time, travel through the past and change the future.'
    );
  const [data, [intent, ...avoid]] = await Promise.all([
    stories(),
    client.encode(prompts, signal)
  ]);
  signal.throwIfAborted();
  const { seed, media, type } = options;
  const candidates = media ?? Array.from(data.values(), (entry) => entry.item);
  const choices = candidates.filter(
    (item) =>
      (!type || type === 'all' || mediaType(item) === type) &&
      (!seed || mediaKey(item) !== mediaKey(seed))
  );
  // Missing private watchlist entries and live provider titles stay local.
  const outside = new Map<string, Vector>();
  const missing = [...(seed ? [seed] : []), ...choices].filter(
    (item) => !data.has(mediaKey(item))
  );
  const extra = await client.encode(
    missing.map((item) => item.overview || mediaTitle(item)),
    signal
  );
  missing.forEach((item, i) => outside.set(mediaKey(item), extra[i]));
  const vector = (item: Media) =>
    data.get(mediaKey(item))?.vector ?? outside.get(mediaKey(item))!;
  const original = seed ? vector(seed) : undefined;
  const originalTags = seed ? tagsFor(seed, data) : [];
  const clues = seed ? undefined : clueScores(query, choices);
  return choices
    .map((item, i) => {
      const candidate = vector(item);
      const tags = tagsFor(item, data);
      const directed = similarity(candidate, intent);
      let score = original
        ? 0.53 * similarity(candidate, original) + 0.47 * directed
        : directed + 0.24 * (clues?.[i] ?? 0);
      if (originalTags.length)
        score +=
          (0.15 * originalTags.filter((tag) => tags.includes(tag)).length) /
          originalTags.length;
      if (input.genres.length)
        score +=
          (0.13 * input.genres.filter((id) => tags.includes(id)).length) /
          input.genres.length;
      if (input.simple) {
        score -= 0.35 * Math.max(...avoid.map((v) => similarity(candidate, v)));
        if (tags.includes(9648)) score -= 0.09;
        if (tags.some((id) => [12, 35, 10751].includes(id))) score += 0.06;
      }
      return { item, score };
    })
    .sort((a, b) => b.score - a.score || a.item.id - b.item.id);
}

export type Seen = Record<string, { watched: boolean; episodeId?: number }>;
export function watchedRun(episodes: Episode[], season: number, seen: Seen) {
  const run: Episode[] = [];
  for (const ep of episodes) {
    const saved = seen['s' + season + 'e' + ep.episode_number];
    if (
      ep.season_number !== season ||
      ep.episode_number !== run.length + 1 ||
      !saved?.watched ||
      (saved.episodeId != null && saved.episodeId !== ep.id)
    )
      break;
    run.push(ep);
  }
  return run;
}

export async function recap(
  client: Encoder,
  signal: AbortSignal,
  watched: Episode[],
  through: number,
  focus: string
) {
  // Limit the material BEFORE encoding. Never retrieve the rest of a season
  // and ask a model to decide which spoilers to redact.
  if (!Number.isInteger(through) || through < 1 || through > watched.length)
    return [];
  const passages = watched.slice(0, through).flatMap((episode) => {
    const sentences =
      episode.overview
        ?.trim()
        .split(
          /(?<!\b(?:Mr|Ms|Dr|Mrs|St)\.)(?<=[.!?]["’”]?)\s+(?=[“"‘A-Z0-9])/u
        ) ?? [];
    return sentences
      .map((s) => ({ episode, text: s.trim() }))
      .filter((s) => s.text.length > 5);
  });
  if (!passages.length) return [];
  const vectors = await client.encode(
    passages.map((p) => p.text),
    signal
  );
  let target: Vector;
  if (focus.trim()) [target] = await client.encode([focus.trim()], signal);
  else {
    target = new Float32Array(vectors[0].length);
    for (const v of vectors)
      for (let j = 0; j < v.length; j++) target[j] += v[j] / vectors.length;
  }
  // Extract the most relevant sentence per episode, then restore chronology.
  const chosen = new Map<
    number,
    { episode: Episode; text: string; score: number }
  >();
  passages.forEach((p, i) => {
    const score =
      similarity(vectors[i], target) +
      (focus ? 0 : (0.16 * p.episode.episode_number) / through);
    if (score > (chosen.get(p.episode.id)?.score ?? -Infinity))
      chosen.set(p.episode.id, { ...p, score });
  });
  return [...chosen.values()]
    .sort((a, b) => b.score - a.score)
    .slice(0, focus ? 3 : 5)
    .sort((a, b) => a.episode.episode_number - b.episode.episode_number);
}
