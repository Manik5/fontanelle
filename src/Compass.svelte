<script>
  import { onDestroy } from 'svelte';
  import { watchCompass } from './lib/compass.js';
  import { distance, bearing, formatDistance } from './lib/geo.js';
  import { walkText } from './lib/place.js';
  import { language, t } from './lib/i18n.js';
  import Icon from './Icon.svelte';

  let { place, onPosition, onError } = $props();
  let active = $state(false);
  let position = $state.raw(null);
  let heading = $state(null);
  let unsubscribe;

  function stop() {
    unsubscribe?.();
    unsubscribe = undefined;
    position = heading = null;
    active = false;
    onPosition(null);
  }

  function start() {
    active = true;
    unsubscribe = watchCompass((point) => {
      position = point;
      onPosition(point);
    }, (angle) => heading = angle, () => {
      stop();
      onError();
    });
  }

  onDestroy(() => unsubscribe?.());
</script>

{#if active}
  <section class="live" aria-label={t.compass}>
    {#if position}
      {@const metres = distance(position.lat, position.lon, place[0], place[1])}
      {@const angle = bearing(position.lat, position.lon, place[0], place[1])}
      {@const uncertain = metres <= position.accuracy}
      <span class="dial" aria-hidden="true">
        {#if uncertain}
          <Icon name="locate" size={28}/>
        {:else}
          <svg width="32" height="32" viewBox="0 0 32 32" style:transform={'rotate(' + (angle - (heading ?? 0)) + 'deg)'}>
            <path fill="currentColor" d="M16 1 27 29 16 24 5 29Z"/>
            <path fill="#ffffff55" d="M16 1v23L5 29Z"/>
          </svg>
        {/if}
      </span>
      <div>
        <strong>{metres < 1000 ? Math.round(metres) + ' m' : formatDistance(metres, language)}{t.fromYou}</strong>
        <small>{#if uncertain}{t.uncertain}{:else}{heading === null ? t.northUp : t.live} · {Math.round(angle) % 360}°{/if}</small>
        {#if walkText(metres)}<small>{walkText(metres)}</small>{/if}
        <small>{t.accuracy} ±{Math.ceil(position.accuracy)} m</small>
      </div>
    {:else}
      <span role="status">{t.locating}</span>
    {/if}
    <button class="icon-button" type="button" aria-label={t.stopCompass} title={t.stopCompass} onclick={stop}><Icon name="close"/></button>
  </section>
{:else}
  <button type="button" class="compass-button" onclick={start}><Icon name="compass" size={19}/>{t.compass}</button>
{/if}
