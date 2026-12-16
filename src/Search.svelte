<script>
  import { onDestroy, tick } from 'svelte';
  import { suggestTowns, searchAddresses } from './lib/search.js';
  import { language, t } from './lib/i18n.js';
  import Icon from './Icon.svelte';

  let { towns, origin, choose, online } = $props();
  const label = $derived(online ? t.search : t.findTown);
  let query = $state('');
  let open = $state(false);
  let active = $state(-1);
  let addresses = $state.raw([]);
  let status = $state('');
  let field;
  let request;
  let timer;

  const cities = $derived(suggestTowns(towns, query, 4));
  const options = $derived([...cities, ...addresses]);
  const expanded = $derived(open && (options.length > 0 || !!status));

  $effect(() => {
    if (expanded) field.scrollIntoView({ block: 'center' });
  });

  function stop() {
    clearTimeout(timer);
    request?.abort();
    active = -1;
    status = '';
    addresses = [];
  }

  function close() {
    stop();
    open = false;
  }

  function type(value) {
    stop();
    query = value;
    open = true;
    if (!online && query.trim().length >= 2) status = t.notFound;
    if (online && query.trim().length >= 3) {
      status = t.searching;
      timer = setTimeout(() => lookup(false), 400);
    }
  }

  async function lookup(submit) {
    if (submit) stop();
    const text = query.trim();
    if (!text) return;
    status = t.searching;
    const controller = request = new AbortController();
    const timeout = setTimeout(() => controller.abort('timeout'), 8000);
    try {
      const results = await searchAddresses(text, origin, language, controller.signal);
      if (controller.signal.aborted) return;
      addresses = results;
      status = options.length ? '' : t.notFound;
      if (submit && options.length) select(options[0]);
    } catch {
      if (!controller.signal.aborted || controller.signal.reason === 'timeout') status = t.searchFailed;
    } finally {
      clearTimeout(timeout);
    }
  }

  function select(option) {
    choose(option);
    query = '';
    field.blur();
    close();
  }

  function submit(event) {
    event.preventDefault();
    if (options.length) select(options[Math.max(active, 0)]);
    else {
      open = true;
      if (online) lookup(true);
      else status = t.notFound;
    }
  }

  async function keyboard(event) {
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
      field.blur();
    }
    if (!['ArrowDown', 'ArrowUp'].includes(event.key) || !options.length) return;
    event.preventDefault();
    open = true;
    if (event.key === 'ArrowDown') active = (active + 1) % options.length;
    else active = active <= 0 ? options.length - 1 : active - 1;
    await tick();
    document.getElementById('option-' + active)?.scrollIntoView({ block: 'nearest' });
  }

  onDestroy(() => {
    clearTimeout(timer);
    request?.abort();
  });
</script>

<form class="search" role="search" onsubmit={submit}>
  <button type="submit" aria-label={t.go} onpointerdown={(e) => e.preventDefault()}><Icon name="search" size={21}/></button>
  <input type="text" role="combobox" aria-autocomplete="list" aria-expanded={expanded}
    aria-label={label} aria-controls="matches" aria-activedescendant={active >= 0 ? 'option-' + active : undefined}
    placeholder={label} value={query} bind:this={field} autocomplete="off" enterkeyhint="search"
    oninput={(event) => type(event.currentTarget.value)} onfocus={() => type(query)} onblur={close} onkeydown={keyboard}>
  {#if query}
    <button type="button" aria-label={t.clear} onpointerdown={(e) => e.preventDefault()}
      onclick={() => { type(''); field.focus(); }}><Icon name="close"/></button>
  {/if}
  <div class="suggestions" hidden={!expanded}>
    <ul role="listbox" id="matches" aria-label={label}>
      {#each options as option, i}
        <li role="option" aria-selected={i === active} id={'option-' + i}>
          <button type="button" tabindex="-1" onpointerdown={(e) => e.preventDefault()} onclick={() => select(option)}>
            <Icon name="pin" size={18}/>{option.label}
          </button>
        </li>
      {/each}
    </ul>
    {#if status && !options.length}<p role="status">{status}</p>{/if}
  </div>
</form>
