import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bearing, distance, nearestByKind, nextPlace, pairPlaces } from '../src/lib/geo.js';
import { directionsUrl } from '../src/lib/place.js';
import { loadPreferences, savePreferences } from '../src/lib/preferences.js';
import { deviceHeading, watchCompass } from '../src/lib/compass.js';

test('home finds each kind independently and never invents a starting point', () => {
  const origin = { lat: 42, lon: 12 };
  const fountains = Array.from({ length: 25 }, (_, i) => [42, 12 + i / 1000, 'f']);
  const toilet = [42, 12.1, 't'];
  const places = [[42, 13, 't'], ...fountains, toilet];
  assert.deepEqual(nearestByKind(places, null), []);
  assert.deepEqual(nearestByKind(places, origin).map((row) => row.place), [fountains[0], toilet]);
  assert.deepEqual(nearestByKind(fountains, origin), [{ place: fountains[0], metres: 0 }]);
});

test('bearings increase clockwise from north', () => {
  assert.equal(bearing(41, 12, 42, 12), 0);
  assert.equal(bearing(0, 0, 0, 1), 90);
  assert.equal(bearing(41, 12, 40, 12), 180);
  assert.equal(bearing(0, 0, 0, -1), 270);
});

test('headings reject relative orientation and account for screen rotation', () => {
  assert.equal(deviceHeading({ alpha: 50, absolute: false }), null);
  assert.equal(deviceHeading({ alpha: null, absolute: true }), null);
  assert.equal(deviceHeading({ alpha: 35, absolute: true }), 325);
  assert.equal(deviceHeading({ alpha: 90, absolute: true }, 90), 0);
  assert.equal(deviceHeading({ webkitCompassHeading: 0 }), 0);
  assert.equal(deviceHeading({ webkitCompassHeading: 30 }, -90), 300);
  assert.equal(deviceHeading({ webkitCompassHeading: 45, webkitCompassAccuracy: -1 }), null);
});

test('GPS updates while permission is pending and stops when the compass closes', async (context) => {
  const events = new EventTarget();
  events.screen = { orientation: { angle: 0 } };
  let release;
  events.DeviceOrientationEvent = { requestPermission: () => new Promise((resolve) => release = resolve) };
  let fix, cleared;
  globalThis.window = events;
  Object.defineProperty(navigator, 'geolocation', { configurable: true, value: {
    watchPosition(callback) { fix = callback; return 0; },
    clearWatch(id) { cleared = id; }
  } });
  context.after(() => { delete globalThis.window; delete navigator.geolocation; });

  const positions = [], headings = [];
  const start = () => watchCompass((point) => positions.push(point), (angle) => headings.push(angle), assert.fail);
  const turn = () => events.dispatchEvent(Object.assign(new Event('deviceorientationabsolute'), { absolute: true, alpha: 45 }));
  const coords = { latitude: 42, longitude: 12, accuracy: 10 };
  const cancel = start();
  fix({ coords });
  cancel();
  release('granted');
  await Promise.resolve();
  turn();
  fix({ coords });
  assert.equal(cleared, 0);
  assert.deepEqual(positions, [{ lat: 42, lon: 12, accuracy: 10 }]);
  assert.deepEqual(headings, []);

  const denied = start();
  release('denied');
  await Promise.resolve();
  turn();
  fix({ coords });
  assert.equal(positions.length, 2);
  assert.deepEqual(headings, []);
  denied();

  const stop = start();
  release('granted');
  await Promise.resolve();
  turn();
  stop();
  turn();
  assert.deepEqual(headings, [315]);
});

test('water and WC pairs find the closest match in both directions across cell boundaries', () => {
  const toilet = [46.99801, 12.00001, 't'];
  const fountain = [46.99799, 11.99999, 'f'];
  const west = [46.99801, 11.9975, 'f'];
  const far = [46.99801, 12.0028, 'f'];
  const pairs = pairPlaces([toilet, far, west, fountain]);
  assert.equal(pairs.get(toilet).place, fountain);
  assert.equal(pairs.get(fountain).place, toilet);
  assert.equal(pairs.get(west).place, toilet);
  assert.ok(pairs.get(west).metres < 200);
  assert.ok(distance(toilet[0], toilet[1], far[0], far[1]) > 200);
  assert.equal(pairs.has(far), false);
  assert.equal(pairPlaces([toilet]).size, 0);
});

test('Visit both uses the selected place as the first walking stop', () => {
  const url = new URL(directionsUrl([41.89222, 12.48245, 'f'], [41.89268, 12.48198, 't']));
  assert.equal(url.searchParams.get('waypoints'), '41.89268,12.48198');
  assert.equal(url.searchParams.get('destination'), '41.89222,12.48245');
  assert.equal(url.searchParams.get('travelmode'), 'walking');
});

test('try next skips previous stops and the other category, using live GPS when available', () => {
  const one = [42, 12, 't'], two = [42, 12.001, 't'], three = [42, 12.003, 't'];
  const places = [one, [...one], [42, 12, 'f'], two, three];
  assert.equal(nextPlace(places, one, []).place, two);
  assert.equal(nextPlace(places, two, [one]).place, three);
  assert.equal(nextPlace(places, one, [], { lat: 42, lon: 12.004 }).place, three);
  assert.equal(nextPlace(places, three, [one, two]), undefined);
});

test('filters and saved links round trip locally, even for co-located places', (context) => {
  let value;
  globalThis.localStorage = { getItem: () => value, setItem: (_, data) => value = data };
  context.after(() => delete globalThis.localStorage);
  const initial = { fountains: true, toilets: true, pairs: false, favorites: [] };
  assert.deepEqual(loadPreferences(), initial);
  const prefs = { fountains: false, toilets: true, pairs: true, favorites: ['#41,12', '#41,12~1'] };
  assert.equal(savePreferences(prefs), true);
  assert.deepEqual(loadPreferences(), prefs);
  value = '{"favorites":[2,"bad","#41,12","#41,12"]}';
  assert.deepEqual(loadPreferences().favorites, ['#41,12']);
  value = '{invalid';
  assert.deepEqual(loadPreferences(), initial);
  globalThis.localStorage = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('full'); } };
  assert.deepEqual(loadPreferences(), initial);
  assert.equal(savePreferences(prefs), false);
});
