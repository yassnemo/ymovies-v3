export const mixRevision = '751bff37182d3f1213fa05d7196b954e230abad9';

export interface MixFilm {
  id: number;
  title: string;
  release_date: string;
  overview: string;
  poster_path: string;
  backdrop_path: string;
  genre_ids: number[];
  vote_average: number;
}

export interface MixIndex {
  movies: MixFilm[];
  vectors: Map<number, Float32Array>;
}

export type MixMethod = 'plot' | 'genre';
export interface Candidate {
  movie: MixFilm;
  left: number;
  right: number;
}

export function decodeEmbedding(encoded: string) {
  const bytes = atob(encoded);
  if (bytes.length !== 384) throw new Error('Wrong embedding size');
  const vector = new Float32Array(bytes.length);
  let squares = 0;
  for (let i = 0; i < bytes.length; i++) {
    const byte = bytes.charCodeAt(i);
    const value = byte < 128 ? byte : byte - 256;
    vector[i] = value;
    squares += value * value;
  }
  if (!squares) throw new Error('Empty embedding');
  const norm = Math.sqrt(squares);
  for (let i = 0; i < vector.length; i++) vector[i] /= norm;
  return vector;
}

export function readIndex(data: {
  version: number;
  dimensions: number;
  revision: string;
  movies: MixFilm[];
  vectors: string[];
}): MixIndex {
  const { movies, vectors } = data;
  if (
    data.version !== 1 ||
    data.revision !== mixRevision ||
    data.dimensions !== 384 ||
    movies.length < 3 ||
    movies.length !== vectors.length
  )
    throw new Error('Invalid Movie Mix index');
  const byId = new Map<number, Float32Array>();
  for (const [i, movie] of movies.entries()) {
    if (
      !Number.isSafeInteger(movie.id) ||
      byId.has(movie.id) ||
      !movie.title ||
      !movie.genre_ids.length
    )
      throw new Error('Invalid Movie Mix entry');
    byId.set(movie.id, decodeEmbedding(vectors[i]));
  }
  return { movies, vectors: byId };
}

function similarity(index: MixIndex, seed: MixFilm, method: MixMethod) {
  if (method === 'genre') {
    const tags = new Set(seed.genre_ids);
    return (movie: MixFilm) => {
      let overlap = 0;
      for (const tag of movie.genre_ids) if (tags.has(tag)) overlap++;
      return overlap / (tags.size + movie.genre_ids.length - overlap);
    };
  }
  // Both vectors are unit length, so the dot product is cosine similarity.
  return cosine(index, index.vectors.get(seed.id)!);
}

function cosine(index: MixIndex, source: Float32Array) {
  return (movie: MixFilm) => {
    const other = index.vectors.get(movie.id)!;
    let dot = 0;
    for (let i = 0; i < source.length; i++) dot += source[i] * other[i];
    return dot;
  };
}

export function searchStories(index: MixIndex, vector: Float32Array) {
  const norm = Math.hypot(...vector);
  if (vector.length !== 384 || !Number.isFinite(norm) || !norm)
    throw new Error('Invalid query vector');
  const score = cosine(
    index,
    vector.map((value) => value / norm)
  );
  return index.movies
    .map((movie) => ({ movie, score: score(movie) }))
    .sort((x, y) => y.score - x.score || x.movie.id - y.movie.id)
    .map((x) => x.movie);
}

// Reuse both sets of similarities for the entire slider gesture.
export function compareMovies(
  index: MixIndex,
  first: MixFilm,
  second: MixFilm,
  method: MixMethod
) {
  if (
    first.id === second.id ||
    !index.vectors.has(first.id) ||
    !index.vectors.has(second.id)
  )
    throw new Error('Choose two different indexed movies');
  const left = similarity(index, first, method);
  const right = similarity(index, second, method);
  return index.movies
    .filter((movie) => movie.id !== first.id && movie.id !== second.id)
    .map((movie) => ({ movie, left: left(movie), right: right(movie) }));
}

export function rankMix(candidates: Candidate[], balance: number) {
  if (!Number.isFinite(balance) || balance < 0 || balance > 100)
    throw new RangeError('Invalid balance');
  const a = 100 - balance,
    b = balance;
  // At 50/50 lean toward films that fit both stories. At either end this
  // reduces to the similarity of the selected film alone.
  const penalty = (a * b) / 10000;
  return candidates
    .map((candidate) => {
      const { left, right } = candidate;
      const score =
        (a * left + b * right) / 100 - penalty * Math.abs(left - right);
      return { ...candidate, score };
    })
    .sort((x, y) => y.score - x.score || x.movie.id - y.movie.id);
}

// Use the same candidate pool and tie break for the two "what if" views.
export function compareEndpoints(candidates: Candidate[], selected: MixFilm) {
  return [0, 100].map((balance) => {
    const ranking = rankMix(candidates, balance);
    return {
      balance,
      top: ranking[0].movie,
      position:
        ranking.findIndex((result) => result.movie.id === selected.id) + 1
    };
  });
}

export function searchTitles(movies: MixFilm[], query: string) {
  const normalize = (text: string) =>
    text
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, '');
  const needle = normalize(query);
  if (!needle) return movies;
  const exact: MixFilm[] = [],
    prefix: MixFilm[] = [],
    partial: MixFilm[] = [];
  for (const movie of movies) {
    const title = normalize(movie.title);
    if (title === needle) exact.push(movie);
    else if (title.startsWith(needle)) prefix.push(movie);
    else if (title.includes(needle)) partial.push(movie);
  }
  return [...exact, ...prefix, ...partial];
}
