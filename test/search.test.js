import { test } from 'node:test';
import assert from 'node:assert/strict';
import { plain, suggestTowns, suggestAddresses, searchAddresses } from '../src/lib/search.js';
import { toTowns } from '../scripts/fetch_data.mjs';

const TOWNS = [['Bologna', 44.4949, 11.3426], ['Bolzano - Bozen', 46.4983, 11.3548], ['Cefalù', 38.0386, 14.0229], ['Bollate', 45.5464, 9.1175]];

test('plain: lower case, no accents, no spaces around', () => {
  assert.equal(plain('  Cefalù '), 'cefalu');
});

test('suggestTowns: names starting with the text, in the order of the list, up to the count', () => {
  assert.deepEqual(suggestTowns(TOWNS, 'bol', 2), [
    { label: 'Bologna', lat: 44.4949, lon: 11.3426 },
    { label: 'Bolzano - Bozen', lat: 46.4983, lon: 11.3548 }
  ]);
  assert.deepEqual(suggestTowns(TOWNS, 'BOLL', 5).map((town) => town.label), ['Bollate']);
});

test('suggestTowns: an accent typed or not makes no difference', () => {
  assert.deepEqual(suggestTowns(TOWNS, 'cefalu', 5).map((town) => town.label), ['Cefalù']);
  assert.deepEqual(suggestTowns(TOWNS, 'Cefalù', 5).map((town) => town.label), ['Cefalù']);
});

test('suggestTowns: nothing for one letter, for no match, or for a match in the middle', () => {
  assert.deepEqual(suggestTowns(TOWNS, 'b', 5), []);
  assert.deepEqual(suggestTowns(TOWNS, 'xyz', 5), []);
  assert.deepEqual(suggestTowns(TOWNS, 'ogna', 5), []);
});

function feature(lon, lat, properties) {
  return { geometry: { coordinates: [lon, lat] }, properties: properties };
}

test('suggestAddresses: a street with its town, position turned to lat then lon', () => {
  const result = suggestAddresses([feature(11.3433, 44.4976, { name: "Via dell'Indipendenza", city: 'Bologna', countrycode: 'IT', type: 'street' })], 5);
  assert.deepEqual(result, [{ label: "Via dell'Indipendenza, Bologna", lat: 44.4976, lon: 11.3433 }]);
});

test('suggestAddresses: a house shows its street and number', () => {
  const result = suggestAddresses([feature(9.19, 45.46, { street: 'Via Roma', housenumber: '10', city: 'Milano', countrycode: 'IT', type: 'house' })], 5);
  assert.equal(result[0].label, 'Via Roma 10, Milano');
});

test('suggestAddresses: drops repeats, towns, districts, regions, other countries and nameless results', () => {
  const street = { name: 'Via Roma', city: 'Parma', countrycode: 'IT', type: 'street' };
  const result = suggestAddresses([
    feature(1, 1, street),
    feature(2, 2, street),
    feature(3, 3, { name: 'Parma', countrycode: 'IT', type: 'city' }),
    feature(4, 4, { name: 'Via Roma', city: 'Lugano', countrycode: 'CH', type: 'street' }),
    feature(5, 5, { countrycode: 'IT', type: 'street' }),
    feature(6, 6, { name: 'Emilia-Romagna', countrycode: 'IT', type: 'state' }),
    feature(7, 7, { name: 'Borgo Panigale', city: 'Bologna', countrycode: 'IT', type: 'district' })
  ], 5);
  assert.deepEqual(result, [{ label: 'Via Roma, Parma', lat: 1, lon: 1 }]);
});

test('suggestAddresses: a house with a name of its own shows the name first', () => {
  const result = suggestAddresses([feature(11.34, 44.5, { name: 'Bar Sport', street: 'Via Galliera', housenumber: '1', city: 'Bologna', countrycode: 'IT', type: 'house' })], 5);
  assert.equal(result[0].label, 'Bar Sport, Via Galliera 1, Bologna');
});

test('suggestAddresses: stops at the count', () => {
  const result = suggestAddresses([
    feature(1, 1, { name: 'Via A', city: 'X', countrycode: 'IT', type: 'street' }),
    feature(2, 2, { name: 'Via B', city: 'X', countrycode: 'IT', type: 'street' })
  ], 1);
  assert.deepEqual(result.map((item) => item.label), ['Via A, X']);
});

test('toTowns: cities first, then towns, then villages, each by population; rounded position', () => {
  const rows = toTowns([
    { lat: 1, lon: 1, tags: { place: 'village', name: 'Small village', population: '300' } },
    { lat: 2, lon: 2, tags: { place: 'town', name: 'Town' } },
    { lat: 44.49494321, lon: 11.34261234, tags: { place: 'city', name: 'Big city', population: '390000' } },
    { lat: 3, lon: 3, tags: { place: 'city', name: 'Bigger city', population: '2800000' } },
    { lat: 4, lon: 4, tags: { place: 'village', name: 'Large village', population: '4000' } }
  ]);
  assert.deepEqual(rows.map((row) => row[0]), ['Bigger city', 'Big city', 'Town', 'Large village', 'Small village']);
  assert.deepEqual(rows[1], ['Big city', 44.4949, 11.3426]);
});

test('toTowns: leaves out places without a name and other kinds of place', () => {
  const rows = toTowns([
    { lat: 1, lon: 1, tags: { place: 'town' } },
    { lat: 1, lon: 1, tags: { place: 'hamlet', name: 'Hamlet' } }
  ]);
  assert.deepEqual(rows, []);
});

test('English city names and the second name of a bilingual town are searchable', () => {
  const towns = [['Roma', 41.9, 12.5], ['Torino', 45, 7.7], ['Casteddu/Cagliari', 39.2, 9.1], ...TOWNS];
  for (const [query, expected] of [['rome', 'Roma'], ['turin', 'Torino'], ['caglia', 'Casteddu/Cagliari'], ['bozen', 'Bolzano - Bozen']]) {
    assert.equal(suggestTowns(towns, query, 1)[0].label, expected);
  }
});

test('named places are included, but invalid or missing map points are discarded', () => {
  const place = { type: 'other', countrycode: 'IT', name: 'Colosseo', city: 'Roma' };
  const features = [null, { properties: place }, feature(12, undefined, place), feature(12.49, 41.89, place)];
  assert.deepEqual(suggestAddresses(features, 4), [{ label: 'Colosseo, Roma', lat: 41.89, lon: 12.49 }]);
});

test('address search works without GPS and only sends a rounded location when known', async (context) => {
  let params;
  context.mock.method(globalThis, 'fetch', async (url) => {
    params = new URL(url).searchParams;
    return { ok: true, json: async () => ({ features: [] }) };
  });
  await searchAddresses('Duomo', null, 'it');
  assert.equal(params.has('lat'), false);
  assert.equal(params.has('lon'), false);
  await searchAddresses('Duomo', { lat: 45.4642, lon: 9.19 }, 'it');
  assert.equal(params.get('lat'), '45.5');
  assert.equal(params.get('lon'), '9.2');
});
