import { parsePlaceLink } from './geo.js';

const KEY = 'fontanelle.preferences';

export function loadPreferences() {
  let prefs;
  try {
    prefs = JSON.parse(localStorage.getItem(KEY));
  } catch {
    // Private browsing or a damaged entry should not prevent opening the map.
  }
  const favorites = Array.isArray(prefs?.favorites) ? prefs.favorites : [];
  return {
    fountains: prefs?.fountains !== false,
    toilets: prefs?.toilets !== false,
    pairs: prefs?.pairs === true,
    favorites: [...new Set(favorites.filter((hash) => typeof hash === 'string' && parsePlaceLink(hash)))]
  };
}

export function savePreferences(prefs) {
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs));
    return true;
  } catch {
    return false;
  }
}
