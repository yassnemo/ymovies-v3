<script lang="ts">
  import { useApp } from '#lib/state.ts';
  import { activitySettings } from '#lib/preferences.ts';
  import {
    mediaTitle,
    mediaType,
    type Media,
    type CatalogSection
  } from '#lib/types/media.ts';
  import MediaRow from './MediaRow.svelte';
  const app = useApp();
  const { preferences, session, ready } = app;
  let sections = $state<CatalogSection[]>([]);
  let similar = $state<Media[]>([]);
  let personal = $derived(
    activitySettings($preferences.appSettings).recommendations
  );
  let useActivity = $derived(
    activitySettings($preferences.appSettings).useForRecommendations
  );
  let favorite = $derived(
    useActivity ? $preferences.favoriteMovies[0] : undefined
  );
  let genreQuery = $derived($preferences.likedGenres.join(','));
  $effect(() => {
    const user = $session?.user.id;
    sections = [];
    if (!$ready || !personal || !useActivity || !user) return;
    const controller = new AbortController();
    app
      .api<{
        recommendation_categories?: { category: string; movies: Media[] }[];
      }>('/api/recommendations/personalized', { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted)
          sections = (data.recommendation_categories || []).map((value) => ({
            title: value.category,
            items: value.movies
          }));
      })
      .catch(() => {});
    return () => controller.abort();
  });
  $effect(() => {
    const item = favorite;
    const genres = genreQuery;
    similar = [];
    if (!$ready || !personal || (!item && !genres)) return;
    const controller = new AbortController();
    const type = item ? mediaType(item) : 'movie';
    const path = item
      ? `/${type}/${item.id}/recommendations`
      : `/discover/movie?with_genres=${encodeURIComponent(genres)}`;
    fetch(`/api/tmdb${path}`, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error();
        return response.json();
      })
      .then((data) => {
        if (!controller.signal.aborted)
          similar = (data.results || []).map((value: Media) => ({
            ...value,
            media_type: type
          }));
      })
      .catch(() => {});
    return () => controller.abort();
  });
</script>

{#each sections as section}<MediaRow {...section} />{/each}
<MediaRow
  title={favorite
    ? `Because you liked ${mediaTitle(favorite)}`
    : 'Picked for your taste'}
  items={similar}
/>
