<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import Icon from '#lib/components/Icon.svelte';
  import MediaRow from '#lib/components/MediaRow.svelte';
  import { movieGenres } from '#lib/genres.ts';
  import { useApp } from '#lib/state.ts';
  import {
    imageUrl,
    mediaHref,
    mediaKey,
    mediaYear
  } from '#lib/types/media.ts';
  import {
    compareEndpoints,
    compareMovies,
    rankMix,
    readIndex,
    type MixIndex,
    type MixMethod,
    type MixFilm
  } from '#lib/movie-mix.ts';
  import MoviePicker from './MoviePicker.svelte';
  import './mix.css';

  const app = useApp();
  const { preferences } = app;
  // Starting points only. All results come from the same retrieval function.
  const examples = [
    [546554, 505026],
    [161, 949],
    [157336, 329865],
    [170, 396535],
    [27205, 120467],
    [244786, 313369]
  ];
  let index = $state.raw<MixIndex>();
  let failed = $state(false);
  let pair = $state.raw<MixFilm[]>([]);
  let balance = $state(50);
  let method = $state<MixMethod>('plot');
  let picker = $state<MoviePicker>(null!);
  let why = $state<HTMLDialogElement>(null!);
  let otherRank = $state(0);
  let genreTies = $state(0);
  let endpoints = $state.raw<ReturnType<typeof compareEndpoints>>([]);
  const candidates = $derived(
    index ? compareMovies(index, pair[0], pair[1], method) : []
  );
  const best = $derived(rankMix(candidates, balance).slice(0, 10));
  const top = $derived(best[0]?.movie);
  const saved = $derived(
    top && $preferences.watchlist.some((m) => mediaKey(m) === mediaKey(top))
  );
  const tags = $derived(
    top?.genre_ids
      .map((id) => movieGenres.find(([key]) => key === id)?.[1])
      .filter(Boolean)
  );

  function lookup(movies: MixFilm[], ids: number[]) {
    const [a, b] = ids.map((id) => movies.find((m) => m.id === id));
    return a && b && a !== b ? [a, b] : null;
  }

  async function loadIndex() {
    failed = false;
    try {
      const response = await fetch('/movie-mix-v1.json');
      if (!response.ok) throw new Error('Index unavailable');
      const data = readIndex(await response.json());
      const params = page.url.searchParams;
      const requested = lookup(data.movies, [
        Number(params.get('a')),
        Number(params.get('b'))
      ]);
      pair =
        requested ??
        lookup(data.movies, examples[0]) ??
        data.movies.slice(0, 2);
      if (requested) {
        const value = Number(params.get('mix') ?? 50);
        balance =
          Number.isInteger(value) && value >= 0 && value <= 100 ? value : 50;
        method = params.get('by') === 'genre' ? 'genre' : 'plot';
      }
      index = data;
    } catch {
      failed = true;
    }
  }
  onMount(() => {
    void loadIndex();
  });

  function updateLink() {
    const url = new URL('/mix', page.url.origin);
    url.search = new URLSearchParams({
      a: String(pair[0].id),
      b: String(pair[1].id),
      mix: String(balance),
      by: method
    }).toString();
    void goto(url, { state: page.state, shallow: true, replace: true });
    return url.href;
  }

  async function share() {
    const link = updateLink();
    try {
      await navigator.clipboard.writeText(link);
      app.tell('Mix link copied');
    } catch {
      app.tell('Copy the link from your address bar to share this mix.');
    }
  }

  function nextPair() {
    const current = examples.findIndex(
      (ids) => ids[0] === pair[0].id && ids[1] === pair[1].id
    );
    for (let step = 1; step < examples.length; step++) {
      const next = lookup(
        index!.movies,
        examples[(current + step) % examples.length]
      );
      if (!next) continue;
      pair = next;
      balance = 50;
      updateLink();
      return;
    }
  }

  function explain() {
    endpoints = compareEndpoints(candidates, top);
    const alternative = compareMovies(
      index!,
      pair[0],
      pair[1],
      method === 'plot' ? 'genre' : 'plot'
    );
    const ranked = rankMix(alternative, balance);
    otherRank = ranked.findIndex((item) => item.movie === top) + 1;
    const genres = method === 'plot' ? ranked : rankMix(candidates, balance);
    const score = genres.find((item) => item.movie === top)!.score;
    genreTies = genres.filter((item) => item.score === score).length;
    why.showModal();
  }
</script>

