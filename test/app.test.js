import { test } from 'node:test';
import assert from 'node:assert/strict';
import { distance, nearest, formatDistance, localFountainName, walkMinutes, parsePlaceLink } from '../src/lib/geo.js';
import { toRows, photoOf } from '../scripts/fetch_data.mjs';

test('distance: one degree along the equator is 111195 m', () => {
  assert.equal(Math.round(distance(0, 0, 0, 1)), 111195);
});

test('distance: one degree of longitude at 60 degrees north is half of that', () => {
  assert.equal(Math.round(distance(60, 0, 60, 1)), 55597);
});

test('distance: the same point is zero', () => {
  assert.equal(distance(44.49, 11.34, 44.49, 11.34), 0);
});

test('nearest: sorts by distance, keeps only the asked count and attaches the metres', () => {
  const far = [1, 0, 'f', 'far'];
  const close = [0, 0.001, 't', 'close'];
  const middle = [0, 0.01, 'f', 'middle'];
  const result = nearest([far, close, middle], 0, 0, 2);
  assert.deepEqual(result.map((item) => item.place[3]), ['close', 'middle']);
  assert.equal(Math.round(result[0].metres), 111);
  assert.equal(Math.round(result[1].metres), 1112);
});

test('formatDistance: metres rounded to ten under a kilometre', () => {
  assert.equal(formatDistance(124, 'it'), '120 m');
  assert.equal(formatDistance(994, 'it'), '990 m');
  assert.equal(formatDistance(999, 'it'), '1,0 km');
});

test('formatDistance: kilometres with one decimal in the language of the user', () => {
  assert.equal(formatDistance(1234, 'it'), '1,2 km');
  assert.equal(formatDistance(1234, 'en'), '1.2 km');
  assert.equal(formatDistance(1000, 'en'), '1.0 km');
});

test('toRows: a toilet node keeps its details and rounds the coordinates', () => {
  const rows = toRows([{
    type: 'node', lat: 44.4938123, lon: 11.3430987,
    tags: { amenity: 'toilets', name: 'Bagno', fee: 'yes', charge: '0.50 EUR', wheelchair: 'yes', opening_hours: '08:00-20:00' }
  }]);
  assert.deepEqual(rows, [[44.49381, 11.3431, 't', 'Bagno', '0.50 EUR', 'yes', '08:00-20:00', '', '']]);
});

test('toRows: a building uses its centre, and missing details become empty text', () => {
  const rows = toRows([{ type: 'way', center: { lat: 45.1, lon: 9.2 }, tags: { amenity: 'drinking_water' } }]);
  assert.deepEqual(rows, [[45.1, 9.2, 'f', '', '', '', '', '', '']]);
});

test('toRows: a fountain with drinking water is a fountain', () => {
  const rows = toRows([{ type: 'node', lat: 41.9, lon: 12.5, tags: { amenity: 'fountain', drinking_water: 'yes', name: 'Nasone' } }]);
  assert.deepEqual(rows, [[41.9, 12.5, 'f', 'Nasone', '', '', '', '', '']]);
});

test('toRows: free, paid without a price, and unknown fee', () => {
  const rows = toRows([
    { type: 'node', lat: 1, lon: 1, tags: { amenity: 'toilets', fee: 'no' } },
    { type: 'node', lat: 1, lon: 1, tags: { amenity: 'toilets', fee: 'yes' } },
    { type: 'node', lat: 1, lon: 1, tags: { amenity: 'toilets' } }
  ]);
  assert.deepEqual(rows.map((row) => row[4]), ['no', 'yes', '']);
});

test('toRows: private places and elements without a position are skipped', () => {
  const rows = toRows([
    { type: 'node', lat: 1, lon: 1, tags: { amenity: 'toilets', access: 'private' } },
    { type: 'node', lat: 1, lon: 1, tags: { amenity: 'toilets', access: 'no' } },
    { type: 'relation', tags: { amenity: 'toilets' } },
    { type: 'node', lat: 2, lon: 2, tags: { amenity: 'toilets', access: 'customers' } }
  ]);
  assert.deepEqual(rows, [[2, 2, 't', '', '', '', '', '', '']]);
});

