// Downloads from OpenStreetMap (Overpass API) every public toilet and drinking fountain of
// Italy into public/data/points.json, and its cities, towns and villages (for the search
// suggestions) into public/data/towns.json.
// Run with: npm run data            (both files)
//           npm run data -- towns   (only one: "places" or "towns")
import { mkdirSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const OVERPASS_URL = 'https://overpass-api.de/api/interpreter';
const OUTPUT = 'public/data/points.json';
const TOWNS_OUTPUT = 'public/data/towns.json';

// "nwr" is nodes, ways and relations; "out center" gives one point for a building.
const QUERY = `
[out:json][timeout:900];
area["ISO3166-1"="IT"][admin_level=2]->.italy;
(
  nwr["amenity"="toilets"](area.italy);
  nwr["amenity"="drinking_water"](area.italy);
  nwr["amenity"="fountain"]["drinking_water"="yes"](area.italy);
);
out center tags;
`;

const TOWNS_QUERY = `
[out:json][timeout:600];
area["ISO3166-1"="IT"][admin_level=2]->.italy;
node["place"~"^(city|town|village)$"]["name"](area.italy);
out;
`;

const PLACE_RANK = { city: 0, town: 1, village: 2 };

// Turns Overpass elements into the rows the search suggestions read: [name, lat, lon].
// Cities come first, then towns, then villages, each from the most to the least populated,
// so that typing "Bol" offers Bologna before a village with the same start.
export function toTowns(elements) {
  const towns = [];
  for (const element of elements) {
    const tags = element.tags || {};
    if (tags.name && PLACE_RANK[tags.place] !== undefined) {
      towns.push({
        row: [tags.name, Math.round(element.lat * 10000) / 10000, Math.round(element.lon * 10000) / 10000],
        rank: PLACE_RANK[tags.place],
        population: parseInt(tags.population, 10) || 0
      });
    }
  }
  towns.sort((a, b) => a.rank - b.rank || b.population - a.population);
  return towns.map((town) => town.row);
}

function round(coordinate) {
  return Math.round(coordinate * 100000) / 100000;
}

// "no" is free, "yes" is paid with no price given, any other text is the price itself.
function feeOf(tags) {
  if (tags.fee === 'no') {
    return 'no';
  }
  if (tags.charge) {
    return tags.charge;
  }
  if (tags.fee === 'yes') {
    return 'yes';
  }
  return '';
}

const COMMONS_FILE = /^https?:\/\/commons\.wikimedia\.org\/wiki\/File:(.+)$/;
const COMMONS_UPLOAD = /^https?:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/.+\/([^/]+)$/;

// The photo of a place, when OpenStreetMap links one on Wikimedia Commons ("c:" + file
// name) or Panoramax ("p:" + picture id). Photos on any other site are left out: the app
// cannot count on them staying online or being free to show.
export function photoOf(tags) {
  const commons = tags.wikimedia_commons || '';
  if (commons.startsWith('File:')) {
    return 'c:' + commons.slice(5);
  }
  const image = tags.image || '';
  const linked = image.match(COMMONS_FILE) || image.match(COMMONS_UPLOAD);
  if (linked) {
    return 'c:' + decodeURIComponent(linked[1]).replace(/_/g, ' ');
  }
  if (tags.panoramax) {
    return 'p:' + tags.panoramax.split(';')[0].trim();
  }
  return '';
}

// Turns Overpass elements into the compact rows the app reads:
// [lat, lon, kind, name, fee, wheelchair, opening_hours, photo, changing_table], kind "t" toilet or "f" fountain.
export function toRows(elements) {
  const rows = [];
  for (const element of elements) {
    const tags = element.tags || {};
    const point = element.center || element;
    const isPrivate = tags.access === 'private' || tags.access === 'no';
    if (!Number.isFinite(point.lat) || !Number.isFinite(point.lon) || isPrivate) {
      continue;
    }
    const kind = tags.amenity === 'toilets' ? 't' : 'f';
    rows.push([
      round(point.lat),
      round(point.lon),
      kind,
      tags.name || '',
      feeOf(tags),
      tags.wheelchair || '',
      tags.opening_hours || '',
      photoOf(tags),
      tags.changing_table === 'yes' ? 'yes' : ''
    ]);
  }
  return rows;
}

// The public server is often full and asks to retry later: wait 1, 2, 4 and 8 minutes.
async function askOverpass(query) {
  let waitSeconds = 60;
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(OVERPASS_URL, {
      method: 'POST',
      headers: { 'User-Agent': 'fontanelle-data-script' },
      body: new URLSearchParams({ data: query })
    });
    const isBusy = response.status === 429 || response.status >= 500;
    if (!isBusy || attempt === 5) {
      return response;
    }
    console.log('Overpass is busy (' + response.status + '), retrying in ' + waitSeconds + ' s');
    await new Promise((resolve) => setTimeout(resolve, waitSeconds * 1000));
    waitSeconds = waitSeconds * 2;
  }
}

// Asks Overpass and returns the elements, or stops the script with the server's answer.
async function download(query) {
  const response = await askOverpass(query);
  if (!response.ok) {
    throw new Error('Overpass answered ' + response.status + ': ' + (await response.text()).slice(0, 300));
  }
  const answer = await response.json();
  if (answer.remark) throw new Error('Overpass returned incomplete data: ' + answer.remark);
  return answer.elements;
}

// Overpass answers 200 with a short list when it runs out of time or memory, so a list
// much shorter than expected is refused and the old file is kept.
function write(path, rows, minimum) {
  if (rows.length < minimum) {
    throw new Error('Only ' + rows.length + ' rows for ' + path + ', keeping the old file.');
  }
  mkdirSync('public/data', { recursive: true });
  writeFileSync(path, JSON.stringify(rows));
}

async function main() {
  const only = process.argv[2];
  if (only !== 'towns') {
    const rows = toRows(await download(QUERY));
    write(OUTPUT, rows, 60000);
    const toilets = rows.filter((row) => row[2] === 't').length;
    console.log(OUTPUT + ': ' + toilets + ' toilets, ' + (rows.length - toilets) + ' fountains');
  }
  if (only !== 'places') {
    const towns = toTowns(await download(TOWNS_QUERY));
    write(TOWNS_OUTPUT, towns, 5000);
    console.log(TOWNS_OUTPUT + ': ' + towns.length + ' cities, towns and villages');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
