import { error, redirect } from '@sveltejs/kit';
import { browseCatalog } from '../../../../server/catalog';
import { findGenre, genreHref } from '#lib/genres.ts';
import type { PageServerLoad } from './$types';
export const load: PageServerLoad = ({ url, params }) => {
  if (params.mediaType !== 'movie' && params.mediaType !== 'tv')
    error(404, 'Genre not found');
  if (!findGenre(params.mediaType, params.genre)) error(404, 'Genre not found');
  const selected = url.searchParams.get('genre');
  if (selected !== null) {
    const genre = findGenre(params.mediaType, selected);
    const path = genre
      ? genreHref(params.mediaType, genre[1])
      : selected === ''
        ? params.mediaType === 'movie'
          ? '/movies'
          : '/tv'
        : url.pathname;
    const filters = new URLSearchParams();
    for (const [key, value] of url.searchParams) {
      if (value && !['genre', 'type', 'page'].includes(key))
        filters.append(key, value);
    }
    const query = filters.toString();
    redirect(303, path + (query ? `?${query}` : ''));
  }
  return browseCatalog(params.mediaType, url, params.genre);
};
