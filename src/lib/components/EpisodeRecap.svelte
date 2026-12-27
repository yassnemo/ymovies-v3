<script lang="ts">
  import { untrack } from 'svelte';
  import { storyTask } from '#lib/story-task.svelte.ts';
  import { recap } from '#lib/story-discovery.ts';
  import type { Episode } from '#lib/types/media.ts';
  import Icon from './Icon.svelte';
  import '#lib/styles/story.css';

  let {
    season,
    watched,
    canRecord,
    onLimit
  }: {
    season: number;
    watched: Episode[];
    canRecord: boolean;
    onLimit: (value: number | undefined) => void;
  } = $props();
  let open = $state(false);
  let through = $state(untrack(() => watched.length));
  let focus = $state('');
  const task = storyTask<Awaited<ReturnType<typeof recap>>>();
  $effect(() => {
    if (!open) return;
    onLimit(through);
    return () => onLimit(undefined);
  });
  function toggle() {
    open = !open;
    if (!open) task.close();
  }
  function summarize() {
    if (task.busy || !through) return;
    void task.run((client, signal) =>
      recap(client, signal, watched, through, focus.trim())
    );
  }
</script>

<div class="story-panel" class:open data-story="recap">
  <button class="story-toggle" aria-expanded={open} onclick={toggle}>
    <span class="story-symbol"><Icon name="mix" size={19} /></span>
    <span>Catch me up</span>
    <small>AI</small>
    <Icon name={open ? 'close' : 'plus'} size={18} />
  </button>
  {#if open}
    <div class="story-body">
      {#if !watched.length}
        <p>
          {canRecord
            ? 'Mark episodes as watched starting with episode 1. Your recap stops at the first unwatched episode.'
            : 'Enable watch history in Settings to track episodes and create a recap.'}
        </p>
      {:else}
        <p>
          Only watched episodes from season {season}, up to your chosen stopping
          point. The recap uses excerpts from episode descriptions.
        </p>
        <form
          class="recap-form"
          onsubmit={(e) => {
            e.preventDefault();
            summarize();
          }}
        >
          <label
            >Recap through
            <select bind:value={through} onchange={() => task.reset()}>
              {#each watched as episode}
                <option value={episode.episode_number}
                  >Episode {episode.episode_number}</option
                >
              {/each}
            </select>
          </label>
          <label
            >Focus on a character or topic (optional)
            <input
              type="text"
              maxlength="120"
              bind:value={focus}
              oninput={() => task.reset()}
              placeholder="A character, place or event…"
              autocomplete="off"
            />
          </label>
          <button type="submit" disabled={task.busy}
            >{task.error ? 'Retry' : 'Create recap'}</button
          >
        </form>
        {#if task.busy}
          <div class="story-loading" role="status">
            <span>Finding key moments…</span>
            <button type="button" onclick={() => task.close()}>Cancel</button>
          </div>
        {:else if task.error}
          <p role="alert">{task.error}</p>
        {:else if task.result}
          <div class="result-title" aria-live="polite">
            {task.result.length
              ? 'Season ' + season + ' · Through episode ' + through
              : 'There are no descriptions for those episodes yet.'}
          </div>
          {#if task.result.length}
            <ol class="recap-lines">
              {#each task.result as entry (entry.episode.id)}
                <li>
                  <a
                    href={'#episode-' +
                      season +
                      '-' +
                      entry.episode.episode_number}
                    >E{entry.episode.episode_number} · {entry.episode.name}</a
                  >
                  <p>{entry.text}</p>
                </li>
              {/each}
            </ol>
          {/if}
        {:else}
          <small class="story-note"
            >On-device AI · First use loads about 39 MB. Your topic stays on
            this device.</small
          >
        {/if}
      {/if}
    </div>
  {/if}
</div>
