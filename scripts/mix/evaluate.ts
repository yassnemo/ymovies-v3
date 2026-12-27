import { readFileSync } from 'node:fs';
import {
  compareMovies,
  rankMix,
  readIndex,
  type MixFilm
} from '../../src/lib/movie-mix.ts';

const index = readIndex(
  JSON.parse(
    readFileSync(
      new URL('../../static/movie-mix-v1.json', import.meta.url),
      'utf8'
    )
  )
);
// Each hand-labelled trio yields three queries. Every film gets one turn as
// the target. Keep the set fixed across methods and show every result.
const themes: Record<string, number[]> = {
  'Stranded in space': [157336, 286217, 49047],
  'First contact on Earth': [329865, 602, 17654],
  'Reliving a day': [137, 137113, 440021],
  'Young rebels in a dystopia': [70160, 198663, 157350],
  'Pursuit of a serial killer': [807, 1949, 146233],
  'Dangerous stage magic': [1124, 75656, 1491],
  'Ambitious musicians': [244786, 313369, 332562],
  'Lives of scientists and mathematicians': [205596, 453, 266856],
  'WWII front lines': [374720, 857, 324786],
  'Surviving the Holocaust': [424, 637, 423],
  'Artificial people': [152601, 264660, 78],
  'Time travel to change history': [218, 59967, 63],
  'Surviving an outbreak': [72190, 396535, 170],
  'A crew plans a heist': [161, 9654, 949],
  'Espionage under pressure': [2501, 954, 36557],
  'Lone vigilantes': [245891, 8681, 156022],
  'Detectives solving a whodunit': [546554, 392044, 505026],
  'Constructed realities': [603, 37165, 1635],
  'Alienation and urban violence': [475557, 103, 550],
  'Memory and identity': [77, 38, 11324]
};

// Use the same plots for a vocabulary-only comparison. Compute inverse
// document frequencies on the searchable collection without theme labels.
type SparseVector = Map<string, number>;
const counts: SparseVector = new Map();
const texts = new Map<MixFilm, SparseVector>();
for (const movie of index.movies) {
  const words: SparseVector = new Map();
  for (const word of movie.overview.toLowerCase().match(/[\p{L}\p{N}]{2,}/gu) ??
    [])
    words.set(word, (words.get(word) ?? 0) + 1);
  for (const word of words.keys())
    counts.set(word, (counts.get(word) ?? 0) + 1);
  texts.set(movie, words);
}
for (const words of texts.values()) {
  let norm = 0;
  for (const [word, frequency] of words) {
    const weight =
      frequency * (1 + Math.log((1 + texts.size) / (1 + counts.get(word)!)));
    norm += weight * weight;
    words.set(word, weight);
  }
  for (const [word, weight] of words) words.set(word, weight / Math.sqrt(norm));
}
function lexicalMatch(a: MixFilm, b: MixFilm) {
  let dot = 0;
  const other = texts.get(b)!;
  for (const [word, weight] of texts.get(a)!)
    dot += weight * (other.get(word) ?? 0);
  return dot;
}

const methods = ['plot', 'genre', 'tfidf'] as const;
const results = {
  plot: [] as number[],
  genre: [] as number[],
  tfidf: [] as number[]
};
for (const [theme, ids] of Object.entries(themes)) {
  const movies = ids.map((id) => index.movies.find((m) => m.id === id)!);
  if (movies.some((movie) => !movie))
    throw new Error('Missing benchmark movie in ' + theme);
  console.log('\n' + theme);
  for (const target of movies) {
    const [a, b] = movies.filter((m) => m !== target);
    for (const method of methods) {
      const candidates =
        method === 'tfidf'
          ? index.movies
              .filter((m) => m !== a && m !== b)
              .map((movie) => ({
                movie,
                left: lexicalMatch(a, movie),
                right: lexicalMatch(b, movie)
              }))
          : compareMovies(index, a, b, method);
      const ranking = rankMix(candidates, 50);
      const rank = ranking.findIndex((result) => result.movie === target) + 1;
      if (!rank) throw new Error('Target missing');
      results[method].push(rank);
    }
    console.log(
      target.title,
      '— plot',
      results.plot.at(-1),
      'genre',
      results.genre.at(-1),
      'tfidf',
      results.tfidf.at(-1)
    );
  }
}
console.log('\nCandidates per query', index.movies.length - 2);
for (const method of methods) {
  const ranks = results[method];
  console.log(
    method,
    'queries',
    ranks.length,
    'hits@10',
    ranks.filter((r) => r <= 10).length,
    'MRR',
    (ranks.reduce((sum, r) => sum + 1 / r, 0) / ranks.length).toFixed(3)
  );
}
