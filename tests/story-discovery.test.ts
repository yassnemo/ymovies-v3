import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import {
  mediaKey,
  mediaType,
  type Episode,
  type Media
} from '../src/lib/types/media.ts';
import {
  discoverStories,
  recap,
  readStories,
  storyIntent,
  watchedRun,
  type Encoder
} from '../src/lib/story-discovery.ts';
import {
  findStreaming,
  parseStream,
  validateStream,
  type VerifiedMovie
} from '../src/lib/streaming-search.ts';

function load(path: string) {
  return JSON.parse(
    readFileSync(
      new URL('../static/' + path + '.json', import.meta.url),
      'utf8'
    )
  );
}
const mix = load('movie-mix-v1');
const more = load('story-catalog-v1');
const files = [mix, more];
const signal = new AbortController().signal;
const catalog = readStories(files);
const vector = catalog.get('movie:27205')!.vector;
const encoder: Encoder = { encode: async (inputs) => inputs.map(() => vector) };
const response = (body: unknown) =>
  new Response(JSON.stringify(body), {
    headers: { 'Content-Type': 'application/json' }
  });

test('movie and TV vectors share a revision but never an identity', () => {
  assert.equal(catalog.size, mix.movies.length + more.movies.length);
  assert.ok(more.movies.some((item: Media) => mediaType(item) === 'movie'));
  assert.ok(
    more.movies.filter((item: Media) => mediaType(item) === 'tv').length > 500
  );
  for (const [key, entry] of catalog) {
    assert.equal(key, mediaKey(entry.item));
    assert.equal(entry.vector.length, 384);
    assert.ok(Math.abs(Math.hypot(...entry.vector) - 1) < 1e-6);
  }
  const item = mix.movies[0];
  const sample = {
    ...mix,
    movies: [item, { ...item, media_type: 'tv' }],
    vectors: mix.vectors.slice(0, 2)
  };
  assert.equal(readStories([sample]).size, 2);
  assert.throws(() => readStories([{ ...sample, revision: 'older' }]));
  assert.throws(() => readStories([sample, sample]));
});

test('story search respects type and seed and only sends fixed index paths', async (t) => {
  const urls: string[] = [];
  t.mock.method(globalThis, 'fetch', async (path: string) => {
    urls.push(path);
    return response(path.includes('movie-mix') ? mix : more);
  });
  const first = await discoverStories(
    encoder,
    signal,
    'a secret inside a dream',
    { type: 'movie' }
  );
  assert.equal(first[0].item.id, 27205);
  const seed = first[0].item;
  const others = await discoverStories(encoder, signal, 'less complicated', {
    seed,
    type: 'movie'
  });
  assert.ok(
    others.length &&
      others.every(
        ({ item }) => mediaType(item) === 'movie' && item.id !== seed.id
      )
  );
  const shows = await discoverStories(
    encoder,
    signal,
    'a secret inside a dream',
    { type: 'tv' }
  );
  assert.ok(
    shows.length && shows.every(({ item }) => mediaType(item) === 'tv')
  );
  assert.deepEqual(urls.sort(), [
    '/movie-mix-v1.json',
    '/story-catalog-v1.json'
  ]);
  assert.equal(storyIntent('easy to follow').simple, true);
  assert.deepEqual(storyIntent('make it funnier').genres, [35]);
  await assert.rejects(
    discoverStories(encoder, AbortSignal.abort(), 'old description'),
    { name: 'AbortError' }
  );
});

test('a private watchlist ranks only saved titles and encodes missing plots locally', async (t) => {
  const fetched = t.mock.method(globalThis, 'fetch', () => {
    throw new Error('unexpected request');
  });
  const texts: string[] = [];
  const local: Encoder = {
    encode: async (inputs) => {
      texts.push(...inputs);
      return inputs.map(() => vector);
    }
  };
  const media: Media[] = [
    {
      id: 9999991,
      title: 'Film',
      overview: 'An unusual mystery.',
      genre_ids: [9648]
    },
    { id: 9999991, name: 'Show', overview: 'A new TV show.', genre_ids: [35] }
  ];
  const picks = await discoverStories(local, signal, 'something funny', {
    media
  });
  assert.deepEqual(
    picks.map(({ item }) => mediaKey(item)),
    ['tv:9999991', 'movie:9999991']
  );
  assert.ok(texts.includes('An unusual mystery.'));
  assert.equal(fetched.mock.callCount(), 0);
  assert.deepEqual(
    await discoverStories(local, signal, 'nothing', { media: [] }),
    []
  );
});

