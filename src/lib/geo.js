const EARTH_RADIUS_METRES = 6371000;

function radians(degrees) {
  return (degrees * Math.PI) / 180;
}

// Straight-line distance in metres between two points (haversine formula).
export function distance(lat1, lon1, lat2, lon2) {
  const dLat = radians(lat2 - lat1);
  const dLon = radians(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(radians(lat1)) * Math.cos(radians(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_METRES * Math.asin(Math.sqrt(a));
}

// The `count` places closest to a point, nearest first, each with its distance in metres.
// A place is a row of points.json: [lat, lon, kind, name, fee, wheelchair, opening_hours, photo, changing_table].
export function nearest(places, lat, lon, count) {
  const best = [];
  if (count < 1) return best;
  // Only rank the shortlist. Most points can be discarded after one comparison.
  for (const place of places) {
    const metres = distance(lat, lon, place[0], place[1]);
    if (best.length === count && metres >= best[count - 1].metres) continue;
    const index = best.findIndex((other) => metres < other.metres);
    best.splice(index < 0 ? best.length : index, 0, { place, metres });
    if (best.length > count) best.pop();
  }
  return best;
}

export function nearestByKind(places, origin) {
  if (!origin) return [];
  return ['f', 't'].flatMap((kind) =>
    nearest(places.filter((place) => place[2] === kind), origin.lat, origin.lon, 1));
}

// "120 m" under a kilometre (rounded to 10 m), "1,2 km" above, in the given language.
export function formatDistance(metres, language) {
  // 995 m and up would round to "1000 m", so it is shown in kilometres.
  if (metres < 995) {
    return Math.round(metres / 10) * 10 + ' m';
  }
  const km = metres / 1000;
  return km.toLocaleString(language, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' km';
}

// What people call a public drinking fountain in some cities. Each entry is a box around
// the city: [name, south, north, west, east].
const LOCAL_FOUNTAIN_NAMES = [
  ['Nasone', 41.65, 42.1, 12.23, 12.86],
  ['Toret', 44.95, 45.15, 7.55, 7.8],
  ['Vedovella', 45.38, 45.54, 9.04, 9.3]
];

// "Nasone" in Rome, "Toret" in Turin, "Vedovella" in Milan, and '' anywhere else.
export function localFountainName(lat, lon) {
  for (const [name, south, north, west, east] of LOCAL_FOUNTAIN_NAMES) {
    if (lat >= south && lat <= north && lon >= west && lon <= east) {
      return name;
    }
  }
  return '';
}

// Minutes to walk a straight-line distance at 80 metres a minute, never less than one.
// The real walk follows the streets, so the app shows it as "about".
export function walkMinutes(metres) {
  return Math.max(1, Math.round(metres / 80));
}

// The part after # in a shared link: "44.49381,11.3431". Returns { lat, lon } or null.
export function parsePlaceLink(hash) {
  const match = hash.match(/^#?(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)(?:~(\d+))?$/);
  if (!match) {
    return null;
  }
  const link = { lat: Number(match[1]), lon: Number(match[2]) };
  if (match[3]) link.index = Number(match[3]);
  return link;
}

// Some places share the same rounded coordinates. Keep existing two-coordinate links valid.
export function placeHash(places, place) {
  const matches = places.filter((row) => row[0] === place[0] && row[1] === place[1]);
  const index = matches.indexOf(place);
  return '#' + place[0] + ',' + place[1] + (index > 0 ? '~' + index : '');
}

export function linkedPlace(places, hash) {
  const link = parsePlaceLink(hash);
  if (!link) return null;
  return places.filter((row) => row[0] === link.lat && row[1] === link.lon)[link.index ?? 0] ?? null;
}

// Initial bearing clockwise from north, independent of the way the phone is held.
export function bearing(lat, lon, targetLat, targetLon) {
  const delta = radians(targetLon - lon);
  const a = radians(lat);
  const b = radians(targetLat);
  const east = Math.sin(delta) * Math.cos(b);
  const north = Math.cos(a) * Math.sin(b) - Math.sin(a) * Math.cos(b) * Math.cos(delta);
  return (Math.atan2(east, north) * 180 / Math.PI + 360) % 360;
}

export function nextPlace(places, current, skipped, position) {
  const tried = [current, ...skipped];
  const candidates = places.filter((place) => place[2] === current[2] &&
    !tried.some((other) => other[0] === place[0] && other[1] === place[1]));
  return nearest(candidates, position?.lat ?? current[0], position?.lon ?? current[1], 1)[0];
}

export const PAIR_LIMIT = 200;

// A 0.003° cell is wider and taller than 200 m throughout Italy, so all matches
// are in the same cell or one of its eight neighbours.
export function pairPlaces(places) {
  const partners = new Map();
  const cells = new Map();
  const cell = (coordinate) => Math.floor(coordinate / 0.003);
  for (const fountain of places) {
    if (fountain[2] !== 'f') continue;
    const key = cell(fountain[0]) + ',' + cell(fountain[1]);
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(fountain);
  }
  function remember(from, place, metres) {
    const current = partners.get(from);
    if (!current || metres < current.metres) partners.set(from, { place, metres });
  }
  for (const toilet of places) {
    if (toilet[2] !== 't') continue;
    const y = cell(toilet[0]);
    const x = cell(toilet[1]);
    for (let i = y - 1; i <= y + 1; i++) {
      for (let j = x - 1; j <= x + 1; j++) {
        const nearby = cells.get(i + ',' + j);
        if (!nearby) continue;
        for (const fountain of nearby) {
          const metres = distance(toilet[0], toilet[1], fountain[0], fountain[1]);
          if (metres > PAIR_LIMIT) continue;
          remember(toilet, fountain, metres);
          remember(fountain, toilet, metres);
        }
      }
    }
  }
  return partners;
}
