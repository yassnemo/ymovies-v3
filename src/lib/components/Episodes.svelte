<script lang="ts">
  import { useApp } from '#lib/state.ts';
  import { activitySettings } from '#lib/preferences.ts';
  import EpisodeRecap from './EpisodeRecap.svelte';
  import { watchedRun } from '#lib/story-discovery.ts';
  import { imageUrl, type Season, type Episode } from '#lib/types/media.ts';
  let { id, seasons }: { id: number; seasons: Season[] } = $props();
  const app = useApp();
  const { preferences, ready } = app;
  let canRecord = $derived(
    activitySettings($preferences.appSettings).watchHistory
  );
  let season = $state(1);
  let episodes = $state<Episode[]>([]);
  let loading = $state(false);
  let failed = $state(false);
  let recapLimit = $state<number>();
  let tracked = $state<
    Record<
      string,
      {
        watched: boolean;
        episodeId?: number;
        seasonNumber?: number;
        episodeNumber?: number;
        watchedAt?: string;
      }
    >
  >({});
  $effect(() => {
    season =
      seasons.find((value) => value.season_number > 0)?.season_number ?? 0;
  });
  $effect(() => {
    if (!$ready) return;
    const all = ($preferences.appSettings.episodeTracking || {}) as Record<
      string,
      typeof tracked
    >;
    if (all[String(id)]) tracked = all[String(id)];
    else {
      try {
        tracked = JSON.parse(
          localStorage.getItem(`episode-tracking-${id}`) || '{}'
        );
      } catch {
        tracked = {};
      }
    }
  });
  $effect(() => {
    const controller = new AbortController();
    loading = true;
    failed = false;
    episodes = [];
    fetch(`/api/tmdb/tv/${id}/season/${season}`, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error();
        return response.json();
      })
      .then((data) => {
        if (!controller.signal.aborted) episodes = data.episodes || [];
      })
      .catch(() => {
        if (!controller.signal.aborted) failed = true;
      })
      .finally(() => {
        if (!controller.signal.aborted) loading = false;
      });
    return () => controller.abort();
  });
  const contiguous = $derived(watchedRun(episodes, season, tracked));
  let watched = $derived(
    episodes.filter(
      (episode) => tracked[`s${season}e${episode.episode_number}`]?.watched
    ).length
  );
  function save(change: (current: typeof tracked) => typeof tracked) {
    const showId = id;
    const previous = tracked;
    void app.update(({ appSettings }) => {
      if (!activitySettings(appSettings).watchHistory) return;
      const all = (appSettings.episodeTracking || {}) as Record<
        string,
        typeof tracked
      >;
      return {
        appSettings: {
          ...appSettings,
          episodeTracking: { ...all, [showId]: change(all[showId] ?? previous) }
        }
      };
    });
  }
  function toggle(episode: Episode) {
    const key = `s${season}e${episode.episode_number}`;
    const seasonNumber = season;
    const checked = !tracked[key]?.watched;
    save((current) => ({
      ...current,
      [key]: {
        episodeId: episode.id,
        seasonNumber,
        episodeNumber: episode.episode_number,
        watched: checked,
        watchedAt: new Date().toISOString()
      }
    }));
  }
  function markSeason() {
    const complete = watched !== episodes.length;
    const changes = Object.fromEntries(
      episodes.map((episode) => [
        `s${season}e${episode.episode_number}`,
        {
          episodeId: episode.id,
          watched: complete,
          watchedAt: new Date().toISOString()
        }
      ])
    );
    save((current) => ({ ...current, ...changes }));
  }
</script>

<section>
  <div class="section-heading">
    <h2>Episodes</h2>
    <label
      >Season<select bind:value={season}
        >{#each seasons as value}<option value={value.season_number}
            >{value.name}</option
          >{/each}</select
      ></label
    >
  </div>
  {#if loading}<p class="muted" role="status">
      Loading episodes…
    </p>{:else if failed}<p class="error-message" role="status">
      Episodes are temporarily unavailable. Choose a season to try again.
    </p>{:else if !episodes.length}<p class="muted">
      No episodes are available for this season.
    </p>{:else}<div class="section-heading">
      <p class="muted">{watched} / {episodes.length} episodes watched</p>
      <button
        class="button secondary small"
        disabled={!canRecord}
        onclick={markSeason}
        >{watched === episodes.length
          ? 'Reset season'
          : 'Mark season watched'}</button
      >
    </div>
    {#key [id, season, ...contiguous.map((ep) => ep.id)].join('-')}
      <EpisodeRecap
        {season}
        watched={contiguous}
        {canRecord}
        onLimit={(value) => (recapLimit = value)}
      />
    {/key}
    {#each episodes as episode}<article
        id={'episode-' + season + '-' + episode.episode_number}
        class="episode"
        class:watched={tracked[`s${season}e${episode.episode_number}`]?.watched}
      >
        {#if recapLimit !== undefined && episode.episode_number > recapLimit}
          <div>
            <h3>Episode {episode.episode_number}</h3>
            <p>Hidden during recap</p>
          </div>
        {:else}
          {#if episode.still_path}<img
              src={imageUrl(episode.still_path, 'w300')}
              alt=""
              loading="lazy"
            />{/if}
          <div>
            <h3>{episode.episode_number}. {episode.name}</h3>
            <p>{episode.overview}</p>
            <small class="muted"
              >{episode.air_date || ''}{episode.runtime
                ? ` · ${episode.runtime} min`
                : ''}</small
            >
          </div>
        {/if}
        <label
          >Watched<input
            type="checkbox"
            disabled={!canRecord}
            checked={!!tracked[`s${season}e${episode.episode_number}`]?.watched}
            onchange={() => toggle(episode)}
            aria-label={`Mark episode ${episode.episode_number} ${tracked[`s${season}e${episode.episode_number}`]?.watched ? 'unwatched' : 'watched'}`}
          /></label
        >
      </article>{/each}{/if}
</section>
