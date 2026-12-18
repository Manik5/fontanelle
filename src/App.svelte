<script>
  import { onMount, untrack } from 'svelte';
  import { createMap, PIN_HTML } from './lib/map.js';
  import { distance, nearest, formatDistance, linkedPlace, placeHash, nextPlace, pairPlaces } from './lib/geo.js';
  import { nameOf, kindOf, walkText, factsOf, directionsUrl, photoOf } from './lib/place.js';
  import { language, t } from './lib/i18n.js';
  import { loadPreferences, savePreferences } from './lib/preferences.js';
  import Home from './Home.svelte';
  import Compass from './Compass.svelte';
  import Search from './Search.svelte';
  import Icon from './Icon.svelte';

  const android = import.meta.env.MODE === 'android';
  let origin = $state.raw(null);
  let view = $state('home');
  let places = $state.raw([]);
  let towns = $state.raw([]);
  let loaded = $state(false);
  const prefs = $state(loadPreferences());
  const savedOnly = $derived(view === 'favorites');
  let area = $state.raw(null);
  let skipped = $state.raw([]);
  let pairedWith = $state.raw(null);
  let position = $state.raw(null);
  const pairs = $derived(view === 'map' && prefs.pairs);
  const fountains = $derived(view === 'home' || pairs || prefs.fountains);
  const toilets = $derived(view === 'home' || pairs || prefs.toilets);
  let selected = $state.raw(null);
  const home = $derived(view === 'home' && !selected);
  let expanded = $state(false);
  let online = $state(navigator.onLine);
  let locating = $state(false);
  let mapError = $state(false);
  let message = $state('');
  let shareLink = $state('');
  let map = $state.raw(null);
  let mapElement = $state();
  let info;
  let list = $state();
  let locationRequest = 0;
  let messageTimer;

  const partners = $derived(pairPlaces(places));
  const favorites = $derived(prefs.favorites.map((hash) => linkedPlace(places, hash)).filter(Boolean));
  const shown = $derived(pairs ? [...partners.keys()] :
    (savedOnly ? favorites : places).filter((place) => place[2] === 'f' ? fountains : toilets));
  const stops = $derived(pairs ? shown.filter((place) => place[2] === 't') : shown);
  const rows = $derived(origin ? nearest(stops, origin.lat, origin.lon, savedOnly ? stops.length : 20)
    : savedOnly ? stops.map((place) => ({ place })) : []);
  const favorite = $derived(selected && favorites.includes(selected));
  const partner = $derived(selected && fountains && toilets ? pairedWith ?? partners.get(selected) : null);
  const alternative = $derived(selected && nextPlace(pairs ? shown : places, selected, skipped, position));
  const fountainCount = $derived(places.filter((place) => place[2] === 'f').length);
  const full = $derived(!online || (expanded && !selected));

  function notify(text) {
    clearTimeout(messageTimer);
    message = text;
    messageTimer = setTimeout(() => message = '', 5500);
  }

  function persist() {
    if (!savePreferences(prefs)) notify(t.noStorage);
  }

  function toggleFavorite() {
    const hash = placeHash(places, selected);
    prefs.favorites = favorite ? prefs.favorites.filter((item) => item !== hash) : [...prefs.favorites, hash];
    if (savedOnly) select(null);
    persist();
  }

  function setFilter(key, value) {
    if (pairs) {
      prefs.fountains = prefs.toilets = true;
      prefs.pairs = false;
    }
    prefs[key] = value;
    persist();
  }

  function leaveFavorites() {
    view = 'map';
    prefs.pairs = false;
    history.replaceState(null, '', '#map');
  }

  function togglePairs() {
    if (savedOnly) leaveFavorites();
    prefs.pairs = !pairs;
    select(null);
    persist();
  }

  function goHome() {
    history.replaceState(null, '', location.pathname + location.search);
    openLink();
  }

  function select(place, companion = null, historyOfSkips = []) {
    skipped = historyOfSkips;
    pairedWith = companion;
    position = null;
    selected = place;
    shareLink = '';
    if (view === 'home' && location.hash && places.length && linkedPlace(places, location.hash) !== place) {
      history.replaceState(null, '', place ? placeHash(places, place) : location.pathname + location.search);
    }
  }

  function selectPartner() {
    if (savedOnly && !favorites.includes(partner.place)) leaveFavorites();
    select(partner.place, { place: selected, metres: partner.metres });
  }

  function tryNext() {
    const next = alternative.place;
    if (savedOnly && !favorites.includes(next)) leaveFavorites();
    select(next, null, [...skipped, selected]);
  }

  function updatePosition(point) {
    position = point;
    if (point && !origin?.label) origin = { lat: point.lat, lon: point.lon, label: '' };
  }

  function openLink() {
    const hash = location.hash;
    view = hash === '#map' ? 'map' : hash === '#favorites' ? 'favorites' : 'home';
    expanded = savedOnly;
    const place = view === 'home' && hash ? linkedPlace(places, hash) : null;
    if (hash && view === 'home' && !place && places.length) notify(t.missing);
    select(place);
  }

  function choose(point) {
    locationRequest++;
    locating = false;
    message = '';
    expanded = false;
    select(null);
    origin = point;
    list?.scrollTo(0, 0);
    if (home) window.scrollTo(0, 0);
  }

  function viewItaly() {
    locationRequest++;
    locating = false;
    expanded = false;
    select(null);
    map.italy();
  }

  function locate(initial = false) {
    const id = ++locationRequest;
    locating = true;
    function failed() {
      if (id !== locationRequest) return;
      locating = false;
      if (!initial) notify(t.noLocation);
    }
    if (!navigator.geolocation) return failed();
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      if (id !== locationRequest) return;
      locating = false;
      const point = { lat: coords.latitude, lon: coords.longitude, label: '' };
      if (initial) origin = point;
      else choose(point);
    }, failed, { enableHighAccuracy: true, timeout: 10000 });
  }

  async function share(place) {
    const base = android ? 'https://manik5.github.io/fontanelle/' : location.origin + location.pathname;
    const url = base + placeHash(places, place);
    if (navigator.share) {
      try {
        await navigator.share({ title: nameOf(place), url });
        return;
      } catch (error) {
        if (error.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      notify(t.linkCopied);
    } catch {
      shareLink = url;
    }
  }

  async function loadData(file) {
    const response = await fetch('data/' + file + '.json');
    if (!response.ok) throw new Error(file);
    const data = await response.json();
    if (!Array.isArray(data) || !data.length) throw new Error(file);
    return data;
  }

  async function loadPlaces() {
    loaded = false;
    try {
      places = await loadData('points');
      openLink();
    } finally {
      loaded = true;
    }
  }

  function updateOnline() {
    online = navigator.onLine;
    if (online && !places.length) loadPlaces().catch(() => notify(t.noData));
  }

  function keydown(event) {
    if (event.key !== 'Escape' || event.defaultPrevented) return;
    if (info.open) info.close();
    else if (selected) select(null);
    else if (expanded) expanded = false;
    else if (!home) goHome();
    else return;
    event.preventDefault();
  }

  onMount(() => {
    document.documentElement.lang = language;
    openLink();
    loadPlaces().catch(() => notify(t.noData));
    loadData('towns').then((data) => towns = data).catch(() => notify(t.searchFailed));
    locate(true);
    return () => {
      locationRequest++;
      clearTimeout(messageTimer);
    };
  });

  $effect(() => {
    if (!mapElement) return;
    const activeMap = createMap(mapElement, untrack(() => origin), select,
      (value) => mapError = value, (point) => area = point);
    map = activeMap;
    return () => {
      activeMap.destroy();
      map = null;
      area = null;
      mapError = false;
    };
  });

  $effect(() => {
    if (selected && !(selected[2] === 'f' ? fountains : toilets)) select(null);
  });
  $effect(() => {
    map?.show(shown, !fountains);
    untrack(() => list?.scrollTo(0, 0));
  });
  $effect(() => {
    if (origin) map?.setOrigin(origin, untrack(() => !selected));
  });
  $effect(() => {
    map?.select(selected);
  });
</script>

<svelte:window ononline={updateOnline} onoffline={updateOnline} onhashchange={openLink} onkeydown={keydown}/>

{#snippet dataStatus()}
  {#if !loaded}
    <p class="empty" role="status">{t.loading}</p>
  {:else}
    <p class="empty">{t.noData} <button type="button" onclick={() => loadPlaces().catch(() => notify(t.noData))}>{t.retry}</button></p>
  {/if}
{/snippet}

{#if home}
  <Home {places} {towns} {origin} {online} {locating} {locate} {choose} {dataStatus} showInfo={() => info.showModal()}/>
{:else}
<main class="app" class:full class:offline={!online}>
  <div class="side">
    <header>
      <div class="brand">
        <button type="button" class="home-link" onclick={goHome}><Icon name="back"/>{t.home}</button>
        {#if !online}
          <button type="button" class="icon-button" aria-label={t.locate} onclick={() => locate()}><Icon name="locate"/></button>
        {/if}
        <button type="button" class="icon-button" aria-label={t.info} onclick={() => info.showModal()}><Icon name="info" size={22}/></button>
      </div>
      {#if !online}<div class="banner" role="status">{t.offline}</div>{/if}
      {#if !selected}
        <Search {towns} {origin} {choose} {online}/>
        <div class="filters">
          <label class="f">
            {@html PIN_HTML.f}{t.fountains}
            <input type="checkbox" role="switch" checked={fountains} onchange={(e) => setFilter('fountains', e.currentTarget.checked)}>
          </label>
          <label class="t">
            {@html PIN_HTML.t}{t.toilets}
            <input type="checkbox" role="switch" checked={toilets} onchange={(e) => setFilter('toilets', e.currentTarget.checked)}>
          </label>
        </div>
        <div class="views">
          <button type="button" aria-pressed={pairs} title={t.pairHint} onclick={togglePairs}>
            <Icon name="pair" size={19}/>{t.pairs}
          </button>
          <a href={savedOnly ? '#map' : '#favorites'} aria-current={savedOnly ? 'page' : undefined}>
            <Icon name="heart" size={17}/>{t.favorites}
            {#if favorites.length}<span>{favorites.length}</span>{/if}
          </a>
        </div>
      {/if}
    </header>

    <section class="sheet" aria-label={t.nearby}>
      {#if selected}
        {@const photo = photoOf(selected)}
        {@const facts = factsOf(selected)}
        {#key selected}
          <article class="card">
            <div class="card-head">
              {@html PIN_HTML[selected[2]]}
              <div>
                <h2>{nameOf(selected)}</h2>
                {#if nameOf(selected) !== kindOf(selected)}<p>{kindOf(selected)}</p>{/if}
              </div>
              <button type="button" class="icon-button favorite" aria-pressed={!!favorite} aria-label={favorite ? t.unsave : t.save}
                title={favorite ? t.unsave : t.save} onclick={toggleFavorite}><Icon name="heart"/></button>
              <button type="button" class="icon-button" aria-label={t.close} onclick={() => select(null)}><Icon name="close"/></button>
            </div>
            {#if origin && (!position || origin.label)}
              {@const metres = distance(origin.lat, origin.lon, selected[0], selected[1])}
              <p class="trip">
                {formatDistance(metres, language)}{origin.label ? t.from + origin.label : t.fromYou}
                {#if walkText(metres)}<span><Icon name="walk" size={17}/>{walkText(metres)}</span>{/if}
              </p>
            {/if}
            <a class="directions" href={directionsUrl(selected)} target="_blank" rel="noopener"><Icon name="navigate"/>{t.directions}</a>
            <div class="tools">
              <Compass place={selected} onPosition={updatePosition} onError={() => notify(t.noLocation)}/>
              {#if alternative}
                {#if online}
                  <a class="next" href={directionsUrl(alternative.place)} target="_blank" rel="noopener" onclick={tryNext}>
                    <Icon name="next" size={17}/>{t.next}
                  </a>
                {:else}
                  <button type="button" class="next" onclick={tryNext}><Icon name="next" size={17}/>{t.next}</button>
                {/if}
              {/if}
            </div>
            {#if facts.length}
              <ul class="facts">
                {#each facts as fact}
                  <li>{#if fact === selected[6]}<Icon name="clock" size={16}/>{/if}{fact}</li>
                {/each}
              </ul>
            {/if}
            {#if partner}
              <div class="partner">
                <button type="button" onclick={selectPartner}>
                  {@html PIN_HTML[partner.place[2]]}
                  <span><strong>{kindOf(partner.place)}</strong>
                    <small>{Math.round(partner.metres)} m {t.fromHere}</small>
                  </span>
                  <Icon name="chevron" size={16}/>
                </button>
                {#if online}
                  <a target="_blank" rel="noopener" href={directionsUrl(partner.place, selected)}>{t.visitBoth}</a>
                {/if}
              </div>
            {/if}
            {#if online && photo}
              <a class="photo" href={photo.page} target="_blank" rel="noopener">
                <img src={photo.src} alt={t.photo} onerror={(event) => event.currentTarget.parentElement.hidden = true}>
              </a>
            {/if}
            <button type="button" class="share" onclick={() => share(selected)}><Icon name="share" size={18}/>{t.share}</button>
            {#if shareLink}
              <input class="copy" aria-label={t.copy} value={shareLink} readonly onclick={(event) => event.currentTarget.select()}>
            {/if}
            <a class="fix" href={'https://www.openstreetmap.org/note/new#map=19/' + selected[0] + '/' + selected[1]}
              target="_blank" rel="noopener"><Icon name="edit" size={16}/>{t.fix}</a>
          </article>
        {/key}
      {:else if !places.length}
        {@render dataStatus()}
      {:else}
        <div class="near-head">
          <h2>{savedOnly ? t.favorites : pairs ? t.pairs : t.nearby}</h2>
          {#if origin}
            <button class="where" type="button" title={origin.label || t.you} disabled={!online} onclick={() => { expanded = false; map.setOrigin(origin, true); }}>
              <Icon name="pin" size={16}/><span>{origin.label || t.you}</span>
            </button>
          {/if}
          {#if online}
            <button type="button" class="expand icon-button" aria-expanded={expanded} aria-label={expanded ? t.map : t.list}
              onclick={() => expanded = !expanded}><Icon name={expanded ? 'down' : 'up'}/></button>
          {/if}
        </div>
        {#if rows.length}
          {@const first = rows[0].place}
          {#if pairs}<p class="pair-hint">{t.pairHint}</p>{/if}
          {#if origin}
            <a class="directions nearest" target="_blank" rel="noopener"
              href={pairs ? directionsUrl(partners.get(first).place, first) : directionsUrl(first)}>
              <span class="route-label">
                <Icon name="navigate" size={21}/>{pairs ? t.visitBoth : first[2] === 'f' ? t.nearestFountain : t.nearestToilet}
              </span>
              <span class="distance">{formatDistance(rows[0].metres, language)}</span>
            </a>
          {/if}
          <ul class="rows" bind:this={list}>
            {#each rows as {place, metres}}
              <li>
                <button type="button" onclick={() => select(place)}>
                  {@html PIN_HTML[place[2]]}
                  <span class="summary">
                    <strong>{nameOf(place)}</strong>
                    <span class="walk">
                      {#if pairs}
                        <Icon name="pair" size={17}/>{t.fountain} · {Math.round(partners.get(place).metres)} m
                      {:else if origin && walkText(metres)}<Icon name="walk" size={16}/>{walkText(metres)}
                      {:else}{kindOf(place)}{/if}
                    </span>
                  </span>
                  {#if origin}<span class="distance">{formatDistance(metres, language)}</span>{/if}
                  <Icon name="chevron" size={17}/>
                </button>
              </li>
            {/each}
          </ul>
        {:else if !origin && !savedOnly}
          <p class="empty" role="status">{locating ? t.locating : t.noLocation}</p>
        {:else}
          <p class="empty">{savedOnly ? (favorites.length ? t.hiddenFavorites : t.noFavorites) : t.noPlaces}</p>
        {/if}
      {/if}
      {#if !online}<a class="credit" target="_blank" rel="noopener" href="https://www.openstreetmap.org/copyright">{t.credit}</a>{/if}
    </section>
  </div>

  {#if online}
    <section class="map" aria-label={t.map}>
      <div class="leaflet" bind:this={mapElement}></div>
      {#if area}<span class="crosshair" aria-hidden="true"><Icon name="plus" size={24}/></span>{/if}
      <div class="map-actions">
        {#if area}
          <button type="button" class="area" onclick={() => choose(area)}><Icon name="search" size={17}/>{t.area}</button>
        {/if}
        <button class="italy" type="button" onclick={viewItaly}>
          <span class="flag" aria-hidden="true"></span>{t.viewItaly}
        </button>
      </div>
      <div class="controls">
        <button type="button" class="locate" class:locating aria-label={t.locate} title={t.locate} onclick={() => locate()}>
          <Icon name="locate" size={24}/>
        </button>
        <div class="zoom">
          <button type="button" aria-label={t.zoomIn} onclick={() => map.zoom(1)}><Icon name="plus" size={21}/></button>
          <button type="button" aria-label={t.zoomOut} onclick={() => map.zoom(-1)}><Icon name="minus" size={21}/></button>
        </div>
      </div>
      {#if mapError}<div class="map-error" role="status">{t.mapError}</div>{/if}
    </section>
  {/if}
</main>
{/if}
{#if message}<div class="message" role="status">{message}</div>{/if}

<dialog bind:this={info} aria-labelledby="info-title">
  <div class="brand">
    <img src="./icon.svg" width="36" height="36" alt="">
    <h2 id="info-title">Fontanelle</h2>
    <button type="button" class="icon-button" aria-label={t.close} onclick={() => info.close()}><Icon name="close"/></button>
  </div>
  <p>{t.description}</p>
  {#if places.length}
    <div class="totals">
      <span>{@html PIN_HTML.f}{fountainCount.toLocaleString(language)} {t.fountains.toLowerCase()}</span>
      <span>{@html PIN_HTML.t}{(places.length - fountainCount).toLocaleString(language)} {t.toilets.toLowerCase()}</span>
    </div>
  {/if}
  <h3>{t.compass}</h3>
  <p>{t.compassHelp}</p>
  {#if !android}
    <h3>{t.install}</h3>
    <p>{t.instructions}</p>
  {/if}
  <a class="credit" target="_blank" rel="noopener" href="https://www.openstreetmap.org/copyright">{t.credit}</a>
</dialog>
