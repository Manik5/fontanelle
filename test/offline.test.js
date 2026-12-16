import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

test('offline navigation and data use the installed version, leaving map tiles and other caches alone', async () => {
  const scope = 'https://example.test/fontanelle/';
  const events = {};
  const files = new Set();
  const deleted = [];
  const cache = {
    addAll(requests) { for (const request of requests) files.add(request.url); },
    match(key) {
      const url = new URL(key.url ?? key, scope).href;
      if (files.has(url)) return url;
    }
  };
  const script = readFileSync('public/sw.js', 'utf8');
  runInNewContext(script, {
    __FILES__: ['./', 'data/points.json'],
    Request: class { constructor(path) { this.url = new URL(path, scope).href; } },
    self: {
      registration: { scope }, addEventListener(name, callback) { events[name] = callback; },
      skipWaiting() {}, clients: { claim() {} }
    },
    caches: {
      open: async () => cache, keys: async () => ['other-site', 'fontanelle-' + scope + '-old'],
      delete: (key) => deleted.push(key)
    },
    fetch() { throw new Error('No network'); }
  });
  async function fire(name, request) {
    let result;
    function save(value) { result = value; }
    events[name]({ request, waitUntil: save, respondWith: save });
    return result;
  }
  await fire('install');
  await fire('activate');
  assert.deepEqual(deleted, ['fontanelle-' + scope + '-old']);
  assert.equal(await fire('fetch', { method: 'GET', url: scope + 'index.html', mode: 'navigate' }), scope);
  const data = scope + 'data/points.json';
  assert.equal(await fire('fetch', { method: 'GET', url: data }), data);
  assert.equal(await fire('fetch', { method: 'GET', url: 'https://tile.openstreetmap.org/' }), undefined);
});
