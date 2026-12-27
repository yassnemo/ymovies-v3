import { pipeline } from '@huggingface/transformers';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const root = new URL('../../', import.meta.url);
const cache = new URL('.temp/mix/', root);
const extra = process.argv.includes('--stories');
const mix = new URL('static/movie-mix-v1.json', root);
const target = extra ? new URL('static/story-catalog-v1.json', root) : mix;
const model = 'Xenova/all-MiniLM-L6-v2';
const revision = '751bff37182d3f1213fa05d7196b954e230abad9';
const dimensions = 384;

async function discover(page, endpoint = 'discover/movie') {
  const key = process.env.TMDB_API_KEY || process.env.TMDB_BEARER_TOKEN;
  if (!key)
    throw new Error('Set the server TMDB key before refreshing the catalog.');
  const url = new URL('https://api.themoviedb.org/3/' + endpoint);
  url.search = new URLSearchParams({
    language: 'en-US',
    include_adult: 'false',
    ...(endpoint.startsWith('discover/') ? { sort_by: 'vote_count.desc' } : {}),
    page: String(page)
  });
  const headers = {};
  if (key.startsWith('ey')) headers.Authorization = 'Bearer ' + key;
  else url.searchParams.set('api_key', key);
  for (let attempt = 1; attempt <= 4; attempt++) {
    const response = await fetch(url, {
      headers,
      signal: AbortSignal.timeout(15000)
    }).catch(() => null);
    if (response?.ok) return (await response.json()).results;
    if (attempt === 4 || [401, 403].includes(response?.status))
      throw new Error(
        'TMDB ' +
          endpoint +
          ' page ' +
          page +
          ' failed (' +
          (response?.status ?? 'connection') +
          ')'
      );
    await delay(1000 * Number(response?.headers.get('retry-after') || attempt));
  }
}

// Keep the original movie benchmark stable. The extra file only ships the
// titles missing from Movie Mix and keys films and series separately.
async function storyCatalog() {
  const existing = JSON.parse(await readFile(mix, 'utf8'));
  const films = new Set(existing.movies.map((movie) => movie.id));
  const titles = new Map();
  for (const type of ['movie', 'tv']) {
    const pages = [
      ['trending/' + type + '/day', 6],
      ['trending/' + type + '/week', 6],
      [type + '/popular', 10],
      [type + '/top_rated', 10],
      ...(type === 'movie'
        ? [
            ['movie/now_playing', 5],
            ['movie/upcoming', 4]
          ]
        : [['discover/tv', 24]])
    ];
    for (const [endpoint, count] of pages) {
      for (let page = 1; page <= count; page++) {
        for (const item of await discover(page, endpoint)) {
          const {
            id,
            title,
            name,
            release_date,
            first_air_date,
            overview,
            poster_path,
            backdrop_path,
            genre_ids,
            vote_average
          } = item;
          if (
            item.adult ||
            !overview?.trim() ||
            !poster_path ||
            !(title || name) ||
            (type === 'movie' && films.has(id))
          )
            continue;
          titles.set(type + ':' + id, {
            id,
            media_type: type,
            title,
            name,
            release_date,
            first_air_date,
            overview,
            poster_path,
            backdrop_path,
            genre_ids,
            vote_average
          });
        }
        await delay(170);
      }
      console.log(endpoint, titles.size);
    }
  }
  if (titles.size < 500) throw new Error('Incomplete story catalog');
  return [...titles.values()];
}

async function catalog() {
  if (!process.argv.includes('--refresh')) {
    try {
      return JSON.parse(await readFile(target, 'utf8')).movies;
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }
  if (extra) return storyCatalog();
  const movies = new Map();
  for (let page = 1; page <= 75; page++) {
    for (const {
      id,
      title,
      release_date,
      overview,
      genre_ids,
      poster_path,
      backdrop_path,
      vote_average,
      adult
    } of await discover(page)) {
      if (
        adult ||
        !title ||
        !release_date ||
        !overview?.trim() ||
        !genre_ids?.length ||
        !poster_path ||
        !backdrop_path
      )
        continue;
      movies.set(id, {
        id,
        title,
        release_date,
        overview,
        genre_ids,
        poster_path,
        backdrop_path,
        vote_average
      });
    }
    if (page % 15 === 0) console.log('Collected', movies.size, 'movies');
    await delay(150);
  }
  const rows = [...movies.values()];
  if (rows.length < 1200) throw new Error('Incomplete catalog');
  return rows;
}

// Per-row scaling preserves each vector's direction. The browser renormalizes it.
function compress(vector) {
  const peak = Math.max(...vector.map(Math.abs));
  if (vector.length !== dimensions || !Number.isFinite(peak) || !peak)
    throw new Error('Invalid embedding');
  return Buffer.from(
    Int8Array.from(vector, (v) => Math.round((v * 127) / peak))
  ).toString('base64');
}

await mkdir(cache, { recursive: true });
const [movies, encode] = await Promise.all([
  catalog(),
  pipeline('feature-extraction', model, {
    revision,
    dtype: 'q8',
    cache_dir: fileURLToPath(cache),
    session_options: { intraOpNumThreads: 4, interOpNumThreads: 1 }
  })
]);
const vectors = [];
const batchSize = 16;
for (let i = 0; i < movies.length; i += batchSize) {
  const plots = movies.slice(i, i + batchSize).map((movie) => movie.overview);
  const output = await encode(plots, { pooling: 'mean', normalize: true });
  vectors.push(...output.tolist().map(compress));
  if (i % 160 === 0)
    console.log('Embedded', vectors.length, 'of', movies.length);
}
if (vectors.length !== movies.length) throw new Error('Incomplete embeddings');
await writeFile(
  target,
  JSON.stringify({ version: 1, model, revision, dimensions, movies, vectors }) +
    '\n'
);
console.log('Saved', movies.length, 'movie embeddings');
