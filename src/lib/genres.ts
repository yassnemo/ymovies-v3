export const movieGenres = [
  [28, 'Action'],
  [12, 'Adventure'],
  [16, 'Animation'],
  [35, 'Comedy'],
  [80, 'Crime'],
  [99, 'Documentary'],
  [18, 'Drama'],
  [10751, 'Family'],
  [14, 'Fantasy'],
  [36, 'History'],
  [27, 'Horror'],
  [10402, 'Music'],
  [9648, 'Mystery'],
  [10749, 'Romance'],
  [878, 'Sci-Fi'],
  [53, 'Thriller'],
  [10752, 'War'],
  [37, 'Western']
] as const;
export const tvGenres = [
  [10759, 'Action & Adventure'],
  [16, 'Animation'],
  [35, 'Comedy'],
  [80, 'Crime'],
  [99, 'Documentary'],
  [18, 'Drama'],
  [10751, 'Family'],
  [10762, 'Kids'],
  [9648, 'Mystery'],
  [10763, 'News'],
  [10764, 'Reality'],
  [10765, 'Sci-Fi & Fantasy'],
  [10766, 'Soap'],
  [10767, 'Talk'],
  [10768, 'War & Politics'],
  [37, 'Western']
] as const;

const tvGenreEquivalents = new Map([
  [10759, [28, 12]],
  [10765, [878, 14]],
  [10768, [10752]]
]);
const mixedGenreLabels: Record<number, string> = {
  28: 'Action (TV: Action & Adventure)',
  12: 'Adventure (TV: Action & Adventure)',
  14: 'Fantasy (TV: Sci-Fi & Fantasy)',
  878: 'Sci-Fi (TV: Sci-Fi & Fantasy)',
  10752: 'War (TV: War & Politics)'
};

export const mixedSearchGenres = [
  ...movieGenres.map(
    ([id, name]) => [id, mixedGenreLabels[id] || name] as const
  ),
  ...tvGenres.filter(
    ([id]) => !movieGenres.some(([movieId]) => Number(id) === movieId)
  )
];

export function searchGenreIds(type: 'movie' | 'tv', id: number): number[] {
  const genres = type === 'movie' ? movieGenres : tvGenres;
  if (genres.some(([genre]) => genre === id)) return [id];
  if (type === 'movie') return tvGenreEquivalents.get(id) || [];
  const tvGenre = [...tvGenreEquivalents].find(([, movies]) =>
    movies.includes(id)
  );
  return tvGenre ? [tvGenre[0]] : [];
}
export const genreSlug = (name: string) =>
  name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
export const genreHref = (type: string, name: string) =>
  `/genre/${type}/${genreSlug(name)}`;

export function findGenre(type: string, slug: string) {
  const genres = type === 'tv' ? tvGenres : movieGenres;
  const aliases: Record<string, number> = {
    scifi: type === 'tv' ? 10765 : 878,
    anime: 16,
    action: type === 'tv' ? 10759 : 28,
    war: type === 'tv' ? 10768 : 10752
  };
  return genres.find(
    ([id, name]) =>
      String(id) === slug || genreSlug(name) === slug || id === aliases[slug]
  );
}
