import { error } from '@sveltejs/kit';
import { TMDBService, TMDBServiceError } from '../../server/services/tmdb';
import type {
  CatalogSection,
  Detail,
  Media,
  MediaType
} from '../lib/types/media';
import { mediaKey, mediaSummary } from '../lib/types/media';
import { findGenre, searchGenreIds } from '../lib/genres';

export const tmdb = new TMDBService(
  process.env.TMDB_API_KEY || process.env.TMDB_BEARER_TOKEN || ''
);
export const withType = (items: Media[], type: MediaType) =>
  items.map((item) => ({ ...item, media_type: type }));
export async function resource<T>(
  path: string,
  params: Record<string, string> = {}
) {
  return (await tmdb.getPublicResource<T>(path, params)).data;
}

interface CatalogResults {
  results: Media[];
  total_pages: number;
  total_results: number;
}

// Bound upstream work for interactive filters TMDB cannot apply to its list endpoints.
const scanLimit = 12;
const pageSize = 20;
async function scanCatalog(path: string, params: Record<string, string>) {
  const load = (page: number) =>
    resource<CatalogResults>(path, { ...params, page: String(page) });
  const first = await load(1);
  const count = Math.min(first.total_pages, scanLimit);
  const results = [...first.results];
  for (let start = 2; start <= count; start += 4) {
    const pages = Array.from(
      { length: Math.min(4, count - start + 1) },
      (_, offset) => load(start + offset)
    );
    for (const page of await Promise.all(pages)) results.push(...page.results);
  }
  return { results, limited: first.total_pages > scanLimit };
}

function compareMedia(sort: string) {
  const direction = sort.endsWith('.asc') ? 1 : -1;
  return (a: Media, b: Media) => {
    if (sort.includes('_date.'))
      return (
        direction *
        (a.release_date || a.first_air_date || '').localeCompare(
          b.release_date || b.first_air_date || ''
        )
      );
    if (sort.startsWith('vote_average'))
      return direction * ((a.vote_average || 0) - (b.vote_average || 0));
    return direction * ((a.popularity || 0) - (b.popularity || 0));
  };
}

function paginateMatches(items: Media[], requestedPage: number, sort: string) {
  const unique = Array.from(
    new Map(items.map((item) => [mediaKey(item), item])).values()
  );
  if (sort) unique.sort(compareMedia(sort));
  const totalPages = Math.ceil(unique.length / pageSize);
  const page = Math.min(requestedPage, totalPages || 1);
  return {
    page,
    items: unique.slice((page - 1) * pageSize, page * pageSize),
    totalPages,
    totalResults: unique.length
  };
}
type SectionDefinition = [
  title: string,
  path: string,
  type: MediaType,
  href: string
];

const trendingSections: SectionDefinition[] = [
  ['Trending Movies', '/trending/movie/day', 'movie', '/movies'],
  ['Trending Series', '/trending/tv/day', 'tv', '/tv']
];

async function catalogSections(
  definitions: SectionDefinition[]
): Promise<CatalogSection[]> {
  const results = await Promise.allSettled(
    definitions.map(async ([title, path, type, href]) => ({
      title,
      href,
      items: withType(
        (await resource<{ results: Media[] }>(path)).results,
        type
      )
    }))
  );
  return results.flatMap((result) =>
    result.status === 'fulfilled' ? [result.value] : []
  );
}

