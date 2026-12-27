<script lang="ts">
  import { onDestroy, tick } from 'svelte';
  import { StoryClient } from '#lib/story-client.ts';
  import Icon from '#lib/components/Icon.svelte';
  import { imageUrl, mediaYear } from '#lib/types/media.ts';
  import {
    searchTitles,
    searchStories,
    type MixIndex,
    type MixFilm
  } from '#lib/movie-mix.ts';

  let {
    index,
    pair,
    onpick
  }: {
    index: MixIndex;
    pair: MixFilm[];
    onpick: (side: number, movie: MixFilm) => void;
  } = $props();

  let dialog: HTMLDialogElement;
  let input: HTMLInputElement;
  let side = $state(0);
  let query = $state('');
  let open = $state(false);
  let limit = $state(20);
  let story = $state(false);
  let loading = $state(false);
  let error = $state(false);
  let matches = $state.raw<MixFilm[]>([]);
  const client = new StoryClient();
  let controller: AbortController | undefined;
  const choices = $derived(
    open
      ? (story ? matches : searchTitles(index.movies, query)).filter(
          (m) => !pair.includes(m)
        )
      : []
  );

  function clearResults() {
    controller?.abort();
    limit = 20;
    matches = [];
    loading = false;
    error = false;
  }

  function changeMode(byStory: boolean) {
    clearResults();
    query = '';
    story = byStory;
    input.focus();
  }

  onDestroy(() => client.dispose());

  async function findStory(text: string) {
    if (!text.trim()) return;
    clearResults();
    query = text;
    loading = true;
    const { signal } = (controller = new AbortController());
    try {
      const [vector] = await client.encode([text.trim()], signal);
      if (!signal.aborted) matches = searchStories(index, vector).slice(0, 22);
    } catch {
      if (!signal.aborted) error = true;
    } finally {
      if (!signal.aborted) loading = false;
    }
  }

  export async function show(position: number) {
    side = position;
    query = '';
    story = false;
    clearResults();
    open = true;
    await tick();
    dialog.showModal();
    input.focus();
  }

  function choose(movie: MixFilm) {
    dialog.close();
    onpick(side, movie);
  }
</script>

<dialog
  bind:this={dialog}
  class="mix-modal"
  aria-labelledby="choose-title"
  onclose={() => {
    open = false;
    query = '';
    clearResults();
  }}
