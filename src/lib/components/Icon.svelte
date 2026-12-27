<script lang="ts">
  let { name, size = 20 }: { name: string; size?: number } = $props();
  const paths: Record<string, string> = {
    mix: 'M3 10v4m4.5-9v14M12 2v20m4.5-15v10M21 9v6',
    shuffle:
      'M3 6h2c5 0 8 12 13 12h3m-3-3 3 3-3 3M3 18h2c2 0 3.5-2 4.8-3.6M14 9c1-1.5 2.5-3 4-3h3m-3-3 3 3-3 3',
    link: 'M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7',
    calendar: 'M4 5h16v16H4ZM8 3v4M16 3v4M4 10h16',
    globe:
      'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM3 12h18M12 3a18 18 0 0 1 0 18 18 18 0 0 1 0-18Z',
    search: 'm21 21-4.4-4.4M19 11a8 8 0 1 1-16 0 8 8 0 0 1 16 0',
    heart:
      'M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z',
    bookmark: 'M19 21l-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2Z',
    play: 'm8 4 13 8-13 8Z',
    check: 'm5 12 4 4L19 6',
    plus: 'M12 5v14M5 12h14',
    left: 'm15 18-6-6 6-6',
    right: 'm9 18 6-6-6-6',
    close: 'm6 6 12 12M6 18 18 6',
    user: 'M20 21v-2a7 7 0 0 0-14 0v2M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
    home: 'm3 10 9-7 9 7v11H3ZM9 21v-8h6v8',
    film: 'M3 3h18v18H3ZM7 3v18M17 3v18M3 8h4M3 16h4M17 8h4M17 16h4',
    tv: 'M3 7h18v14H3ZM7 2l5 5 5-5',
    menu: 'M3 6h18M3 12h18M3 18h18',
    star: 'm12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9Z',
    settings:
      'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM9.7 2h4.6l.5 2.6 1.8 1 2.5-.9 2.3 4-2 1.7v2.2l2 1.7-2.3 4-2.5-.9-1.8 1-.5 2.6H9.7l-.5-2.6-1.8-1-2.5.9-2.3-4 2-1.7v-2.2l-2-1.7 2.3-4 2.5.9 1.8-1 .5-2.6Z',
    logout: 'M9 3H3v18h6M9 12h12m-4-4 4 4-4 4',
    pause: 'M8 4v16M16 4v16',
    info: 'M12 11v6M12 7h.01M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0',
    clock: 'M12 6v6l4 2M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0',
    messages:
      'M15 9V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v11l3.5-3.5H9M11 9h8a2 2 0 0 1 2 2v10l-3.5-3.5H11a2 2 0 0 1-2-2V11a2 2 0 0 1 2-2Z'
  };
</script>

<svg
  width={size}
  height={size}
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  stroke-width="1.7"
  stroke-linecap="round"
  stroke-linejoin="round"
  aria-hidden="true"><path d={paths[name] || paths.info} /></svg
>
