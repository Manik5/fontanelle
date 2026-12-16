// The snapshot uses local names, including bilingual names like Casteddu/Cagliari.
const englishNames = {
  Roma: 'Rome', Milano: 'Milan', Torino: 'Turin', Venezia: 'Venice', Firenze: 'Florence',
  Napoli: 'Naples', Genova: 'Genoa', Padova: 'Padua', Siracusa: 'Syracuse', Mantova: 'Mantua'
};

export function plain(text) {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
}

export function suggestTowns(towns, text, count) {
  const wanted = plain(text);
  if (wanted.length < 2) return [];
  const found = [];
  for (const [label, lat, lon] of towns) {
    const names = label.split(/\s+-\s+|\//);
    if (englishNames[label]) names.push(englishNames[label]);
    if (names.some((name) => plain(name).startsWith(wanted))) {
      found.push({ label, lat, lon });
      if (found.length === count) break;
    }
  }
  return found;
}

export function suggestAddresses(features, count) {
  const found = [];
  const seen = new Set();
  for (const feature of features) {
    const p = feature?.properties;
    const [lon, lat] = feature?.geometry?.coordinates || [];
    if (p?.countrycode !== 'IT' || !Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    if (!['street', 'house', 'other', 'locality'].includes(p.type)) continue;
    const name = p.street || p.name;
    if (!name) continue;
    const street = [name, p.housenumber].filter(Boolean).join(' ');
    const label = [p.name !== name && p.name, street, p.city].filter(Boolean).join(', ');
    if (seen.has(label)) continue;
    seen.add(label);
    found.push({ label, lat, lon });
    if (found.length === count) break;
  }
  return found;
}

export async function searchAddresses(text, origin, language, signal) {
  const params = new URLSearchParams({
    q: text, limit: 12, countrycode: 'IT', lang: language
  });
  // Use only an approximate area to rank matches.
  if (origin) {
    params.set('lat', origin.lat.toFixed(1));
    params.set('lon', origin.lon.toFixed(1));
  }
  const result = await fetch('https://photon.komoot.io/api/?' + params, { signal });
  if (!result.ok) throw new Error('Photon ' + result.status);
  const { features } = await result.json();
  return suggestAddresses(features, 4);
}
