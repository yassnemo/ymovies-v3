import assert from 'node:assert/strict';
import test from 'node:test';
import {
  browseCatalog,
  detailCatalog,
  homeCatalog,
  searchCatalog,
  tmdb
} from '../src/server/catalog';

test('homepage starts independent lists together and waits only for the first logo', async (t) => {
  const requests: string[] = [];
  let release!: () => void;
  const wait = new Promise<void>((resolve) => {
    release = resolve;
  });
  t.mock.method(tmdb, 'getPublicResource', async (path: string) => {
    requests.push(path);
    if (path.endsWith('/images')) throw new Error('logo unavailable');
    await wait;
    if (path === '/trending/movie/day') throw new Error('movies unavailable');
    return {
      data: {
        results: [1, 2, 3].map((id) => ({
          id,
          name: `Title ${id}`,
          media_type: 'tv'
        }))
      }
    };
  });

  const pending = homeCatalog();
  assert.equal(requests.length, 7);
  assert.ok(requests.includes('/trending/all/day'));
  release();
  const home = await pending;
  assert.deepEqual(
    requests.filter((path) => path.endsWith('/images')),
    ['/tv/1/images']
  );
  assert.equal(home.sections.length, 5);
  assert.equal(home.featured.length, 3);
  assert.equal(home.featured[0].name, 'Title 1');
  assert.equal(home.featured[0].rank, 1);
});

test('filtered browse stays within Upcoming and applies pagination to matching titles', async (t) => {
  const requests = t.mock.method(
    tmdb,
    'getPublicResource',
    async (_path: string, { page }: { page: string }) => ({
      data: {
        results:
          page === '1'
            ? [
                {
                  id: 1,
                  title: 'Other genre',
                  genre_ids: [28],
                  release_date: '2026-12-06'
                }
              ]
            : [
                {
                  id: 2,
                  title: 'Upcoming comedy',
                  genre_ids: [35],
                  release_date: '2026-12-05'
                }
              ],
        total_pages: 2,
        total_results: 2
      }
    })
  );
  const unfiltered = await browseCatalog(
    'movie',
    new URL(
      'https://ymovies.example/movies?category=upcoming&genre=&year=&sort='
    )
  );
  assert.equal(unfiltered.category, 'upcoming');
  assert.deepEqual(
    requests.mock.calls.map((call) => call.arguments),
    [['/movie/upcoming', { page: '1' }]]
  );
  requests.mock.resetCalls();
  const filtered = await browseCatalog(
    'movie',
    new URL(
      'https://ymovies.example/movies?category=upcoming&genre=35&sort=primary_release_date.desc&page=2'
    )
  );
  assert.deepEqual(
    requests.mock.calls.map((call) => call.arguments),
    [
      ['/movie/upcoming', { page: '1' }],
      ['/movie/upcoming', { page: '2' }]
    ]
  );
  assert.deepEqual(
    filtered.items.map(({ id }) => id),
    [2]
  );
  assert.equal(filtered.page, 1);
  assert.equal(filtered.totalPages, 1);
});

test('mixed search maps Action and Sci-Fi to TV genres and builds pages after filtering', async (t) => {
  const requests = t.mock.method(
    tmdb,
    'getPublicResource',
    async (path: string, { page }: { page: string }) => ({
      data: {
        results: Array.from({ length: 20 }, (_, index) => ({
          id: (Number(page) - 1) * 20 + index + 1,
          genre_ids: path.endsWith('/tv') ? [10759, 10765] : [28, 878],
          vote_average: page === '1' ? 7 : 9,
          popularity: 20 - index
        })),
        total_pages: 2,
        total_results: 40
      }
    })
  );
  const action = await searchCatalog(
    new URL('https://ymovies.example/search?q=game&genre=28&rating=8&page=1')
  );
  assert.equal(requests.mock.calls.length, 4);
  assert.equal(action.totalResults, 40);
  assert.equal(action.totalPages, 2);
  assert.deepEqual(
    new Set(action.items.map(({ media_type }) => media_type)),
    new Set(['movie', 'tv'])
  );
  assert.ok(action.items.every(({ id }) => id > 20));
  const sciFi = await searchCatalog(
    new URL('https://ymovies.example/search?q=game&genre=878&rating=8&page=2')
  );
  assert.equal(sciFi.totalResults, 40);
  assert.deepEqual(
    new Set(sciFi.items.map(({ media_type }) => media_type)),
    new Set(['movie', 'tv'])
  );
  const noMatches = await searchCatalog(
    new URL('https://ymovies.example/search?q=game&rating=10')
  );
  assert.equal(noMatches.totalPages, 0);
  assert.equal(noMatches.totalResults, 0);
  assert.equal(noMatches.unavailable, false);
});

