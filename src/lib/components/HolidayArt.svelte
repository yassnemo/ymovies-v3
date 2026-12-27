<script lang="ts" module>
  export type HolidayArtName =
    | 'santa-hat'
    | 'witch-hat'
    | 'sparkle'
    | 'crescent'
    | 'lantern'
    | 'bat'
    | 'snowflake'
    | 'snow-cap'
    | 'snow-cap-round';
</script>

<script lang="ts">
  // Small inline drawings for the holiday themes: no image requests. The
  // snow caps sit on the navigation pill and the round button; the pill's cap
  // stretches to its width and droops over the rounded ends.
  let {
    name,
    class: className = ''
  }: { name: HolidayArtName; class?: string } = $props();
  const id = $props.id();
</script>

{#if name === 'santa-hat'}<svg
    class={className}
    viewBox="0 0 32 28"
    aria-hidden="true"
    ><path
      d="M5 21C6.5 12 12 4.5 20.5 4.2c5-.2 8 3.3 7.6 8.3-1.9-2.6-4.6-3.5-7-2.4-3.6 1.7-4.6 6.3-4.8 10.9Z"
      fill="#d62a45"
    /><path
      d="M20.5 4.2c5-.2 8 3.3 7.6 8.3-1.2-1.6-2.7-2.6-4.3-2.8"
      fill="none"
      stroke="#0003"
      stroke-width="1.2"
    /><rect
      x="2.5"
      y="19"
      width="18"
      height="6.5"
      rx="3.25"
      fill="#f4f4f4"
    /><circle cx="28" cy="13.2" r="3.4" fill="#f4f4f4" /></svg
  >{:else if name === 'witch-hat'}<svg
    class={className}
    viewBox="0 0 32 28"
    aria-hidden="true"
    ><path
      d="M9 22.5 15.2 3.4c.7-2 3.2-1.8 3.7.3l4.6 18.8Z"
      fill="#5b3d80"
      stroke="#a07ad0"
      stroke-width=".9"
      stroke-linejoin="round"
    /><rect
      x="9.6"
      y="17.6"
      width="13.4"
      height="3.2"
      rx="1"
      fill="#ff7a1a"
    /><ellipse
      cx="16"
      cy="23.4"
      rx="14.5"
      ry="3.6"
      fill="#46305f"
      stroke="#a07ad0"
      stroke-width=".9"
    /></svg
  >{:else if name === 'sparkle'}<svg
    class={className}
    viewBox="0 0 24 24"
    aria-hidden="true"
    ><path
      d="M12 1c.9 6.6 3.4 9.1 11 11-7.6 1.9-10.1 4.4-11 11-.9-6.6-3.4-9.1-11-11 7.6-1.9 10.1-4.4 11-11Z"
      fill="currentColor"
    /></svg
  >{:else if name === 'crescent'}<svg
    class={className}
    viewBox="0 0 24 24"
    aria-hidden="true"
    ><defs
      ><mask id={id + '-cut'}
        ><rect width="24" height="24" fill="#fff" /><circle
          cx="14.6"
          cy="9.6"
          r="7.6"
          fill="#000"
        /></mask
      ></defs
    ><circle
      cx="10.5"
      cy="12.5"
      r="9"
      fill="currentColor"
      mask="url(#{id}-cut)"
    /><path
      d="M19 12.2c.3 2 1.1 2.9 3 3.2-1.9.3-2.7 1.2-3 3.2-.3-2-1.1-2.9-3-3.2 1.9-.3 2.7-1.2 3-3.2Z"
      fill="currentColor"
    /></svg
  >{:else if name === 'lantern'}<svg
    class={className}
    viewBox="0 0 24 40"
    aria-hidden="true"
    ><circle
      cx="12"
      cy="2.6"
      r="2"
      fill="none"
      stroke="#e9c46a"
      stroke-width="1.2"
    /><path d="M7 9.5c0-2.8 2.2-5 5-5s5 2.2 5 5Z" fill="#e9c46a" /><path
      d="M5.5 9.5h13l-1.8 3H7.3Z"
      fill="#c9a24a"
    /><path
      d="M7.3 12.5h9.4l2.3 7.5-2.3 9.5H7.3L5 20Z"
      fill="#ffd77a"
      fill-opacity=".9"
    /><path
      d="M7.3 12.5h9.4l2.3 7.5-2.3 9.5H7.3L5 20ZM12 12.5v17M5 20h14"
      fill="none"
      stroke="#b08a3a"
      stroke-width="1.1"
      stroke-linejoin="round"
    /><path d="M7.3 29.5h9.4l-1.6 3H8.9Z" fill="#c9a24a" /><path
      d="M10.4 32.5h3.2L12 37.5Z"
      fill="#e9c46a"
    /></svg
  >{:else if name === 'bat'}<svg
    class={className}
    viewBox="0 0 40 20"
    aria-hidden="true"
    ><path
      d="M20 6.5c1.2 0 2.1.7 2.5 1.8l1-2.6.4 3c3-3.6 8.4-5 15.1-3.4-3 1.2-4.6 3.6-4.6 6.5-2-1.6-4.7-1.4-6.4.6-1.6-1.5-3.6-1.3-4.8.5L20 16l-3.2-3.1c-1.2-1.8-3.2-2-4.8-.5-1.7-2-4.4-2.2-6.4-.6 0-2.9-1.6-5.3-4.6-6.5 6.7-1.6 12.1-.2 15.1 3.4l.4-3 1 2.6c.4-1.1 1.3-1.8 2.5-1.8Z"
      fill="currentColor"
    /></svg
  >{:else if name === 'snowflake'}<svg
    class={className}
    viewBox="0 0 24 24"
    aria-hidden="true"
    ><path
      d="M12 2v20M3.34 7l17.32 10M3.34 17l17.32-10M9.82 3.46 12 5.8l2.18-2.34M3.51 9.62l3.12-.72-.94-3.06M5.69 18.16l.94-3.06-3.12-.72M14.18 20.54 12 18.2l-2.18 2.34M20.49 14.38l-3.12.72.94 3.06M18.31 5.84l-.94 3.06 3.12.72"
      fill="none"
      stroke="currentColor"
      stroke-width="1.8"
      stroke-linecap="round"
      stroke-linejoin="round"
    /></svg
  >{:else if name === 'snow-cap'}<svg
    class={className}
    viewBox="0 0 480 13"
    preserveAspectRatio="none"
    aria-hidden="true"
    ><defs
      ><linearGradient id={id + '-snow'} x1="0" y1="0" x2="0" y2="1"
        ><stop offset=".55" stop-color="#fff" /><stop
          offset="1"
          stop-color="#dfe8f2"
        /></linearGradient
      ></defs
    ><path
      d="M0 12.6C2.5 9.6 8 6.4 16 5.6H29.8Q36.9 -1.6 44.1 5.6H52.7Q66.5 1.7 80.3 5.6Q94.5 1.5 108.7 5.6Q117.7 -0.3 126.7 5.6H133.7Q143.2 -0.5 152.8 5.6Q163.6 1.6 174.5 5.6H179.9Q198.3 2.3 216.8 5.6Q227.5 -2.1 238.3 5.6Q246.3 -0.6 254.3 5.6Q269.3 -3.6 284.4 5.6Q299.5 -2.6 314.7 5.6H322.2Q329.7 0.3 337.3 5.6H348.9Q356.2 0.7 363.5 5.6Q376 -3.4 388.6 5.6Q404.7 1 420.8 5.6H426.2Q437.8 -3.2 449.4 5.6H464C472 6.4 477.5 9.6 480 12.6C476.5 10.2 471.5 8.4 464 8H16C8.5 8.4 3.5 10.2 0 12.6Z"
      fill="url(#{id}-snow)"
    /><path
      d="M0 12.6C3.5 10.2 8.5 8.4 16 8h448c7.5.4 12.5 2.2 16 4.6"
      fill="none"
      stroke="#9fb3c8"
      stroke-width="1"
      vector-effect="non-scaling-stroke"
    /></svg
  >{:else if name === 'snow-cap-round'}<svg
    class={className}
    viewBox="0 0 54 14"
    aria-hidden="true"
    ><path
      d="M10 12a27 27 0 0 1 34 0c-2-4.4-6.8-8.2-12.8-8.5Q28.6.4 25.6 3.1 20.4 1.6 16.6 4.7 13.6 6.6 10 12Z"
      fill="#fbfdff"
    /><path
      d="M10 12a27 27 0 0 1 34 0"
      fill="none"
      stroke="#9fb3c8"
      stroke-width="1"
    /></svg
  >{/if}