<main id="main" class="mix-page">
  <div class="mix-wrap">
    <div class="mix-intro">
      <div>
        <h1>Movie Mix</h1>
        <p>Pick two films by title or story. Slide to find a match.</p>
      </div>
      {#if index}
        <div class="mix-tools">
          <button
            onclick={nextPair}
            aria-label="Try another pair"
            title="Try another pair"
            ><Icon name="shuffle" size={18} /><span>Try another pair</span
            ></button
          >
          <button
            onclick={share}
            aria-label="Copy mix link"
            title="Copy mix link"><Icon name="link" size={18} /></button
          >
        </div>
      {/if}
    </div>
    {#if failed}
      <div class="mix-status" role="alert">
        <p>Movie Mix couldn’t load the film collection.</p>
        <button onclick={loadIndex}>Try again</button>
      </div>
    {:else if index && top}
      <MoviePicker
        bind:this={picker}
        {index}
        {pair}
        onpick={(side, movie) => {
          pair = pair.map((m, i) => (i === side ? movie : m));
          updateLink();
        }}
      />
      <div class="mix-sources">
        {#each pair as film, i}
          <button
            class="mix-source"
            aria-label={'Change ' + film.title}
            onclick={() => picker.show(i)}
          >
            <img
              alt=""
              src={imageUrl(film.backdrop_path, 'w780')}
              fetchpriority="high"
            />
            <span class="change"><Icon name="search" size={15} />Change</span>
            <span class="source-title"
              ><strong>{film.title}</strong><small>{mediaYear(film)}</small
              ></span
            >
          </button>
        {/each}
        <span class="mix-glyph"><Icon name="mix" size={26} /></span>
      </div>
      <div class="mix-balance">
        <span>{100 - balance}%</span>
        <input
          type="range"
          min="0"
          max="100"
          step="1"
          aria-label="Movie balance"
          aria-valuetext={100 -
            balance +
            '% ' +
            pair[0].title +
            ', ' +
            balance +
            '% ' +
            pair[1].title}
          bind:value={balance}
          onchange={updateLink}
        />
        <span>{balance}%</span>
      </div>

      <div class="mix-results">
        <h2>Top match</h2>
        <div class="mix-method" role="group" aria-label="Match by">
          <button
            aria-pressed={method === 'plot'}
            onclick={() => {
              method = 'plot';
              updateLink();
            }}><Icon name="mix" size={16} />AI plot</button
          >
          <button
            aria-pressed={method === 'genre'}
            onclick={() => {
              method = 'genre';
              updateLink();
            }}>Genres</button
          >
        </div>
      </div>

      <article class="mix-feature">
        <img
          class="match-art"
          src={imageUrl(top.backdrop_path, 'w780')}
          alt=""
        />
        <div class="mix-info">
          <div class="mix-meta">
            {mediaYear(top)} <span>·</span>
            {tags.slice(0, 3).join(' · ')}
          </div>
          <h3 aria-live="polite" aria-atomic="true">
            <a href={mediaHref(top)}>{top.title}</a>
          </h3>
          <p>{top.overview}</p>
          <div class="mix-actions">
            <a href={mediaHref(top)}>Details <Icon name="right" size={16} /></a>
            <button
              aria-label={(saved
                ? 'Remove ' + top.title + ' from'
                : 'Save ' + top.title + ' to') + ' watchlist'}
              aria-pressed={saved}
              onclick={() => app.toggle('watchlist', top)}
              ><Icon name={saved ? 'check' : 'plus'} size={18} />{saved
                ? 'Saved'
                : 'Watchlist'}</button
            >
            <button class="why" onclick={explain} aria-label="Why this pick?"
              ><Icon name="info" size={17} /><span>Why this pick?</span></button
            >
          </div>
        </div>
      </article>

      <dialog class="mix-modal" bind:this={why} aria-labelledby="why-title">
        <div class="modal-heading">
          <h2 id="why-title">Why this pick?</h2>
          <button aria-label="Close" onclick={() => why.close()}
            ><Icon name="close" /></button
          >
        </div>
        <p>
          <strong>{top.title}</strong> ranks first out of {candidates.length.toLocaleString(
            'en-US'
          )} films
          {method === 'plot' ? 'by plot' : 'by genre'} and
          <strong>#{otherRank}</strong>
          {method === 'plot' ? 'by genre' : 'by plot'} at this balance.
          {#if genreTies > 1}
            {genreTies} films share its genre score. Ties go to the lower TMDB ID.
          {/if}
        </p>
        <h3 class="mix-alone">What if you picked just one?</h3>
        <div class="mix-scores">
          {#each endpoints as endpoint, i}
            <button
              onclick={() => {
                balance = endpoint.balance;
                updateLink();
                why.close();
              }}
              aria-label={'Use only ' + pair[i].title}
            >
              <img
                src={imageUrl(endpoint.top.poster_path, 'w92')}
                alt=""
                width="42"
                height="63"
              />
              <span>
                <b>{pair[i].title} alone</b>
                <strong>{endpoint.top.title}</strong>
                <small
                  >Your mix pick ranks #{endpoint.position} · Similarity {(i ===
                  0
                    ? best[0].left
                    : best[0].right
                  ).toFixed(3)}</small
                >
              </span>
              <Icon name="right" size={16} />
            </button>
          {/each}
        </div>
        {#if method === 'plot'}
          <p>
            MiniLM turns each plot into a vector of 384 numbers. The cosine
            scores compare {top.title} with each film. A score of 1 means perfect
            alignment.
          </p>
        {:else}
          <p>
            Genre matching counts the tags two films share and divides by the
            total distinct tags across both films. A score of 1 means identical
            genres.
          </p>
        {/if}
        <p>
          Near the middle, the slider favors films that fit both picks. Choose a
          row to try that film alone.
        </p>
      </dialog>
    {:else}
      <div class="mix-status" role="status">
        <Icon name="mix" size={32} />Loading movie plots…
      </div>
    {/if}
  </div>
  {#if top}
    <MediaRow
      title="More from this mix"
      items={best.slice(1).map((item) => item.movie)}
    />
  {/if}
</main>