test('blank search requests only the selected trending lists and keeps partial results', async (t) => {
  const requests: string[] = [];
  t.mock.method(tmdb, 'getPublicResource', async (path: string) => {
    requests.push(path);
    if (path === '/trending/movie/day') throw new Error('movies unavailable');
    return { data: { results: [{ id: 1, name: 'Series' }] } };
  });

  const pending = searchCatalog(new URL('https://ymovies.example/search'));
  assert.deepEqual(requests, ['/trending/movie/day', '/trending/tv/day']);
  const mixed = await pending;
  assert.equal(mixed.unavailable, false);
  assert.deepEqual(
    mixed.sections.map(({ title }) => title),
    ['Trending Series']
  );
  requests.length = 0;
  const movies = await searchCatalog(
    new URL('https://ymovies.example/search?type=movie')
  );
  assert.deepEqual(requests, ['/trending/movie/day']);
  assert.equal(movies.unavailable, true);
});

test('detail hydration keeps SEO metadata, trailer, visible credits, and one related rail', async (t) => {
  const cast = Array.from({ length: 30 }, (_, id) => ({
    id,
    name: `Cast ${id}`,
    character: 'Role',
    popularity: 100
  }));
  const crew = Array.from({ length: 8 }, (_, id) => ({
    id,
    name: `Writer ${id}`,
    job: 'Screenplay'
  }));
  const request = t.mock.method(tmdb, 'getPublicResource', async () => ({
    data: {
      id: 1,
      name: 'Example Show',
      vote_count: 120,
      overview: 'Summary',
      credits: {
        cast,
        crew: [...crew, { id: 90, name: 'Director', job: 'Director' }]
      },
      seasons: [
        {
          season_number: 1,
          name: 'Season 1',
          episode_count: 10,
          overview: 'Extra data'
        }
      ],
      videos: {
        results: [
          {
            id: '1',
            name: 'Trailer',
            type: 'Trailer',
            site: 'YouTube',
            key: 'abc-123'
          },
          { site: 'Vimeo', key: '2' }
        ]
      },
      reviews: { results: [{ content: 'Review' }] },
      similar: { results: [{ id: 2, name: 'Similar Show' }] },
      recommendations: {
        results: [{ id: 3, name: 'Recommended Show', popularity: 100 }]
      }
    }
  }));

  const { item } = await detailCatalog('tv', '1');
  assert.deepEqual(request.mock.calls[0].arguments, [
    '/tv/1',
    { append_to_response: 'credits,videos,similar,recommendations' }
  ]);
  assert.equal(item.vote_count, 120);
  assert.equal(item.overview, 'Summary');
  assert.equal(item.credits.cast.length, 20);
  assert.equal(item.credits.crew.length, 8);
  assert.deepEqual(item.directors, ['Director']);
  assert.deepEqual(item.seasons, [
    { season_number: 1, name: 'Season 1', episode_count: 10 }
  ]);
  assert.deepEqual(
    item.videos.results.map(({ key }) => key),
    ['abc-123']
  );
  assert.deepEqual(
    item.related.map(({ id, media_type }) => [id, media_type]),
    [[3, 'tv']]
  );
  assert.doesNotMatch(JSON.stringify(item), /popularity|similar|reviews/);
});