test('photoOf: a Wikimedia Commons file, by tag, by page link and by direct link', () => {
  assert.equal(photoOf({ wikimedia_commons: 'File:Nasone a Roma.jpg' }), 'c:Nasone a Roma.jpg');
  assert.equal(photoOf({ image: 'https://commons.wikimedia.org/wiki/File:Fontana_di_citt%C3%A0.jpg' }), 'c:Fontana di città.jpg');
  assert.equal(photoOf({ image: 'https://upload.wikimedia.org/wikipedia/commons/9/9b/Fountain_one.jpg' }), 'c:Fountain one.jpg');
});

test('photoOf: the first Panoramax picture when several are listed', () => {
  assert.equal(photoOf({ panoramax: 'aaaa-1111; bbbb-2222' }), 'p:aaaa-1111');
});

test('photoOf: a Commons category, a photo on another site and no photo give nothing', () => {
  assert.equal(photoOf({ wikimedia_commons: 'Category:Fountains in Rome' }), '');
  assert.equal(photoOf({ image: 'https://example.com/fountain.jpg' }), '');
  assert.equal(photoOf({}), '');
});

test('toRows: the photo is the last column', () => {
  const rows = toRows([{ type: 'node', lat: 1, lon: 1, tags: { amenity: 'drinking_water', panoramax: 'aaaa-1111' } }]);
  assert.equal(rows[0][7], 'p:aaaa-1111');
});

test('toRows: a baby changing table is the ninth column, only when the tag says yes', () => {
  const rows = toRows([
    { type: 'node', lat: 1, lon: 1, tags: { amenity: 'toilets', changing_table: 'yes' } },
    { type: 'node', lat: 1, lon: 1, tags: { amenity: 'toilets', changing_table: 'no' } }
  ]);
  assert.deepEqual(rows.map((row) => row[8]), ['yes', '']);
});

test('localFountainName: Rome, Turin and Milan have their own word', () => {
  assert.equal(localFountainName(41.9028, 12.4964), 'Nasone');
  assert.equal(localFountainName(45.0703, 7.6869), 'Toret');
  assert.equal(localFountainName(45.4642, 9.19), 'Vedovella');
});

test('localFountainName: nothing for a city without one, or just outside a box', () => {
  assert.equal(localFountainName(44.4949, 11.3426), '');
  assert.equal(localFountainName(41.64, 12.5), '');
});

test('walkMinutes: 80 metres a minute, rounded, at least one minute', () => {
  assert.equal(walkMinutes(10), 1);
  assert.equal(walkMinutes(350), 4);
  assert.equal(walkMinutes(1000), 13);
});

test('parsePlaceLink: reads the coordinates of a shared link, with or without the #', () => {
  assert.deepEqual(parsePlaceLink('#44.49381,11.3431'), { lat: 44.49381, lon: 11.3431 });
  assert.deepEqual(parsePlaceLink('41.9,12.5'), { lat: 41.9, lon: 12.5 });
});

test('parsePlaceLink: anything else is not a place link', () => {
  assert.equal(parsePlaceLink(''), null);
  assert.equal(parsePlaceLink('#about'), null);
  assert.equal(parsePlaceLink('#44.4,abc'), null);
  assert.equal(parsePlaceLink('#44.4,11.3,extra'), null);
});

test('nearest matches the full ranking, preserves ties and handles zero requested rows', () => {
  const points = Array.from({ length: 140 }, (_, i) => [42 + (i % 7) / 10, 12 + i % 4, 'f', String(i)]);
  const expected = [...points].sort((a, b) => distance(42, 12, a[0], a[1]) - distance(42, 12, b[0], b[1]));
  for (const limit of [0, 1, 20, 200]) {
    assert.deepEqual(nearest(points, 42, 12, limit).map((row) => row.place), expected.slice(0, limit));
  }
});
