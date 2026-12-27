<script lang="ts">
  import { page } from '$app/state';
  import type { PageProps } from './$types';
  import { mediaKey } from '#lib/types/media.ts';
  import MediaCard from '#lib/components/MediaCard.svelte';
  import StoryFinder from '#lib/components/StoryFinder.svelte';
  import { tick } from 'svelte';
  import Icon from '#lib/components/Icon.svelte';
  import SearchInput from '#lib/components/SearchInput.svelte';
  import { mixedSearchGenres, movieGenres, tvGenres } from '#lib/genres.ts';
  let { data }: PageProps = $props();
  let byStory = $state(false);
  async function tryStory() {
    byStory = true;
    await tick();
    document
      .querySelector<HTMLInputElement>('[data-story="search"] input')
      ?.focus();
  }
  function link(number: number) {
    const params = new URLSearchParams(page.url.search);
    params.set('page', String(number));
    return `/search?${params}`;
  }
</script>

<main
  id="main"
  class="page-container search-page"
  class:no-query={!data.q && !data.filtered}
>
  <h1 class="page-title">Discover something new</h1>
  <div class="story-types search-modes" role="group" aria-label="Search mode">
    <button aria-pressed={!byStory} onclick={() => (byStory = false)}
      ><Icon name="search" size={16} />Title</button
    >
    <button aria-pressed={byStory} onclick={tryStory}
      ><Icon name="mix" size={16} />AI Story</button
    >
  </div>
  {#if byStory}
    <StoryFinder mode="search" initial={data.q} />
  {:else}
    <form method="GET">
      <div class="search-form">
        <SearchInput value={data.q} /><button
          class="button primary"
          type="submit"><Icon name="search" />Search</button
        >
      </div>
      <details class="search-filter-disclosure" open={data.filtered}>
        <summary>Filters &amp; sorting</summary>
        <div class="filter-bar">
          <label
            >Type<select name="type" value={data.type}
              ><option value="multi">Movies &amp; TV shows</option><option
                value="movie">Movies</option
              ><option value="tv">TV shows</option></select
            ></label
          >
          <label
            >Release year<input
              name="year"
              type="number"
              min="1888"
              max="2100"
              value={data.year}
              placeholder="Any year"
            /></label
          >
          <label
            >Minimum rating<select name="rating" value={data.rating}
              ><option value={0}>Any rating</option
              >{#each [5, 6, 7, 8, 9] as rating}<option value={rating}
                  >{rating}+ / 10</option
                >{/each}</select
            ></label
          >
          <label
            >Sort by<select name="sortBy" value={data.sort}
              ><option value="">Recommended</option><option
                value="popularity.desc">Most popular</option
              ><option value="release_date.desc">Newest first</option><option
                value="release_date.asc">Oldest first</option
              ><option value="vote_average.desc">Top rated</option></select
            ></label
          >
          <label
            >Genre<select name="genre" value={data.selectedGenre || ''}
              ><option value="">All genres</option
              >{#each data.type === 'tv' ? tvGenres : data.type === 'movie' ? movieGenres : mixedSearchGenres as [id, name]}<option
                  value={id}>{name}</option
                >{/each}</select
            ></label
          >
          <label
            >Language<select name="language" value={data.language}
              ><option value="">All languages</option><option value="en"
                >English</option
              ><option value="ar">Arabic</option><option value="fr"
                >French</option
              ><option value="es">Spanish</option><option value="ko"
                >Korean</option
              ><option value="ja">Japanese</option><option value="hi"
                >Hindi</option
              ><option value="zh">Chinese</option><option value="de"
                >German</option
              ><option value="it">Italian</option></select
            ></label
          >
          {#if !data.q}<label
              >Country<select name="country" value={data.country}
                ><option value="">All countries</option><option value="US"
                  >United States</option
                ><option value="MA">Morocco</option><option value="GB"
                  >United Kingdom</option
                ><option value="FR">France</option><option value="KR"
                  >South Korea</option
                ><option value="JP">Japan</option><option value="IN"
                  >India</option
                ></select
              ></label
            >{/if}
          <button class="button secondary" type="submit">Apply filters</button
          >{#if data.filtered}<a
              class="button secondary"
              href={`/search?q=${encodeURIComponent(data.q)}&type=${data.type}`}
              >Clear filters</a
            >{/if}
        </div>
      </details>
    </form>
    {#if data.unavailable}<div class="empty-state" role="status">
        <h2>Search is temporarily unavailable</h2>
        <p>Please try again in a moment.</p>
      </div>
    {:else if data.q || data.filtered}<div class="section-heading">
        <h2>{data.q ? `Results for “${data.q}”` : 'Discover titles'}</h2>
      </div>
      {#if data.partial}<p class="muted" role="status">
          Some results are temporarily unavailable.
        </p>{/if}
      {#if data.scanLimit}<p class="muted">
          Filtered results cover the first {data.scanLimit} pages of each catalog.
        </p>{/if}
      {#if data.items.length}<div class="media-grid">
          {#each data.items as item (mediaKey(item))}<MediaCard {item} />{/each}
        </div>{:else}<div class="empty-state">
          <h2>
            {data.scanLimit
              ? 'No matches in the pages searched'
              : 'No matches found'}
          </h2>
          <p>Try a different title or remove a filter.</p>
          {#if data.q}<button class="button secondary" onclick={tryStory}
              >Search by story</button
            >{/if}
        </div>{/if}
      {#if data.totalPages > 1}<nav
          class="pagination"
          aria-label="Search result pages"
        >
          {#if data.page > 1}<a
              class="button secondary"
              href={link(data.page - 1)}>Previous</a
            >{/if}<span>Page {data.page} of {data.totalPages}</span
          >{#if data.page < data.totalPages}<a
              class="button secondary"
              href={link(data.page + 1)}>Next</a
            >{/if}
        </nav>{/if}
    {:else}<h2 class="search-trending-title">Trending Today</h2>
      <div class="media-grid">
        {#each data.sections
          .flatMap((section) => section.items)
          .slice(0, 20) as item (mediaKey(item))}<MediaCard {item} />{/each}
      </div>{/if}
  {/if}
</main>
