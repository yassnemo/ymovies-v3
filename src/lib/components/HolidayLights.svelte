<script lang="ts">
  // String lights: a wire that sags between anchors (percent of the width),
  // with a pair of bulbs at the bottom of some sags. "pill" hangs under the
  // desktop navigation; "top" runs along the top of the screen on phones, with
  // the bulbs between the logo and the contact icon. The holiday picks the
  // colours and each bulb dims now and then on its own rhythm (holidays.css).
  let { variant = 'pill' }: { variant?: 'pill' | 'top' } = $props();
  const layouts = {
    pill: {
      anchors: [2.6, 16.3, 29.9, 43.4, 56.8, 70.2, 83.7, 97.4],
      lit: [0, 1, 2, 3, 4, 5, 6],
      spread: 14
    },
    top: {
      anchors: [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100],
      lit: [3, 4, 5, 6, 7],
      spread: 12
    }
  };
  let layout = $derived(layouts[variant]);
  let sags = $derived(
    layout.anchors.slice(1).map((x, n) => (layout.anchors[n] + x) / 2)
  );
  let wire = $derived(
    layout.anchors
      .slice(1)
      .reduce(
        (path, x, n) => path + `Q${sags[n]} 7 ${x} 1`,
        `M${layout.anchors[0]} 1`
      )
  );
  // Fixed, uneven timings: same markup on the server and in the browser.
  let bulbs = $derived(
    layout.lit.flatMap((sag, pair) =>
      ['-', '+'].map((side, n) => {
        const index = pair * 2 + n;
        return {
          left: `calc(${sags[sag]}% ${side} ${layout.spread}px)`,
          duration: (2.6 + ((index * 7) % 11) * 0.29).toFixed(2) + 's',
          delay: '-' + (((index * 5) % 13) * 0.41).toFixed(2) + 's'
        };
      })
    )
  );
</script>

<span class="holiday-lights {variant}" aria-hidden="true"
  ><svg viewBox="0 0 100 8" preserveAspectRatio="none"><path d={wire} /></svg
  >{#each bulbs as bulb}<i
      class="holiday-bulb"
      style:left={bulb.left}
      style:--twinkle={bulb.duration}
      style:--twinkle-delay={bulb.delay}
    ></i>{/each}</span
>
