import { providers } from './providers.ts';
import { movieGenres } from './genres.ts';
import {
  discoverStories,
  type Match,
  type Encoder
} from './story-discovery.ts';
import type { Media } from './types/media.ts';

export const regions = {
  US: 'United States',
  MA: 'Morocco',
  GB: 'United Kingdom',
  CA: 'Canada',
  FR: 'France',
  ES: 'Spain',
  DE: 'Germany',
  IT: 'Italy',
  NL: 'Netherlands',
  BR: 'Brazil',
  MX: 'Mexico',
  AU: 'Australia',
  IN: 'India',
  JP: 'Japan',
  KR: 'South Korea',
  EG: 'Egypt',
  SA: 'Saudi Arabia',
  AE: 'United Arab Emirates',
  ZA: 'South Africa',
  PT: 'Portugal',
  IE: 'Ireland',
  TR: 'Turkey',
  AR: 'Argentina',
  SE: 'Sweden',
  CH: 'Switzerland'
};
const aliases: Record<string, string> = {
  uk: 'United Kingdom',
  usa: 'United States',
  uae: 'United Arab Emirates',
  'prime video': 'Amazon Prime Video',
  'disney+': 'Disney Plus',
  'apple tv plus': 'Apple TV+',
  hbo: 'HBO Max',
  'paramount+': 'Paramount Plus'
};
const numbers: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  ninety: 90,
  sixty: 60
};
export type StreamFilters = {
  region: string;
  provider: number;
  minutes: number;
  genre: number;
};
export type StreamMatch = Match & { offer?: string };
type Offer = { provider_id: number };
type Availability = {
  link?: string;
  flatrate?: Offer[];
  free?: Offer[];
  ads?: Offer[];
  rent?: Offer[];
  buy?: Offer[];
};
export type VerifiedMovie = {
  id: number;
  runtime?: number;
  genre_ids?: number[];
  genres?: { id: number }[];
  'watch/providers'?: { results?: Record<string, Availability> };
};

// The same parser fills the editable controls and removes constraints
// from the text sent to the encoder. Location and duration are not plot clues.
function streamIntent(text: string) {
  let value =
    ' ' +
    text
      .trim()
      .toLowerCase()
      .replace(/[,?!]/g, ' ')
      .replace(/\.(?!\d)/g, ' ')
      .replace(/\s+/g, ' ') +
    ' ';
  for (const [alias, label] of Object.entries(aliases)) {
    const name = ' ' + label.toLowerCase() + ' ';
    if (!value.includes(name)) value = value.replace(' ' + alias + ' ', name);
  }
  const out: Partial<StreamFilters> = {};
  function remove(label: string) {
    const part = ' ' + label.toLowerCase() + ' ';
    if (!value.includes(part)) return false;
    value = value.replace(part, ' ');
    return true;
  }
  for (const [key, region] of Object.entries(regions))
    if (remove(region)) out.region = key;
  const service = providers.find((p) => remove(p.name));
  if (service) out.provider = service.id;
  const genre = movieGenres.find(
    ([, name]) =>
      value.includes(' ' + name.toLowerCase() + ' ') ||
      value.includes(' ' + name.toLowerCase() + 's ')
  );
  if (genre) out.genre = genre[0];
  if (/\b(sci fi|science fiction)\b/.test(value)) out.genre = 878;
  const time = value.match(
    /\b(under|less than|shorter than|below|up to|within|at most|max(?:imum)?|no more than|no longer than)?\s*(\d{1,3}(?:\.\d+)?|one|two|three|four|ninety|sixty)\s*(hours?|hrs?|h|minutes?|mins?|m)\b(?:\s*(\d{1,2})\s*(?:min(?:ute)?s?|m))?/
  );
  if (time) {
    const total =
      (numbers[time[2]] ?? Number(time[2])) * (time[3][0] === 'h' ? 60 : 1) +
      Number(time[4] ?? 0);
    const strict = ['under', 'less than', 'shorter than', 'below'].includes(
      time[1]
    );
    if (total > 1 && total <= 600)
      out.minutes = strict ? Math.ceil(total) - 1 : Math.floor(total);
    value = value.replace(time[0], ' ');
  }
  const story = value
    .replace(/\b(on|in|from|for)\s+(?=on |in |from |for |$)/g, '')
    .trim();
  return { filters: out, story };
}
export function parseStream(text: string) {
  return streamIntent(text).filters;
}

export function validateStream(detail: VerifiedMovie, filters: StreamFilters) {
  const offers = detail['watch/providers']?.results?.[filters.region];
  if (
    !offers ||
    !detail.runtime ||
    detail.runtime < 1 ||
    (filters.minutes && detail.runtime > filters.minutes)
  )
    return;
  if (filters.genre && !detail.genres?.some((g) => g.id === filters.genre))
    return;
  const kinds = ['flatrate', 'free', 'ads'] as const;
  const kind = kinds.find((k) =>
    offers[k]?.some((o) => o.provider_id === filters.provider)
  );
  if (!kind) return;
  return {
    runtime: detail.runtime,
    link: offers.link,
    offer: { flatrate: 'Subscription', free: 'Free', ads: 'With ads' }[kind]
  };
}

async function resource<T>(path: string, signal: AbortSignal): Promise<T> {
  const response = await fetch('/api/tmdb/' + path, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(15000)])
  });
  if (!response.ok)
    throw new Error('Streaming data is unavailable. Try again soon.');
  return response.json();
}

export async function findStreaming(
  client: Encoder,
  signal: AbortSignal,
  text: string,
  filters: StreamFilters
) {
  const params = new URLSearchParams({
    watch_region: filters.region,
    with_watch_providers: String(filters.provider),
    with_watch_monetization_types: 'flatrate|free|ads',
    include_adult: 'false',
    sort_by: 'popularity.desc'
  });
  if (filters.minutes) params.set('with_runtime.lte', String(filters.minutes));
  if (filters.genre) params.set('with_genres', String(filters.genre));
  const result = await resource<{ results: Media[] }>(
    'discover/movie?' + params,
    signal
  );
  const movies = result.results
    .filter((m) => m.overview && m.poster_path)
    .map((m) => ({ ...m, media_type: 'movie' as const }));
  if (!movies.length) return [];
  const ranked = await discoverStories(
    client,
    signal,
    streamIntent(text).story || 'A popular movie',
    { media: movies }
  );
  const matches: StreamMatch[] = [];
  let succeeded = 0;
  // Bound verification requests, and omit any film whose availability cannot be confirmed.
  for (
    let start = 0;
    start < Math.min(ranked.length, 12) && matches.length < 4;
    start += 3
  ) {
    signal.throwIfAborted();
    const batch = ranked.slice(start, start + 3);
    const details = await Promise.allSettled(
      batch.map(({ item }) =>
        resource<VerifiedMovie>(
          'movie/' + item.id + '?append_to_response=watch%2Fproviders',
          signal
        )
      )
    );
    details.forEach((detail, i) => {
      if (detail.status !== 'fulfilled' || detail.value.id !== batch[i].item.id)
        return;
      succeeded++;
      const valid = validateStream(detail.value, filters);
      if (valid) matches.push({ ...batch[i], ...valid });
    });
  }
  if (!succeeded)
    throw new Error('Could not verify streaming offers. Try again.');
  return matches.slice(0, 4);
}
