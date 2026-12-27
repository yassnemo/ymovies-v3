import type { Media, Preferences } from './types/media.ts';
import { mediaKey, mediaSummary } from './types/media.ts';

export function emptyPreferences(): Preferences {
  return {
    favoriteMovies: [],
    watchlist: [],
    watchHistory: [],
    likedGenres: [],
    dislikedGenres: [],
    collections: [],
    completed: false,
    appSettings: {}
  };
}
export function normalizePreferences(
  value: Partial<Preferences> | null | undefined
): Preferences {
  const next = emptyPreferences();
  const cleanMedia = (items: unknown): Media[] =>
    Array.isArray(items)
      ? items
          .filter(
            (item) =>
              item &&
              Number.isInteger(item.id) &&
              item.id > 0 &&
              (typeof item.title === 'string' || typeof item.name === 'string')
          )
          .map((item: Media): Media => {
            const watch = item.watchData;
            return {
              ...mediaSummary(item),
              logo_path: item.logo_path,
              popularity: item.popularity,
              original_language: item.original_language,
              origin_country: item.origin_country,
              genre_ids: item.genre_ids,
              genres: Array.isArray(item.genres)
                ? item.genres
                    .filter(
                      (genre) =>
                        genre &&
                        Number.isInteger(genre.id) &&
                        typeof genre.name === 'string'
                    )
                    .map(({ id, name }) => ({ id, name }))
                : undefined,
              watchData:
                watch && typeof watch === 'object'
                  ? {
                      watchProgress: watch.watchProgress,
                      completed: watch.completed,
                      rating: watch.rating,
                      watchedAt: watch.watchedAt,
                      lastStoppedAt: watch.lastStoppedAt,
                      watchDuration: watch.watchDuration,
                      watchCount: watch.watchCount
                    }
                  : undefined
            };
          })
      : [];
  for (const key of ['favoriteMovies', 'watchlist', 'watchHistory'] as const)
    next[key] = cleanMedia(value?.[key]);
  for (const key of ['likedGenres', 'dislikedGenres'] as const)
    next[key] = Array.isArray(value?.[key]) ? value[key].map(String) : [];
  next.collections = Array.isArray(value?.collections)
    ? value.collections
        .filter(
          (item) =>
            item && typeof item.id === 'string' && typeof item.name === 'string'
        )
        .map(({ id, name, createdAt, color, items }) => ({
          id,
          name,
          createdAt,
          color,
          items: cleanMedia(items)
        }))
    : [];
  next.completed = value?.completed === true;
  next.appSettings =
    value?.appSettings &&
    typeof value.appSettings === 'object' &&
    !Array.isArray(value.appSettings)
      ? value.appSettings
      : {};
  return next;
}
export function toggleMedia(items: Media[], item: Media): Media[] {
  return items.some((entry) => mediaKey(entry) === mediaKey(item))
    ? items.filter((entry) => mediaKey(entry) !== mediaKey(item))
    : [item, ...items];
}

export function activitySettings(settings: unknown) {
  const saved = (settings as Preferences['appSettings'] | null)
    ?.notifications as Record<string, unknown> | undefined;
  return {
    recommendations: saved?.recommendations !== false,
    newReleases: saved?.newReleases !== false,
    watchHistory: saved?.watchHistory !== false,
    useForRecommendations: saved?.useForRecommendations !== false
  };
}

export function titleRating(preferences: Preferences, item: Media) {
  const ratings = preferences.appSettings.titleRatings as
    Record<string, number> | undefined;
  return (
    ratings?.[mediaKey(item)] ??
    preferences.watchHistory.find((entry) => mediaKey(entry) === mediaKey(item))
      ?.watchData?.rating
  );
}
export function safeNext(value: string | null, fallback = '/home'): string {
  if (
    !value ||
    !value.startsWith('/') ||
    value.startsWith('//') ||
    /[\\\u0000-\u0020]/.test(value)
  )
    return fallback;
  return value;
}
