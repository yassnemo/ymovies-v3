<script lang="ts">
  import { onMount } from 'svelte';
  import { afterNavigate } from '$app/navigation';
  import { page } from '$app/state';
  import { useApp } from '#lib/state.ts';
  import { site } from '#lib/site.ts';
  import { useHoliday } from '#lib/holiday-context.ts';
  import type { HolidayId } from '#lib/holidays.ts';
  import Icon from './Icon.svelte';
  import HolidayArt, { type HolidayArtName } from './HolidayArt.svelte';
  import HolidayLights from './HolidayLights.svelte';
  const app = useApp();
  const holiday = useHoliday();
  const brandArt: Record<HolidayId, HolidayArtName> = {
    christmas: 'santa-hat',
    'new-year': 'sparkle',
    halloween: 'witch-hat',
    ramadan: 'crescent',
    eid: 'crescent'
  };
  let snowy = $derived(holiday()?.id === 'christmas');
  const { session } = app;
  let menu = $state(false);
  function closeMenu() {
    menu = false;
  }
  afterNavigate(closeMenu);
  $effect(() => {
    document.body.dataset.accountMenu = String(menu);
    return () => delete document.body.dataset.accountMenu;
  });
  let scrolled = $state(false);
  let nav = $state<HTMLElement>(null!);
  let pill = $state({ x: 0, width: 108 });
  const links = [
    ['/', 'Home', 'home'],
    ['/movies', 'Movies', 'film'],
    ['/tv', 'Shows', 'tv'],
    ['/mix', 'AI Mix', 'mix'],
    ['/my-list', 'My List', 'bookmark']
  ];
  let active = $derived(
    page.url.pathname === '/home'
      ? '/'
      : page.url.pathname.startsWith('/movie')
        ? '/movies'
        : page.url.pathname.startsWith('/tv') ||
            page.url.pathname.startsWith('/series')
          ? '/tv'
          : page.url.pathname.startsWith('/my-list') ||
              page.url.pathname.startsWith('/lists')
            ? '/my-list'
            : page.url.pathname
  );
  function measure() {
    const item = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (item) pill = { x: item.offsetLeft, width: item.offsetWidth };
  }
  $effect(() => {
    active;
    requestAnimationFrame(measure);
  });
  onMount(() => {
    const scroll = () => {
      scrolled = window.scrollY > 80;
    };
    const resize = new ResizeObserver(measure);
    if (nav) resize.observe(nav);
    window.addEventListener('scroll', scroll, { passive: true });
    scroll();
    measure();
    return () => {
      resize.disconnect();
      window.removeEventListener('scroll', scroll);
    };
  });
</script>

<svelte:window
  onkeydown={(event) => {
    if (event.key === 'Escape') menu = false;
  }}
/>
<header class="ym-navigation" class:scrolled>
  <div class="nav-brand-group">
    {#if active !== '/'}<button
        class="back-control"
        aria-label="Go back"
        onclick={() =>
          window.history.length > 1
            ? window.history.back()
            : window.location.assign('/')}
        ><Icon name="left" size={25} /></button
      >{/if}
    <a class="ym-brand" href="/" aria-label="YMovies home"
      ><img
        src="/images/landing/brand-mark.svg"
        alt="YMovies"
        width="42"
        height="44"
      />{#if holiday()}<HolidayArt
          name={brandArt[holiday()!.id]}
          class="brand-accessory {brandArt[holiday()!.id]}"
        />{/if}</a
    >
  </div>
  <nav class="ym-desktop-nav" aria-label="Main navigation" bind:this={nav}>
    <span
      class="active-nav-pill"
      style={'transform:translateX(' +
        pill.x +
        'px);width:' +
        pill.width +
        'px'}
    ></span>
    {#each links as [href, label, icon]}<a
        {href}
        class:active={active === href}
        aria-current={active === href ? 'page' : undefined}
        >{#if active === href}<Icon name={icon} size={15} />{/if}{label}</a
      >{/each}
    <span class="nav-divider"></span>
    <a
      class="nav-icon"
      class:active={active === '/search'}
      href="/search"
      aria-label="Search"><Icon name="search" size={21} /></a
    >
    <button
      class="nav-icon"
      class:active={menu || active === '/settings'}
      aria-label="Settings"
      aria-expanded={menu}
      onclick={() => (menu = !menu)}><Icon name="settings" size={20} /></button
    >
    {#if snowy}<HolidayArt name="snow-cap" class="holiday-snow-cap" />{/if}
    {#if holiday()}<HolidayLights />{/if}
  </nav>
  <a
    class="nav-round"
    href={site.author.contact}
    target="_blank"
    rel="noreferrer"
    aria-label="Contact and feedback"
    title="Contact and feedback"
    >{#if snowy}<HolidayArt
        name="snow-cap-round"
        class="holiday-snow-cap round"
      />{/if}<Icon name="messages" size={21} /></a
  >
</header>
<!-- Phones: the lights run along the top of the screen instead. -->
{#if holiday()}<HolidayLights variant="top" />{/if}
{#if menu}<button
    class="menu-dismiss"
    aria-label="Close account menu"
    onclick={() => (menu = false)}
  ></button>
  <nav class="ym-account-menu" aria-label="Account menu">
    <a href={$session ? '/profile' : '/signin'} onclick={closeMenu}
      ><Icon name="user" size={17} />{$session ? 'Your profile' : 'Login'}</a
    >
    <hr />
    <a href="/settings" onclick={closeMenu}
      ><Icon name="settings" size={17} />Settings</a
    >
    <a href="/my-list?tab=history" onclick={closeMenu}
      ><Icon name="clock" size={17} />Watch History</a
    >
    <a href="/my-list?tab=collections" onclick={closeMenu}
      ><Icon name="bookmark" size={17} />Collections</a
    >
    {#if $session}<button
        onclick={async () => {
          await app.auth().signOut();
          menu = false;
        }}><Icon name="logout" size={17} />Sign out</button
      >{/if}
  </nav>{/if}
<nav class="ym-mobile-nav mobile-nav" aria-label="Mobile navigation">
  {#each links as [href, label, icon]}<a
      {href}
      class:active={active === href}
      aria-current={active === href ? 'page' : undefined}
      aria-label={label}><Icon name={icon} size={23} /></a
    >{/each}
  <a href="/search" class:active={active === '/search'} aria-label="Search"
    ><Icon name="search" size={24} /></a
  >
  <button
    aria-label="Settings"
    class:active={menu || active === '/settings'}
    aria-expanded={menu}
    onclick={() => (menu = !menu)}><Icon name="settings" size={23} /></button
  >
  {#if snowy}<HolidayArt name="snow-cap" class="holiday-snow-cap" />{/if}
</nav>
