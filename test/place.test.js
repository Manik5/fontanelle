import { test } from 'node:test';
import assert from 'node:assert/strict';
import { linkedPlace, placeHash } from '../src/lib/geo.js';
import { nameOf, factsOf, accessFacts, walkText, directionsUrl, photoOf } from '../src/lib/place.js';
import { t } from '../src/lib/i18n.js';

const fountain = [41.89, 12.48, 'f', '', 'yes', 'limited', '24/7', 'c:Photo & street.jpg', ''];
const toilet = [41.89, 12.48, 't', '', 'no', 'yes', '', '', 'yes'];

test('home shows known fee and accessibility without assuming missing details', () => {
  assert.deepEqual(accessFacts([45, 9, 't', '', '2.00', 'yes']), [t.fee + ' 2.00', t.wheelchairYes]);
  assert.deepEqual(accessFacts(fountain), [t.paid, t.wheelchairLimited]);
  assert.deepEqual(accessFacts([45, 9, 't']), []);
});

test('the card uses the recorded fees and accessibility for both kinds', () => {
  assert.deepEqual(factsOf(fountain), [t.drinkingWater, t.paid, t.wheelchairLimited, '24/7']);
  assert.deepEqual(factsOf(toilet), [t.free, t.wheelchairYes, t.changingTable]);
  assert.deepEqual(factsOf([41, 12, 'f']), [t.drinkingWater]);
  assert.deepEqual(factsOf([41, 12, 't']), []);
});

test('a name takes precedence over the local word and walking estimates end at 3 km', () => {
  assert.equal(nameOf(fountain), 'Nasone');
  assert.equal(nameOf([41.89, 12.48, 'f', 'Fontana']), 'Fontana');
  assert.equal(nameOf(toilet), t.toilet);
  assert.ok(walkText(3000).includes('38'));
  assert.equal(walkText(3001), '');
});

test('share links distinguish places at the same coordinates and accept older links', () => {
  const places = [fountain, toilet];
  for (const place of places) assert.equal(linkedPlace(places, placeHash(places, place)), place);
  assert.equal(linkedPlace(places, '#41.89,12.48'), fountain);
  assert.equal(linkedPlace(places, '#41.89,12.48~99'), null);
  assert.equal(linkedPlace(places, '#missing'), null);
});

test('directions open walking mode at the exact destination and photo names are encoded', () => {
  const url = new URL(directionsUrl(toilet));
  assert.equal(url.hostname, 'www.google.com');
  assert.equal(url.searchParams.get('travelmode'), 'walking');
  assert.equal(url.searchParams.get('destination'), '41.89,12.48');
  assert.match(photoOf(fountain).src, /Photo%20%26%20street.jpg/);
  assert.equal(photoOf(toilet), null);
});
