<script lang="ts">
  import { useHoliday } from '#lib/holiday-context.ts';
  import HolidayArt from './HolidayArt.svelte';
  // Decorations over the top of the homepage. CSS animations on transform and
  // opacity only, paused while scrolled out of view; reduced motion hides the
  // moving pieces (see holidays.css).
  const holiday = useHoliday();
  let id = $derived(holiday()?.id);
  // Seeded positions (mulberry32), so server and browser render the same markup.
  function pieces(count: number, seed: number) {
    let state = seed;
    const random = () => {
      state = (state + 0x6d2b79f5) | 0;
      let t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    return Array.from({ length: count }, () => ({
      x: random(),
      y: random(),
      size: random(),
      speed: random(),
      phase: random()
    }));
  }
  const flakes = pieces(56, 25);
  const crystals = pieces(4, 7);
  const confetti = pieces(42, 31);
  const stars = pieces(10, 1);
  const confettiColors = [
    '#f5c451',
    '#fff3c4',
    '#ffd57a',
    '#c9a227',
    '#f4f4f4'
  ];
  let paused = $state(false);
  function watchVisibility(scene: HTMLElement) {
    const observer = new IntersectionObserver(([entry]) => {
      paused = !entry.isIntersecting;
    });
    observer.observe(scene);
    return () => observer.disconnect();
  }
</script>

{#if id}<div
    class="holiday-scene"
    class:paused
    data-scene={id}
    aria-hidden="true"
    {@attach watchVisibility}
  >
    {#if id === 'christmas'}{#each flakes as flake}<i
          class="holiday-flake"
          style:left="{(flake.x * 100).toFixed(2)}%"
          style:--size="{(2 + flake.size * 4).toFixed(1)}px"
          style:--drift="{(-30 + flake.phase * 60).toFixed(0)}px"
          style:--opacity={(0.5 + flake.y * 0.45).toFixed(2)}
          style:animation-duration="{(9 + flake.speed * 10).toFixed(1)}s"
          style:animation-delay="-{(flake.phase * 19).toFixed(1)}s"
        ></i>{/each}{#each crystals as crystal}<span
          class="holiday-crystal"
          style:left="{(6 + crystal.x * 88).toFixed(2)}%"
          style:--size="{(11 + crystal.size * 7).toFixed(1)}px"
          style:--drift="{(-40 + crystal.phase * 80).toFixed(0)}px"
          style:animation-duration="{(15 + crystal.speed * 8).toFixed(1)}s"
          style:animation-delay="-{(crystal.y * 23).toFixed(1)}s"
          ><HolidayArt name="snowflake" /></span
        >{/each}{:else if id === 'new-year'}{#each confetti as piece, n}<i
          class="holiday-confetti"
          style:left="{(piece.x * 100).toFixed(2)}%"
          style:--spin="{(360 + piece.phase * 540).toFixed(0)}deg"
          style:--drift="{(-60 + piece.size * 120).toFixed(0)}px"
          style:width="{(6 + piece.size * 3).toFixed(1)}px"
          style:height="{(10 + piece.y * 4).toFixed(1)}px"
          style:background={confettiColors[n % confettiColors.length]}
          style:animation-duration="{(2.8 + piece.speed * 1.8).toFixed(2)}s"
          style:animation-delay="{(0.1 + piece.phase * 1.1).toFixed(2)}s"
        ></i>{/each}{#each stars as star}<span
          class="holiday-twinkle"
          style:left="{(4 + star.x * 92).toFixed(2)}%"
          style:top="{(6 + star.y * 34).toFixed(2)}%"
          style:--size="{(7 + star.size * 9).toFixed(1)}px"
          style:animation-delay="-{(star.phase * 4).toFixed(2)}s"
          ><HolidayArt name="sparkle" /></span
        >{/each}{:else if id === 'halloween'}<span class="holiday-glow"
      ></span>{#each [0, 1, 2] as bat}<span class="holiday-bat" data-bat={bat}
          ><HolidayArt name="bat" /></span
        >{/each}{:else}<span class="holiday-glow"
      ></span>{#each [0, 1, 2] as lantern}<span
          class="holiday-lantern"
          data-lantern={lantern}><HolidayArt name="lantern" /></span
        >{/each}{#each stars as star}<span
          class="holiday-twinkle"
          style:left="{(4 + star.x * 92).toFixed(2)}%"
          style:top="{(6 + star.y * 34).toFixed(2)}%"
          style:--size="{(7 + star.size * 9).toFixed(1)}px"
          style:animation-delay="-{(star.phase * 4).toFixed(2)}s"
          ><HolidayArt name="sparkle" /></span
        >{/each}{/if}
  </div>{/if}