export async function homeCatalog() {
  const definitions: SectionDefinition[] = [
    ...trendingSections,
    ['Popular Movies', '/movie/popular', 'movie', '/movies?category=popular'],
    ['Popular Series', '/tv/popular', 'tv', '/tv?category=popular'],
    [
      'Top Rated Movies',
      '/movie/top_rated',
      'movie',
      '/movies?category=top_rated'
    ],
    ['Top Rated Series', '/tv/top_rated', 'tv', '/tv?category=top_rated']
  ];
  const [sections, mixed] = await Promise.all([
    catalogSections(definitions),
    resource<{ results: Media[] }>('/trending/all/day').catch(() => ({
      results: []
    }))
  ]);
  const ranked = mixed.results
    .filter((item) => item.media_type === 'movie' || item.media_type === 'tv')
    .slice(0, 10);
  const selected =
    sections.find((section) => section.items.length)?.items.slice(0, 7) || [];
  const [first, ...remaining] = selected;
  const featured = (first ? [await withHeroLogo(first), ...remaining] : []).map(
    (item) => ({
      ...item,
      rank:
        ranked.findIndex(
          (value) =>
            value.id === item.id && value.media_type === item.media_type
        ) + 1 || undefined
    })
  );
  return { sections, ranked, featured, unavailable: sections.length === 0 };
}
async function withHeroLogo(item: Media): Promise<Media> {
  try {
    const images = await resource<{
      logos: { file_path: string; iso_639_1: string | null }[];
    }>('/' + (item.media_type || 'movie') + '/' + item.id + '/images', {
      include_image_language: 'en,null'
    });
    const logo =
      images.logos.find((value) => value.iso_639_1 === 'en') || images.logos[0];
    return { ...item, logo_path: logo?.file_path || '' };
  } catch {
    return item;
  }
}
export async function browseCatalog(
  type: MediaType,
  url: URL,
  genreSlug?: string
) {
  const genre = genreSlug ? findGenre(type, genreSlug) : undefined;
  if (genreSlug && !genre) error(404, 'Genre not found');
  const pageValue = Number(url.searchParams.get('page') || 1);
  const page = Number.isInteger(pageValue)
    ? Math.max(1, Math.min(500, pageValue))
    : 1;
  const categories =
    type === 'movie'
      ? ['trending', 'popular', 'top_rated', 'upcoming', 'now_playing']
      : ['trending', 'popular', 'top_rated', 'airing_today', 'on_the_air'];
  const categoryValue = url.searchParams.get('category') || 'trending';
  const category = categories.includes(categoryValue)
    ? categoryValue
    : 'trending';
  const sortValue = url.searchParams.get('sort') || '';
  const sort = [
    'popularity.desc',
    'vote_average.desc',
    'primary_release_date.desc',
    'first_air_date.desc'
  ].includes(sortValue)
    ? sortValue
    : '';
  const params: Record<string, string> = { page: String(page) };
  const selectedGenre =
    findGenre(type, url.searchParams.get('genre') || '')?.[0] ||
    genre?.[0] ||
    0;
  const year = /^\d{4}$/.test(url.searchParams.get('year') || '')
    ? url.searchParams.get('year')!
    : '';
  let endpoint =
    category === 'trending' ? `/trending/${type}/week` : `/${type}/${category}`;
  const provider = /^\d+$/.test(url.searchParams.get('provider') || '')
    ? url.searchParams.get('provider')!
    : '';
  const title = genre?.[1] || (type === 'movie' ? 'Movies' : 'TV shows');
  const base = {
    type,
    title,
    category,
    sort,
    selectedGenre,
    year,
    page,
    scanLimit: 0
  };
  const categoryList =
    !provider && (!genreSlug || url.searchParams.has('category'));
  try {
    if (categoryList && (selectedGenre || year || sort)) {
      const result = await scanCatalog(endpoint, {});
      const matches = withType(result.results, type).filter(
        (item) =>
          (!selectedGenre || item.genre_ids?.includes(selectedGenre)) &&
          (!year ||
            (item.release_date || item.first_air_date || '').startsWith(year))
      );
      return {
        ...base,
        ...paginateMatches(matches, page, sort),
        scanLimit: result.limited ? scanLimit : 0,
        unavailable: false
      };
    }
    if (!categoryList) {
      endpoint = `/discover/${type}`;
      params.sort_by = sort || 'popularity.desc';
      if (selectedGenre) params.with_genres = String(selectedGenre);
      if (provider) {
        params.with_watch_providers = provider;
        params.watch_region = 'US';
      }
      if (year)
        params[
          type === 'movie' ? 'primary_release_year' : 'first_air_date_year'
        ] = year;
      if (sort === 'vote_average.desc') params['vote_count.gte'] = '200';
    }
    const result = await resource<CatalogResults>(endpoint, params);
    return {
      ...base,
      items: withType(result.results, type),
      totalPages: Math.min(500, result.total_pages),
      totalResults: result.total_results,
      unavailable: false
    };
  } catch {
    return {
      ...base,
      items: [] as Media[],
      totalPages: 0,
      totalResults: 0,
      unavailable: true
    };
  }
}
export async function detailCatalog(type: MediaType, id: string) {
  if (!/^[1-9]\d*$/.test(id)) error(404, 'Title not found');
  try {
    const item = await resource<Detail>(`/${type}/${id}`, {
      append_to_response: 'credits,videos,similar,recommendations'
    });
    const crew = item.credits?.crew || [];
    const directorJobs = ['Director', 'Creator'];
    const shownJobs = [...directorJobs, 'Screenplay', 'Executive Producer'];
    const related = item.recommendations?.results?.length
      ? item.recommendations.results
      : item.similar?.results || [];
    return {
      type,
      item: {
        ...mediaSummary(item),
        media_type: type,
        vote_count: item.vote_count,
        original_language: item.original_language,
        tagline: item.tagline,
        runtime: item.runtime,
        status: item.status,
        number_of_seasons: item.number_of_seasons,
        genres: item.genres?.map(({ id, name }) => ({ id, name })),
        seasons: item.seasons?.map(
          ({ season_number, name, episode_count }) => ({
            season_number,
            name,
            episode_count
          })
        ),
        credits: {
          cast: (item.credits?.cast || [])
            .slice(0, 20)
            .map(({ id, name, character, profile_path }) => ({
              id,
              name,
              character,
              profile_path
            })),
          crew: crew
            .filter(({ job }) => shownJobs.includes(job || ''))
            .slice(0, 8)
            .map(({ id, name, job }) => ({ id, name, job }))
        },
        directors: [
          ...new Set(
            crew
              .filter(({ job }) => directorJobs.includes(job || ''))
              .map(({ name }) => name)
          )
        ].slice(0, 3),
        videos: {
          results: (item.videos?.results || [])
            .filter(
              ({ site, key }) =>
                site === 'YouTube' && /^[a-zA-Z0-9_-]+$/.test(key)
            )
            .map(({ id, key, site, type, name }) => ({
              id,
              key,
              site,
              type,
              name
            }))
        },
        related: related.map((entry) => ({
          ...mediaSummary(entry),
          media_type: type
        }))
      }
    };
  } catch (problem) {
    if (problem instanceof TMDBServiceError && problem.statusCode === 404)
      error(404, 'Title not found');
    error(503, 'Movie data is temporarily unavailable. Please try again.');
  }
}
export async function searchCatalog(url: URL) {
  const q = (url.searchParams.get('q') || url.searchParams.get('query') || '')
    .trim()
    .slice(0, 200);
  const type =
    url.searchParams.get('type') === 'tv'
      ? 'tv'
      : url.searchParams.get('type') === 'movie'
        ? 'movie'
        : 'multi';
  const requestedPage = Number(url.searchParams.get('page') || 1);
  const page = Number.isInteger(requestedPage)
    ? Math.min(500, Math.max(1, requestedPage))
    : 1;
  const year = /^\d{4}$/.test(url.searchParams.get('year') || '')
    ? url.searchParams.get('year')!
    : '';
  const ratingValue = Number(url.searchParams.get('rating') || 0);
  const rating = Number.isFinite(ratingValue)
    ? Math.max(0, Math.min(10, ratingValue))
    : 0;
  const requestedGenre = /^\d+$/.test(url.searchParams.get('genre') || '')
    ? Number(url.searchParams.get('genre'))
    : 0;
  const selectedGenre =
    type === 'tv'
      ? searchGenreIds('tv', requestedGenre)[0] || 0
      : requestedGenre;
  const language = /^[a-z]{2}$/.test(url.searchParams.get('language') || '')
    ? url.searchParams.get('language')!
    : '';
  const country = /^[A-Z]{2}$/.test(url.searchParams.get('country') || '')
    ? url.searchParams.get('country')!
    : '';
  const sortValue = url.searchParams.get('sortBy') || '';
  const sort = [
    'popularity.desc',
    'popularity.asc',
    'release_date.desc',
    'release_date.asc',
    'vote_average.desc',
    'vote_average.asc'
  ].includes(sortValue)
    ? sortValue
    : '';
  const filtered = !!(
    year ||
    rating ||
    selectedGenre ||
    language ||
    country ||
    sort
  );
  const base = {
    q,
    type,
    year,
    rating,
    selectedGenre,
    language,
    country,
    sort,
    filtered,
    page
  };
  const empty = {
    ...base,
    items: [] as Media[],
    totalPages: 0,
    totalResults: 0,
    scanLimit: 0,
    partial: false,
    sections: [] as CatalogSection[]
  };
  try {
    if (!q && !filtered) {
      const sections = await catalogSections(
        trendingSections.filter(
          ([, , sectionType]) => type === 'multi' || sectionType === type
        )
      );
      return {
        ...empty,
        sections,
        unavailable: sections.length === 0
      };
    }
    const types: MediaType[] = type === 'multi' ? ['movie', 'tv'] : [type];
    const targets = types
      .map((media) => ({ media, genres: searchGenreIds(media, selectedGenre) }))
      .filter(({ genres }) => !selectedGenre || genres.length);
    if (!targets.length) return { ...empty, unavailable: false };
    const scan = Boolean(q && filtered);
    const results = await Promise.allSettled(
      targets.map(async ({ media, genres }) => {
        const params: Record<string, string> = {
          page: String(page),
          include_adult: 'false'
        };
        if (year)
          params[
            media === 'movie' ? 'primary_release_year' : 'first_air_date_year'
          ] = year;
        if (q) {
          params.query = q;
        } else {
          params.sort_by = (sort || 'popularity.desc').replace(
            'release_date',
            media === 'tv' ? 'first_air_date' : 'primary_release_date'
          );
          if (rating) params['vote_average.gte'] = String(rating);
          if (genres.length) params.with_genres = genres.join('|');
          if (language) params.with_original_language = language;
          if (country) params.with_origin_country = country;
          if (sort.startsWith('vote_average')) params['vote_count.gte'] = '100';
        }
        const path = `/${q ? 'search' : 'discover'}/${media}`;
        if (scan) {
          const result = await scanCatalog(path, params);
          const items = withType(result.results, media).filter(
            (item) =>
              (item.vote_average || 0) >= rating &&
              (!genres.length ||
                genres.some((genre) => item.genre_ids?.includes(genre))) &&
              (!language || item.original_language === language) &&
              (!country || item.origin_country?.includes(country)) &&
              (!year ||
                (item.release_date || item.first_air_date || '').startsWith(
                  year
                ))
          );
          return {
            items,
            total_pages: 0,
            total_results: 0,
            limited: result.limited
          };
        }
        const result = await resource<CatalogResults>(path, params);
        return {
          ...result,
          items: withType(result.results, media),
          limited: false
        };
      })
    );
    const valid = results.flatMap((result) =>
      result.status === 'fulfilled' ? [result.value] : []
    );
    const items = valid.flatMap((result) => result.items);
    const partial = valid.length !== results.length;
    if (scan)
      return {
        ...empty,
        ...paginateMatches(items, page, sort || 'popularity.desc'),
        scanLimit: valid.some((result) => result.limited) ? scanLimit : 0,
        partial,
        unavailable: valid.length === 0 || (partial && !items.length)
      };
    return {
      ...empty,
      items: items.sort(compareMedia(sort)),
      partial,
      totalPages: Math.min(
        500,
        Math.max(0, ...valid.map((result) => result.total_pages))
      ),
      totalResults: valid.reduce(
        (total, result) => total + result.total_results,
        0
      ),
      unavailable: valid.length === 0
    };
  } catch {
    return { ...empty, unavailable: true };
  }
}
