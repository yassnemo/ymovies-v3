<script lang="ts">
  import { untrack, tick } from 'svelte';
  import { useApp } from '#lib/state.ts';
  import { storyTask } from '#lib/story-task.svelte.ts';
  import { discoverStories } from '#lib/story-discovery.ts';
  import {
    findStreaming,
    parseStream,
    regions,
    type StreamMatch,
    type StreamFilters
  } from '#lib/streaming-search.ts';
  import { providers } from '#lib/providers.ts';
  import { movieGenres } from '#lib/genres.ts';
  import {
    mediaTitle,
    mediaYear,
    mediaHref,
    mediaKey,
    mediaType,
    imageUrl,
    type Media,
    type MediaType
  } from '#lib/types/media.ts';
  import Icon from './Icon.svelte';
  import '#lib/styles/story.css';

  let {
    mode,
    seed,
    initial = '',
    provider = 8,
    expanded = false
  }: {
    mode: 'search' | 'watchlist' | 'similar' | 'stream';
    seed?: Media;
    initial?: string;
    provider?: number;
    expanded?: boolean;
  } = $props();
  const app = useApp();
  const { preferences } = app;
  const task = storyTask<StreamMatch[]>();
  const labels = {
    search: 'Search by story',
    watchlist: 'Pick from my watchlist',
    similar: 'More like this, but…',
    stream: 'What can I stream tonight?'
  };
  const examples = {
    search: [
      'An astronaut stranded on another planet',
      'A detective on a train',
      'Two rivals fall in love'
    ],
    watchlist: ['Something funny', 'A tense mystery', 'Easy to follow'],
    similar: [
      'Less complicated',
      'Make it funnier',
      'Darker and more suspenseful'
    ],
    stream: [
      'A thriller on Netflix in Morocco under two hours',
      'A romantic comedy under 100 minutes'
    ]
  };
  const placeholders = {
    search: 'Describe a scene, a character or a story…',
    watchlist: 'What are you in the mood for?',
    similar: 'What would you change?',
    stream: 'Describe a movie, service, country or time limit…'
  };
  let open = $state(untrack(() => expanded || mode === 'search'));
  let query = $state(untrack(() => initial));
  let type = $state<'all' | MediaType>('all');
  const defaults: StreamFilters = {
    region: 'US',
    provider: untrack(() => provider),
    minutes: 0,
    genre: 0
  };
  let filters = $state<StreamFilters>({ ...defaults });
  let turns = $state<string[]>([]);
  let limit = $state(6);
  let input = $state<HTMLInputElement>();
  const saved = $derived(new Set($preferences.watchlist.map(mediaKey)));
  const matches = $derived(
    (task.result ?? []).filter(
      ({ item }) => mode !== 'watchlist' || saved.has(mediaKey(item))
    )
  );
  const service = $derived(
    providers.find((p) => p.id === filters.provider)?.name
  );
  const empty = $derived(mode === 'watchlist' && !saved.size);
  const streaming = $derived(mode === 'stream');
  const similar = $derived(mode === 'similar');
  const inSearch = $derived(mode === 'search');
  function setQuery(text: string) {
    if (streaming) {
      const old = parseStream(query);
      const next = parseStream(text);
      for (const key of Object.keys(defaults) as (keyof StreamFilters)[]) {
        if (next[key] === old[key]) continue;
        if (key in next || filters[key] === old[key])
          Object.assign(filters, { [key]: next[key] ?? defaults[key] });
      }
    }
    query = text;
    if (task.busy || !similar) task.reset();
  }
  function chooseExample(text: string) {
    setQuery(text);
    input?.focus();
  }
  async function toggle() {
    open = !open;
    if (!open) {
      task.close();
      turns = [];
      return;
    }
    await tick();
    input?.focus();
  }
  function reset() {
    task.reset();
    turns = [];
    query = '';
    input?.focus();
  }
  async function search() {
    const text = query.trim();
    if (!text || task.busy || empty) return;
    limit = 6;
    const context = similar ? [...turns, text].slice(-3) : [text];
    await task.run(async (client, signal) => {
      if (streaming) return findStreaming(client, signal, text, { ...filters });
      return discoverStories(client, signal, context.join('. '), {
        media: mode === 'watchlist' ? $preferences.watchlist : undefined,
        seed,
        type: seed ? mediaType(seed) : type
      });
    });
    if (similar && task.result) {
      turns = context;
      query = '';
    }
  }
</script>

<div
  class="story-panel"
  class:open
  class:standalone={inSearch}
  data-story={mode}