const episodes: Episode[] = [
  'A train arrives. Joe finds the map.',
  'They set off.',
  'The next town.',
  'The last secret.'
].map((overview, i) => ({
  id: 100 + i,
  season_number: 1,
  episode_number: i + 1,
  name: 'Episode ' + (i + 1),
  overview
}));
const seen = {
  s1e1: { watched: true, episodeId: 100 },
  s1e2: { watched: true },
  s1e4: { watched: true }
};
test('watch gaps, wrong seasons, stale IDs and missing episode one stop the recap', () => {
  const run = watchedRun(episodes, 1, seen);
  assert.deepEqual(run, episodes.slice(0, 2));
  assert.deepEqual(watchedRun(episodes, 2, seen), []);
  assert.deepEqual(watchedRun(episodes.slice(1), 1, seen), []);
  assert.deepEqual(
    watchedRun(episodes, 1, {
      ...seen,
      s1e1: { watched: true, episodeId: 104 }
    }),
    []
  );
  assert.deepEqual(
    watchedRun(episodes, 1, { ...seen, s1e2: { watched: false } }),
    episodes.slice(0, 1)
  );
});

test('the selected cutoff is applied before encoding or selecting topic evidence', async () => {
  const inputs: string[] = [];
  const local: Encoder = {
    encode: async (texts) => {
      inputs.push(...texts);
      return texts.map((text) =>
        Float32Array.from(text.includes('Joe') ? [1, 0] : [0, 1])
      );
    }
  };
  const watched = watchedRun(episodes, 1, seen);
  assert.deepEqual(await recap(local, signal, watched, 3, ''), []);
  assert.equal(inputs.length, 0);
  const result = await recap(local, signal, watched, 1, 'Joe');
  assert.deepEqual(inputs, ['A train arrives.', 'Joe finds the map.', 'Joe']);
  assert.equal(result.length, 1);
  assert.equal(result[0].text, 'Joe finds the map.');
  assert.equal(result[0].episode.id, 100);
  const all = await recap(local, signal, watched, 2, '');
  assert.deepEqual(
    all.map((row) => row.episode.id),
    [100, 101]
  );
  assert.ok(all.every((row) => row.episode.overview.includes(row.text)));
  assert.ok(
    !inputs.includes('The next town.') && !inputs.includes('The last secret.')
  );
});

const filters = { provider: 8, region: 'MA', genre: 53, minutes: 119 };
test('streaming requests distinguish exclusive and inclusive time bounds', () => {
  assert.deepEqual(
    parseStream('A thriller on Netflix in Morocco under two hours'),
    filters
  );
  assert.deepEqual(
    parseStream('UK sci-fi on Disney+ up to 1 hour 30 minutes'),
    { provider: 337, region: 'GB', genre: 878, minutes: 90 }
  );
  assert.deepEqual(
    parseStream('Prime Video comedy in Canada under 90 minutes'),
    { provider: 9, region: 'CA', genre: 35, minutes: 89 }
  );
  assert.deepEqual(parseStream('a story about a missing train'), {});
});
const offers = {
  flatrate: [{ provider_id: 8 }],
  link: 'https://example.test/watch'
};
const valid: VerifiedMovie = {
  id: 27205,
  runtime: 97,
  genres: [{ id: 53 }],
  'watch/providers': { results: { MA: offers } }
};
test('exclude mismatched region, provider, genre, runtime and paid-only offers', () => {
  assert.deepEqual(validateStream(valid, filters), {
    runtime: 97,
    offer: 'Subscription',
    link: offers.link
  });
  for (const invalid of [
    { region: 'GB' },
    { provider: 9 },
    { minutes: 96 },
    { genre: 35 }
  ])
    assert.equal(validateStream(valid, { ...filters, ...invalid }), undefined);
  for (const runtime of [0, 120, undefined])
    assert.equal(validateStream({ ...valid, runtime }, filters), undefined);
  for (const kind of ['rent', 'buy', 'ads', 'free']) {
    const movie = {
      ...valid,
      'watch/providers': { results: { MA: { [kind]: offers.flatrate } } }
    };
    assert.equal(
      !!validateStream(movie, filters),
      ['ads', 'free'].includes(kind)
    );
  }
});

test('live streaming verifies each movie with structured requests and omits failed checks', async (t) => {
  const calls: string[] = [];
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    calls.push(url);
    if (url.includes('discover/'))
      return response({
        results: [27205, 550, 162].map((id) => catalog.get('movie:' + id)!.item)
      });
    if (url.includes('/movie/550?')) return new Response(null, { status: 503 });
    return response(valid); // deliberately return a different ID for 162
  });
  const picks = await findStreaming(
    encoder,
    signal,
    'hidden clue about a spy',
    filters
  );
  assert.deepEqual(
    picks.map((pick) => pick.item.id),
    [27205]
  );
  assert.equal(calls.length, 4);
  assert.ok(calls.every((url) => !url.includes('hidden')));
  const params = new URL(calls[0], 'http://localhost').searchParams;
  assert.equal(params.get('with_runtime.lte'), '119');
  assert.equal(params.get('watch_region'), 'MA');
  assert.equal(params.get('with_watch_providers'), '8');
  assert.equal(params.get('with_genres'), '53');
  assert.equal(
    params.get('with_watch_monetization_types'),
    'flatrate|free|ads'
  );
});
