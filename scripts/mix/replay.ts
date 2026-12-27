import { readFileSync } from 'node:fs';
import { readIndex, compareMovies, rankMix } from '../../src/lib/movie-mix.ts';

// Export an exact replay of the default pair for a static case study. Each
// slider position uses the complete catalog. Only changes in winner are saved.
const index = readIndex(
  JSON.parse(
    readFileSync(
      new URL('../../static/movie-mix-v1.json', import.meta.url),
      'utf8'
    )
  )
);
const sources = [546554, 505026].map((id) =>
  index.movies.find((movie) => movie.id === id)!
);
function transitions(method: 'plot' | 'genre') {
  const candidates = compareMovies(index, sources[0], sources[1], method);
  const changes: { from: number; id: number; title: string; year: string }[] =
    [];
  for (let balance = 0; balance <= 100; balance++) {
    const { movie } = rankMix(candidates, balance)[0];
    if (movie.id !== changes.at(-1)?.id)
      changes.push({
        from: balance,
        id: movie.id,
        title: movie.title,
        year: movie.release_date.slice(0, 4)
      });
  }
  return changes;
}
console.log(
  JSON.stringify(
    {
      sources: sources.map((film) => film.title),
      plot: transitions('plot'),
      genre: transitions('genre')
    },
    null,
    2
  )
);
