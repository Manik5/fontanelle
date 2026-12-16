<script>
  let { name, size = 20 } = $props();
  const paths = {
    map: 'M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2ZM9 3v16m6-14v16',
    back: 'M20 12H4m7-7-7 7 7 7',
    heart: 'M20.5 4.8a5.6 5.6 0 0 0-8 .2L12 5.6l-.6-.6a5.6 5.6 0 0 0-8 7.9L12 21l8.6-8.1a5.6 5.6 0 0 0-.1-8.1Z',
    compass: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM16.7 7.3l-2.9 6.5-6.5 2.9 2.9-6.5Z',
    next: 'M20 5v14M5 5l10 7-10 7Z',
    pair: 'M8 5H6a5 5 0 0 0 0 10h2m8-6h2a5 5 0 0 1 0 10h-2M7 12h10',
    search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6',
    close: 'M6 6l12 12M6 18 18 6',
    info: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 11v5m0-9v.3',
    locate: 'M19 12a7 7 0 1 1-14 0 7 7 0 1 1 14 0ZM12 2v3m0 14v3M2 12h3m14 0h3M14 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z',
    pin: 'M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
    walk: 'M16 4a1.6 1.6 0 1 1-3.2 0A1.6 1.6 0 1 1 16 4ZM5 13l1.5-4 5-2 3 4 4.5 1M12 7l-2 7 4 2.5 1 5.5m-6-5-1.5 3L4 22',
    share: 'M12 15V2m-5 5 5-5 5 5M6 10H4a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h16a1 1 0 0 0 1-1v-9a1 1 0 0 0-1-1h-2',
    navigate: 'M21 3 3 10.5l8 2.5 2.5 8L21 3Z',
    edit: 'M15 5l4 4M4 20l5-1L21 7a2.8 2.8 0 0 0-4-4L5 15Z',
    plus: 'M4 12h16M12 4v16', minus: 'M4 12h16', chevron: 'm9 6 6 6-6 6',
    up: 'm6 15 6-6 6 6', down: 'm6 9 6 6 6-6', clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 7v5l3 2'
  };
</script>

<svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
  stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path d={paths[name]} />
</svg>