>
  <div class="modal-heading">
    <h2 id="choose-title">Choose a film</h2>
    <button aria-label="Close" onclick={() => dialog.close()}
      ><Icon name="close" /></button
    >
  </div>
  <p>Replace {pair[side].title} in this mix.</p>
  <div class="mix-method modes" role="group" aria-label="Find a film by">
    <button aria-pressed={!story} onclick={() => changeMode(false)}
      >Title</button
    >
    <button aria-pressed={story} onclick={() => changeMode(true)}
      ><Icon name="mix" size={16} />Story</button
    >
  </div>
  <form
    onsubmit={(event) => {
      event.preventDefault();
      if (story) {
        if (!loading) findStory(query);
      } else if (choices[0]) choose(choices[0]);
    }}
  >
    <Icon name="search" />
    <input
      type="search"
      aria-label={story ? 'Describe a story' : 'Search movies'}
      maxlength="200"
      autocomplete="off"
      placeholder={story
        ? 'Describe a plot…'
        : 'Search ' + index.movies.length.toLocaleString('en-US') + ' movies'}
      bind:this={input}
      bind:value={query}
      oninput={clearResults}
    />
    {#if story}<button type="submit" disabled={!query.trim() || loading}
        >{error ? 'Retry' : 'Find'}</button
      >{/if}
  </form>
  {#if open}
    {#if story && !matches.length}
      <div class="prompts">
        {#if loading}
          <p role="status">
            Matching stories on this device… The first search can take a moment.
          </p>
        {:else if error}
          <p role="alert">
            Story search couldn’t load on this device. Retry or search by title.
          </p>
        {:else}
          <p>Describe a scene or try an idea below.</p>
          {#each ['A crew plans a casino robbery', 'An astronaut stranded on another planet', 'A detective investigates a murder on a train'] as prompt}
            <button onclick={() => findStory(prompt)}
              >{prompt}<Icon name="right" size={16} /></button
            >
          {/each}
          <p class="footnote">
            Your words stay on this device. The first search loads about 39 MB,
            including MiniLM from Hugging Face.
          </p>
        {/if}
      </div>
    {:else}
      {#key query}
        <div class="results">
          {#each choices.slice(0, limit) as movie (movie.id)}
            <button onclick={() => choose(movie)}>
              <img
                src={imageUrl(movie.poster_path, 'w92')}
                width="38"
                height="57"
                loading="lazy"
                alt=""
              />
              <span
                >{movie.title}<small>{mediaYear(movie)}</small>{#if story}<small
                    class="snippet">{movie.overview}</small
                  >{/if}</span
              >
              <Icon name="plus" size={17} />
            </button>
          {:else}
            <p role="status">
              No other titles match. Movie Mix covers a selection of popular
              films. Try a different title.
            </p>
          {/each}
          {#if choices.length > limit}
            <button class="more" onclick={() => (limit += 20)}>Show more</button
            >
          {/if}
        </div>
      {/key}
    {/if}
  {/if}
</dialog>

<style>
  dialog[open] {
    display: flex;
    flex-direction: column;
    height: min(650px, 85dvh);
  }
  .modes {
    margin-top: 14px;
  }
  .modes button {
    flex: 1;
  }
  .prompts {
    overflow: auto;
    padding: 0 4px 6px;
  }
  .prompts button {
    display: flex;
    justify-content: space-between;
    align-items: center;
    width: 100%;
    gap: 8px;
    margin: 9px 0;
    background: #ffffff0a;
    text-align: left;
    border: 1px solid #ffffff18;
    color: white;
    border-radius: 12px;
    padding: 12px;
    font-size: 13px;
  }
  .prompts button:hover {
    background: #ffffff15;
  }
  .prompts .footnote {
    font-size: 12px;
    color: #afb0ba;
  }
  form button {
    border: 0;
    border-radius: 10px;
    background: white;
    color: #141415;
    padding: 5px 12px;
    font-weight: 600;
    font-size: 13px;
  }
  form button:disabled {
    cursor: default;
  }
  .snippet {
    display: -webkit-box;
    line-clamp: 2;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    line-height: 1.4;
    color: #ccc;
  }
  form {
    display: flex;
    align-items: center;
    gap: 10px;
    background: #ffffff0d;
    border: 1px solid #ffffff25;
    border-radius: 14px;
    padding: 0 16px;
    margin: 18px 0 8px;
  }
  form:focus-within {
    border-color: #ffffff8c;
  }
  input {
    padding-inline: 0;
    background: none;
    border: 0;
    font-size: 16px;
    outline: none;
  }
  .results {
    overflow: auto;
    overscroll-behavior: contain;
    scrollbar-width: thin;
    margin: 0 -8px;
  }
  .results button {
    display: flex;
    align-items: center;
    gap: 16px;
    width: 100%;
    background: none;
    color: white;
    border: 0;
    border-radius: 12px;
    text-align: left;
    padding: 8px;
    font-weight: 600;
  }
  .results button:hover,
  .results button:focus-visible {
    background: #ffffff12;
    outline-offset: -2px;
  }
  .results p {
    padding: 24px 12px;
  }
  img {
    border-radius: 5px;
    object-fit: cover;
  }
  span {
    flex: 1;
  }
  small {
    display: block;
    font-weight: 400;
    color: #aaa;
    margin-top: 2px;
  }
  .results .more {
    justify-content: center;
    padding: 15px;
  }
</style>
