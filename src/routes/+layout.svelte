<script lang="ts">
  import {
    onDestroy,
    onMount,
    setContext,
    untrack,
    type Snippet
  } from 'svelte';
  import { page } from '$app/state';
  import { afterNavigate, onNavigate } from '$app/navigation';
  import { trackPageView } from '#lib/analytics.ts';
  import { APP_STATE, createAppState } from '#lib/state.ts';
  import {
    HOLIDAY_COOKIE,
    activeHoliday,
    holidayOn,
    parseHolidayPreview,
    type HolidayState
  } from '#lib/holidays.ts';
  import { provideHoliday } from '#lib/holiday-context.ts';
  import Navbar from '#lib/components/Navbar.svelte';
  import Footer from '#lib/components/Footer.svelte';
  import Icon from '#lib/components/Icon.svelte';
  import AmbientBackground from '#lib/components/AmbientBackground.svelte';
  import Seo from '#lib/components/Seo.svelte';
  import '#lib/styles/base.css';
  import '#lib/styles/catalog.css';
  import '#lib/styles/motion.css';
  import '#lib/styles/hero-background.css';
  import '#lib/styles/holidays.css';
  let {
    data,
    children
  }: {
    data: { supabase: { url: string; key: string }; holiday: HolidayState };
    children: Snippet;
  } = $props();
  const app = createAppState(untrack(() => data.supabase));
  setContext(APP_STATE, app);
  const { notice, preferences, ready } = app;
  // The server matched the date in UTC; re-check in the viewer's time zone.
  let today = $state(untrack(() => data.holiday.today));
  onMount(() => (today = holidayOn(new Date())));
  let holiday = $derived(
    activeHoliday({
      today,
      // Until preferences load, follow the cookie the server rendered with.
      enabled: $ready
        ? $preferences.appSettings.holidayThemes !== false
        : data.holiday.enabled,
      preview: parseHolidayPreview(page.url.searchParams.get('holiday'))
    })
  );
  provideHoliday(() => holiday);
  $effect(() => {
    const appearance = $preferences.appSettings;
    const root = document.documentElement;
    root.dataset.appReady = String($ready);
    root.dataset.reducedMotion = String(appearance.reduceMotion === true);
    root.dataset.holiday = holiday?.id ?? '';
    const accents: Record<string, string> = {
      green: '#95ff50',
      violet: '#c5a0ff',
      red: '#ff6371'
    };
    // A chosen theme wins; the default leaves the accent to the stylesheet,
    // which a holiday theme overrides.
    const accent = accents[String(appearance.theme)];
    for (const [name, value] of [
      ['--ym-accent', accent],
      ['--ym-accent-text', '#000'],
      ['--ym-accent-hover', '#fff']
    ])
      if (accent) root.style.setProperty(name, value);
      else root.style.removeProperty(name);
  });
  // Mirror the holiday choice into a cookie so the server renders it too.
  $effect(() => {
    if (!$ready) return;
    const off = $preferences.appSettings.holidayThemes === false;
    if (off === document.cookie.split('; ').includes(HOLIDAY_COOKIE + '=off'))
      return;
    document.cookie =
      `${HOLIDAY_COOKIE}=${off ? 'off; max-age=31536000' : '; max-age=0'}` +
      `; path=/; samesite=lax${location.protocol === 'https:' ? '; secure' : ''}`;
  });
  let scrollPosition = $state(0);
  onMount(() => app.init());
  afterNavigate(({ to }) => {
    if (to) trackPageView(to.url, document.title);
  });
  let activeTransition: ViewTransition | undefined;
  onDestroy(() => activeTransition?.skipTransition());
  onNavigate((navigation) => {
    // Finish an interrupted fade before capturing the next page.
    activeTransition?.skipTransition();
    if (
      !document.startViewTransition ||
      document.hidden ||
      navigation.from?.url.pathname === navigation.to?.url.pathname ||
      $preferences.appSettings.reduceMotion ||
      matchMedia('(prefers-reduced-motion: reduce)').matches
    )
      return;
    return new Promise<void>((resolve) => {
      try {
        const transition = document.startViewTransition(async () => {
          // Release navigation immediately; never wait for the animation.
          resolve();
          await navigation.complete;
        });
        activeTransition = transition;
        // A failed/skipped snapshot must never hold up the router.
        void transition.ready.catch(() => resolve());
        void transition.finished
          .catch(() => {})
          .finally(() => {
            if (activeTransition === transition) activeTransition = undefined;
          });
      } catch {
        resolve();
      }
    });
  });
  let ambient = $derived(
    /^\/(search|my-list|lists|settings|profile)(\/|$)/.test(page.url.pathname)
  );
  let chrome = $derived(
    !/^\/(signin|signup|reset-password|confirm-reset-password|verify-email|verify-success|auth)(\/|$)/.test(
      page.url.pathname
    )
  );
</script>

<svelte:window bind:scrollY={scrollPosition} />

<Seo url={page.url} data={page.data} status={page.status} />
{#if chrome}{#if ambient}<AmbientBackground />{:else}<div
      class="catalog-ambient"
      aria-hidden="true"
    ></div>{/if}<a class="skip-link" href="#main">Skip to content</a><Navbar
  />{/if}
<div class="route-content" class:app-content={chrome}>{@render children()}</div>
{#if chrome}<Footer />{/if}
{#if chrome && scrollPosition > 600}<button
    class="back-to-top"
    aria-label="Back to top"
    onclick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
    ><Icon name="left" size={23} /></button
  >{/if}
<div class="toast-container" aria-live="polite">
  {#if $notice}<div class="toast">
      <p>{$notice}</p>
      <button
        class="icon-button"
        aria-label="Dismiss notification"
        onclick={() => notice.set('')}><Icon name="close" size={16} /></button
      >
    </div>{/if}
</div>