>
  {#if !inSearch}
    <button class="story-toggle" aria-expanded={open} onclick={toggle}>
      <span class="story-symbol"><Icon name="mix" size={19} /></span>
      <span>{labels[mode]}</span>
      <small>AI</small>
      <Icon name={open ? 'close' : 'plus'} size={18} />
    </button>
  {/if}
  {#if open}
    <div class="story-body">
      {#if empty}
        <p>Save a movie or series to get a pick from your watchlist.</p>
      {:else}
        {#if seed}<p>
            Start with <strong>{mediaTitle(seed)}</strong>. Your last three
            preferences shape the results.
          </p>{/if}
        {#if turns.length}
          <div class="turns">
            {#each turns as text}<span>{text}</span>{/each}
            <button type="button" onclick={reset}>Start over</button>
          </div>
        {/if}
        <form
          onsubmit={(e) => {
            e.preventDefault();
            void search();
          }}
        >
          <div class="story-input">
            <Icon name="mix" size={20} />
            <input
              type="search"
              aria-label={labels[mode]}
              bind:this={input}
              value={query}
              oninput={(event) => setQuery(event.currentTarget.value)}
              autocomplete="off"
              spellcheck={false}
              required
              maxlength="200"
              placeholder={turns.length
                ? 'Add another preference…'
                : placeholders[mode]}
            />
            <button disabled={!query.trim() || task.busy} type="submit"
              >{task.error ? 'Retry' : turns.length ? 'Refine' : 'Find'}
              <Icon name="right" size={16} /></button
            >
          </div>
          {#if streaming}
            <div class="story-fields">
              <label
                >Service<select
                  bind:value={filters.provider}
                  onchange={() => task.reset()}
                >
                  {#each providers as p}<option value={p.id}>{p.name}</option
                    >{/each}
                </select></label
              >
              <label
                >Country<select
                  bind:value={filters.region}
                  onchange={() => task.reset()}
                >
                  {#each Object.entries(regions) as [code, name]}<option
                      value={code}>{name}</option
                    >{/each}
                </select></label
              >
              <label
                >Genre<select
                  bind:value={filters.genre}
                  onchange={() => task.reset()}
                >
                  <option value={0}>All genres</option>
                  {#each movieGenres as [id, name]}<option value={id}
                      >{name}</option
                    >{/each}
                </select></label
              >
              <label
                >Max minutes<input
                  type="number"
                  min="1"
                  max="600"
                  placeholder="Any length"
                  value={filters.minutes || ''}
                  oninput={(e) => {
                    filters.minutes = Number(e.currentTarget.value);
                    task.reset();
                  }}
                /></label
              >
            </div>
          {:else if inSearch}
            <div class="story-types" role="group" aria-label="Story type">
              {#each ['all', 'movie', 'tv'] as key}
                <button
                  type="button"
                  aria-pressed={type === key}
                  onclick={() => {
                    type = key as typeof type;
                    task.reset();
                  }}
                  >{key === 'movie'
                    ? 'Movies'
                    : key === 'tv'
                      ? 'TV shows'
                      : 'All'}</button
                >
              {/each}
            </div>
          {/if}
        </form>
        {#if !task.busy && !task.result}
          <div class="story-examples">
            {#each examples[mode] as text}
              <button type="button" onclick={() => chooseExample(text)}
                >{text}</button
              >
            {/each}
          </div>
          <small class="story-note"
            >On-device AI · First use loads about 39 MB. {streaming
              ? 'Check the filters above. Only filters and movie IDs go to the catalog.'
              : 'Your description stays on this device.'}</small
          >
        {/if}
        {#if task.busy}
          <div class="story-loading" role="status">
            <span
              >{streaming
                ? 'Checking streaming offers…'
                : 'Matching stories on your device…'}</span
            >
            <button type="button" onclick={() => task.close()}>Cancel</button>
          </div>
        {:else if task.error}
          <p role="alert">{task.error}</p>
        {:else if task.result}
          <div class="result-title" aria-live="polite">
            {#if !matches.length}
              {streaming
                ? 'No verified matches in this selection. Try another service or relax a filter.'
                : 'No matching titles. Try another description.'}
            {:else if streaming}
              {service} · {regions[filters.region as keyof typeof regions]} · {matches.length}
              verified {matches.length === 1 ? 'pick' : 'picks'}
            {:else if mode === 'watchlist'}
              Best matches from your watchlist
            {:else if similar}
              Similar to {mediaTitle(seed!)}
            {:else}
              Closest stories
            {/if}
          </div>
          {#if matches.length}
            <div class="story-results">
              {#each matches.slice(0, limit) as match (mediaKey(match.item))}
                {@const item = match.item}
                {@const isSaved = saved.has(mediaKey(item))}
                <article class="story-card">
                  <a
                    href={mediaHref(item)}
                    class="story-poster"
                    aria-label={'View ' + mediaTitle(item)}
                  >
                    <img
                      src={imageUrl(item.poster_path, 'w185')}
                      alt=""
                      loading="lazy"
                      width="100"
                      height="150"
                    />
                  </a>
                  <div class="story-copy">
                    <small
                      >{mediaType(item) === 'tv' ? 'Series' : 'Movie'} · {mediaYear(
                        item
                      )}{match.runtime
                        ? ' · ' + match.runtime + ' min'
                        : ''}</small
                    >
                    <a href={mediaHref(item)}>{mediaTitle(item)}</a>
                    <p>
                      {item.overview ||
                        'No synopsis available. Matched by title.'}
                    </p>
                    {#if match.offer}
                      <small
                        >{match.offer}
                        {#if match.link}
                          · <a
                            href={match.link}
                            target="_blank"
                            rel="noreferrer">Watch options ↗</a
                          >{/if}</small
                      >
                    {/if}
                  </div>
                  <button
                    type="button"
                    class="story-save"
                    aria-label={(isSaved ? 'Remove ' : 'Save ') +
                      mediaTitle(item) +
                      (isSaved ? ' from watchlist' : ' to watchlist')}
                    aria-pressed={isSaved}
                    onclick={() => app.toggle('watchlist', item)}
                  >
                    <Icon name={isSaved ? 'check' : 'plus'} size={17} />
                  </button>
                </article>
              {/each}
            </div>
            {#if matches.length > limit && limit < 30}<button
                class="story-more"
                onclick={() => (limit += 6)}>Show more</button
              >{/if}
          {/if}
        {/if}
        {#if streaming}<small class="story-note"
            >Movies only · Subscription, free and ad-supported offers from
            JustWatch via TMDB. Rentals and purchases excluded.</small
          >{/if}
      {/if}
    </div>
  {/if}
</div>
