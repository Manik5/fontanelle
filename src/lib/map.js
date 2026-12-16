import * as L from 'leaflet';
import { MarkerClusterGroup } from 'leaflet.markercluster';
import 'leaflet/dist/leaflet.css';
import { t } from './i18n.js';
import { nameOf } from './place.js';

export const PIN_HTML = {
  f: '<span class="pin f" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 1C10 5 4 11 4 15a8 8 0 1 0 16 0c0-4-6-10-8-14Z"/><path d="M7.8 15.3A4.4 4.4 0 0 0 11 19" fill="none" stroke="var(--pin-detail)" stroke-linecap="round" stroke-width="1.7"/></svg></span>',
  t: '<span class="pin t" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="6" cy="4" r="2.3"/><circle cx="18" cy="4" r="2.3"/><path d="M4.6 7h2.8c1.4 0 2.4 1.1 2.4 2.4V15H8.4v7H3.6v-7H2.2V9.4C2.2 8.1 3.2 7 4.6 7ZM17 7h2c1 0 1.6.6 1.9 1.6l2 8.1h-2.7V22h-4.4v-5.3h-2.7l2-8.1C15.4 7.6 16 7 17 7Z"/></svg></span>'
};

function bubble(count, kind) {
  const size = count > 999 ? 50 : count > 99 ? 44 : 38;
  return L.divIcon({ className: 'bubble ' + kind, html: String(count), iconSize: [size, size] });
}

export function createMap(element, origin, onSelect, setMapError, onArea) {
  const map = L.map(element, { zoomControl: false, minZoom: 4, maxZoom: 19 });
  map.attributionControl.setPrefix(false);
  function italy() {
    map.fitBounds([[35.45, 6.6], [47.1, 18.6]], { padding: [20, 20] });
  }
  if (origin) map.setView([origin.lat, origin.lon], 16);
  else italy();
  const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
  });
  tiles.on('load', () => setMapError(!element.querySelector('.leaflet-tile-loaded')));
  tiles.addTo(map);
  const resize = new ResizeObserver(() => map.invalidateSize());
  resize.observe(element);
  const icons = {
    f: L.divIcon({ className: 'marker', html: PIN_HTML.f, iconSize: [34, 34] }),
    t: L.divIcon({ className: 'marker', html: PIN_HTML.t, iconSize: [34, 34] })
  };
  const markers = new MarkerClusterGroup({
    maxClusterRadius: (zoom) => zoom >= 17 ? 42 : 75,
    showCoverageOnHover: false,
    iconCreateFunction: (group) => bubble(group.getChildCount(), kind),
    clusterLabel: (group) => group.getChildCount() + ' ' + t.places
  }).addTo(map);
  markers.on('click', (event) => onSelect(event.layer.place));
  markers.on('keypress', (event) => {
    if (event.originalEvent.key === 'Enter') onSelect(event.layer.place);
  });
  const overview = L.layerGroup().addTo(map);
  const dot = L.marker(map.getCenter(), {
    icon: L.divIcon({ className: 'origin', iconSize: [18, 18] }),
    interactive: false, keyboard: false, zIndexOffset: 500
  });
  const selected = L.marker([0, 0], { interactive: false, keyboard: false, zIndexOffset: 1000 });
  let places = [];
  let kind;
  let coverage;

  // At country scale, count points directly in screen-sized cells. Creating 81k Leaflet
  // markers and their full zoom hierarchy at once can exhaust a phone's memory.
  function showOverview(bounds, zoom) {
    const cells = new Map();
    for (const place of places) {
      const [lat, lon] = place;
      if (!bounds.contains([lat, lon])) continue;
      const point = map.project([lat, lon], zoom);
      const key = Math.floor(point.x / 78) + ',' + Math.floor(point.y / 78);
      const cell = cells.get(key) || { count: 0, lat: 0, lon: 0, place };
      cell.count++;
      cell.lat += lat;
      cell.lon += lon;
      cells.set(key, cell);
    }
    for (const cell of cells.values()) {
      const centre = [cell.lat / cell.count, cell.lon / cell.count];
      const single = cell.count === 1;
      const marker = L.marker(centre, {
        icon: single ? icons[cell.place[2]] : bubble(cell.count, kind),
        title: single ? nameOf(cell.place) : cell.count + ' ' + t.places
      }).addTo(overview);
      function activate() {
        if (single) onSelect(cell.place);
        else map.setView(centre, zoom + 2);
      }
      marker.on('click', activate);
      marker.on('keypress', (event) => {
        if (event.originalEvent.key === 'Enter') activate();
      });
    }
  }

  function draw() {
    if (!map.getSize().x) return;
    const bounds = map.getBounds();
    const zoom = map.getZoom();
    if (zoom >= 12 && coverage?.contains(bounds)) return;
    overview.clearLayers();
    markers.clearLayers();
    coverage = null;
    if (zoom < 12) {
      showOverview(bounds.pad(0.25), zoom);
      return;
    }
    coverage = bounds.pad(0.75);
    const visible = [];
    for (const place of places) {
      const [lat, lon, kind] = place;
      if (!coverage.contains([lat, lon])) continue;
      const marker = L.marker([lat, lon], { icon: icons[kind], title: nameOf(place) });
      marker.place = place;
      visible.push(marker);
    }
    markers.addLayers(visible);
  }
  function updateArea() {
    if (!map.getSize().x) return;
    const centre = map.getCenter().wrap();
    const reference = map.hasLayer(selected) ? selected : dot;
    const moved = map.latLngToContainerPoint(reference.getLatLng()).distanceTo(map.getSize().divideBy(2));
    onArea(moved > 30 ? { lat: centre.lat, lon: centre.lng, label: t.mapCenter, area: true } : null);
  }

  map.on('moveend', () => {
    draw();
    updateArea();
  });

  return {
    show(rows, onlyToilets) {
      places = rows;
      kind = onlyToilets ? 't' : 'f';
      coverage = null;
      draw();
    },
    setOrigin(point, centre) {
      dot.setLatLng([point.lat, point.lon]).addTo(map);
      if (centre) {
        map.setView(dot.getLatLng(), point.area ? map.getZoom() : 16, { animate: false });
        onArea(null);
      }
    },
    select(place) {
      if (!place) {
        selected.remove();
        updateArea();
        return;
      }
      onArea(null);
      selected.setIcon(L.divIcon({ className: 'marker selected', html: PIN_HTML[place[2]], iconSize: [34, 34] }));
      selected.setLatLng([place[0], place[1]]).addTo(map);
      map.setView(selected.getLatLng(), Math.max(map.getZoom(), 18), { animate: false });
    },
    italy,
    zoom(step) { map.setZoom(map.getZoom() + step); },
    destroy() {
      resize.disconnect();
      // A pending zoom or resize can still fire moveend after the map is removed.
      map.remove().off();
    }
  };
}
