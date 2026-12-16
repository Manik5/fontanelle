import { localFountainName, walkMinutes } from './geo.js';
import { t } from './i18n.js';

export function kindOf(place) {
  return place[2] === 'f' ? t.fountain : t.toilet;
}

export function nameOf(place) {
  if (place[3]) return place[3];
  if (place[2] === 'f') return localFountainName(place[0], place[1]) || t.fountain;
  return t.toilet;
}

export function walkText(metres) {
  return metres > 3000 ? '' : t.about + ' ' + walkMinutes(metres) + ' ' + t.minutesOnFoot;
}

export function directionsUrl(place, firstStop) {
  const route = 'https://www.google.com/maps/dir/?api=1&travelmode=walking&destination=' + place[0] + ',' + place[1];
  return firstStop ? route + '&waypoints=' + firstStop[0] + ',' + firstStop[1] : route;
}

export function accessFacts(place) {
  const [, , , , fee, wheelchair] = place;
  const facts = [];
  if (/^\d+([.,]\d+)?$/.test(fee)) facts.push(t.fee + ' ' + fee);
  else if (fee) facts.push(fee === 'no' ? t.free : fee === 'yes' ? t.paid : fee);
  if (wheelchair === 'yes') facts.push(t.wheelchairYes);
  if (wheelchair === 'limited') facts.push(t.wheelchairLimited);
  if (wheelchair === 'no') facts.push(t.wheelchairNo);
  return facts;
}

export function factsOf(place) {
  const [, , kind, , , , hours, , changing] = place;
  const facts = accessFacts(place);
  if (kind === 'f') facts.unshift(t.drinkingWater);
  if (changing === 'yes') facts.push(t.changingTable);
  if (hours) facts.push(hours);
  return facts;
}

export function photoOf(place) {
  const photo = place[7] || '';
  const id = encodeURIComponent(photo.slice(2));
  if (photo.startsWith('c:')) {
    return {
      src: 'https://commons.wikimedia.org/wiki/Special:FilePath/' + id + '?width=640',
      page: 'https://commons.wikimedia.org/wiki/File:' + id
    };
  }
  if (photo.startsWith('p:')) {
    return {
      src: 'https://api.panoramax.xyz/api/pictures/' + id + '/thumb.jpg',
      page: 'https://api.panoramax.xyz/#focus=pic&pic=' + id
    };
  }
  return null;
}
