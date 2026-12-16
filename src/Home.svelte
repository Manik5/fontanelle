<script>
  import { formatDistance, nearestByKind, placeHash } from './lib/geo.js';
  import { accessFacts, directionsUrl, walkText } from './lib/place.js';
  import { language, t } from './lib/i18n.js';
  import { PIN_HTML } from './lib/map.js';
  import Icon from './Icon.svelte';
  import Search from './Search.svelte';

  let { places, towns, origin, online, locating, locate, choose, showInfo, dataStatus } = $props();
  const closest = $derived(nearestByKind(places, origin));
</script>

<main class="home">
  <div class="brand">
    <img src="./icon.svg" width="36" height="36" alt="">
    <h1>Fontanelle</h1>
    <button class="icon-button" aria-label={t.info} onclick={showInfo}><Icon name="info" size={24}/></button>
  </div>

  <h2>{origin ? t.lookingFor : t.where}</h2>
  {#if !online}<p class="banner" role="status">{t.offline}</p>{/if}
  {#if origin}
    <p class="reference" role="status">
      <Icon name="pin"/>{origin.label ? t.distancesFrom + origin.label : t.you}
    </p>
  {:else}
    <p class="reference" role="status">{locating ? t.locating : t.noLocation}</p>
  {/if}
  {#if !origin || origin.label}
    <button class="use-location" disabled={locating} onclick={() => locate()}>
      <Icon name="locate"/>{locating && origin ? t.locating : t.useLocation}
    </button>
  {/if}

  {#if closest.length}
    <div class="destinations">
      {#each closest as { place, metres }}
        {@const title = place[2] === 'f' ? t.nearestFountain : t.nearestToilet}
        {@const facts = accessFacts(place)}
        {@const link = placeHash(places, place)}
        <article class="destination" class:f={place[2] === 'f'} class:t={place[2] === 't'}>
          <a class="overview" href={link} aria-label={title + ' · ' + t.details}>
            {@html PIN_HTML[place[2]]}
            <h3>{title}</h3>
            <Icon name="chevron"/>
          </a>
          <div>
            <p class="journey">
              <strong>{formatDistance(metres, language)}</strong>
              {#if walkText(metres)}<span><Icon name="walk"/>{walkText(metres)}</span>{/if}
            </p>
            {#if facts.length}<p class="access">{facts.join(' · ')}</p>{/if}
          </div>
          {#if online}
            <a class="directions" href={directionsUrl(place)} target="_blank" rel="noopener"
              aria-label={t.takeMe + ' · ' + title + ' · Google Maps'}>
              <Icon name="navigate" size={22}/>{t.takeMe}
            </a>
          {:else}
            <a class="directions" href={link} aria-label={t.details + ' · ' + title}>{t.details}</a>
          {/if}
        </article>
      {/each}
    </div>
  {:else if origin}
    {@render dataStatus()}
  {/if}

  <Search {towns} {origin} {choose} {online}/>
  <nav>
    <a href="#map"><Icon name="map" size={23}/>{online ? t.showMap : t.list}</a>
    <a href="#favorites"><Icon name="heart" size={23}/>{t.favorites}</a>
  </nav>
  <a class="credit" target="_blank" rel="noopener" href="https://www.openstreetmap.org/copyright">{t.credit}</a>
</main>
