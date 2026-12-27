import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  compareEndpoints,
  compareMovies,
  rankMix,
  readIndex,
  searchStories,
  searchTitles,
  type MixFilm
} from '../src/lib/movie-mix.ts';

const data = JSON.parse(
  readFileSync(new URL('../static/movie-mix-v1.json', import.meta.url), 'utf8')
);
const index = readIndex(data);
const get = (id: number) => index.movies.find((movie) => movie.id === id)!;
const first = get(546554),
  second = get(505026);

test('Movie Mix decodes one unit embedding per title and keeps vectors out of library records', () => {
  assert.equal(index.vectors.size, index.movies.length);
  for (const movie of index.movies) {
    const vector = index.vectors.get(movie.id)!;
    assert.equal(vector.length, 384);
    assert.ok(Math.abs(Math.hypot(...vector) - 1) < 1e-6);
    assert.ok(!('vector' in movie));
    assert.ok(
      movie.overview &&
        movie.release_date &&
        movie.poster_path &&
        movie.backdrop_path
    );
    assert.ok(Number.isFinite(movie.vote_average));
  }
});

test('invalid vectors and incomplete catalogs fail before ranking', () => {
  assert.throws(() => readIndex({ ...data, revision: 'mismatched model' }));
  const sample = {
    ...data,
    movies: data.movies.slice(0, 3),
    vectors: data.vectors.slice(0, 3)
  };
  assert.throws(() => readIndex({ ...sample, version: 2 }));
  assert.throws(() => readIndex({ ...sample, vectors: [] }));
  assert.throws(() => readIndex({ ...sample, movies: [first, first, second] }));
  for (const bad of ['?', btoa('short'), btoa('\0'.repeat(384))]) {
    assert.throws(() =>
      readIndex({ ...sample, vectors: [bad, ...sample.vectors.slice(1)] })
    );
  }
});

test('story queries use cosine distance in the same space as the indexed plots', () => {
  const vector = index.vectors.get(first.id)!;
  assert.equal(
    searchStories(
      index,
      vector.map((x) => x * 7)
    )[0],
    first
  );
  assert.throws(() => searchStories(index, new Float32Array(384)));
  assert.throws(() => searchStories(index, new Float32Array(10)));
  assert.throws(() =>
    searchStories(
      index,
      vector.map(() => NaN)
    )
  );
});

test('the two single-film explanations reproduce the actual slider endpoints', () => {
  for (const method of ['plot', 'genre'] as const) {
    const pool = compareMovies(index, first, second, method);
    const selected = rankMix(pool, 50)[0].movie;
    const rows = compareEndpoints(pool, selected);
    assert.deepEqual(
      rows.map((row) => row.balance),
      [0, 100]
    );
    for (const row of rows) {
      const ranking = rankMix(pool, row.balance);
      assert.equal(row.top, ranking[0].movie);
      assert.equal(ranking[row.position - 1].movie, selected);
    }
  }
});

test('plot similarity uses signed bytes, cosine normalization and no genre input', () => {
  const encode = (a: number, b: number) =>
    Buffer.from(Int8Array.of(a, b, ...Array(382).fill(0))).toString('base64');
  const movies = [first, second, get(392044)].map((m) => ({
    ...m,
    genre_ids: [18]
  }));
  const toy = readIndex({
    ...data,
    movies,
    vectors: [encode(-4, 0), encode(0, 1), encode(3, 4)]
  });
  const [plot] = compareMovies(toy, movies[0], movies[1], 'plot');
  assert.ok(Math.abs(plot.left + 0.6) < 1e-6);
  assert.ok(Math.abs(plot.right - 0.8) < 1e-6);
  const [genre] = compareMovies(toy, movies[0], movies[1], 'genre');
  assert.equal(genre.left, 1);
  assert.equal(genre.right, 1);
});

test('balance rewards matching both plots and recovers either seed at the ends', () => {
  const inputs = [
    { movie: first, left: 1, right: 0.1 },
    { movie: second, left: 0.1, right: 1 },
    { movie: get(392044), left: 0.5, right: 0.5 }
  ];
  assert.equal(rankMix(inputs, 0)[0].movie, first);
  assert.equal(rankMix(inputs, 100)[0].movie, second);
  assert.equal(rankMix(inputs, 50)[0].movie.id, 392044);
  for (const invalid of [-1, 101, NaN])
    assert.throws(() => rankMix(inputs, invalid));
});

test('swapping choices and mirroring the slider preserves ranking, excluding both sources', () => {
  assert.throws(() => compareMovies(index, first, first, 'plot'));
  for (const method of ['plot', 'genre'] as const) {
    const normal = rankMix(compareMovies(index, first, second, method), 31);
    const reverse = rankMix(compareMovies(index, second, first, method), 69);
    assert.equal(normal.length, index.movies.length - 2);
    assert.ok(normal.every((r) => r.movie !== first && r.movie !== second));
    assert.deepEqual(
      normal.map((r) => r.movie.id),
      reverse.map((r) => r.movie.id)
    );
  }
});

test('the film picker ignores case, punctuation and accents', () => {
  const films: MixFilm[] = [
    { ...first, title: 'Amélie' },
    { ...second, title: 'WALL·E' }
  ];
  assert.deepEqual(searchTitles(films, 'amelie'), [films[0]]);
  assert.deepEqual(searchTitles(films, 'wall-e'), [films[1]]);
  assert.deepEqual(searchTitles(films, 'unlisted'), []);
  assert.equal(searchTitles(index.movies, 'her')[0].title, 'Her');
});

test('the starter mix finds Murder on the Orient Express in the top ten by plot', () => {
  const ranking = rankMix(compareMovies(index, first, second, 'plot'), 50);
  assert.ok(ranking.slice(0, 10).some((result) => result.movie.id === 392044));
});
