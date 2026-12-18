import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { accessSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';

// After a build, writes the list of built files into dist/sw.js so the service worker can
// store all of them on the phone when it installs. The cache name changes with every build.
function serviceWorkerFiles() {
  return {
    name: 'service-worker-files',
    apply: (_, { command, mode }) => command === 'build' && mode !== 'android',
    closeBundle() {
      const assets = readdirSync('dist/assets').map((name) => 'assets/' + name);
      const files = ['./', 'data/points.json', 'data/towns.json', 'manifest.json',
        'icon.svg', 'icon-192.png', 'icon-512.png', ...assets];
      for (const path of files) accessSync('dist/' + path);
      const source = readFileSync('dist/sw.js', 'utf8');
      const filled = source.replace('__FILES__', JSON.stringify(files)).replace('__BUILD__', Date.now());
      writeFileSync('dist/sw.js', filled);
    }
  };
}

export default defineConfig({
  // Relative paths, so the site works at a domain root and in a sub-folder alike.
  base: './',
  plugins: [svelte(), serviceWorkerFiles()],
  resolve: {
    // Leaflet 1.9 points bundlers at its non-module build; the cluster plugin needs the module one.
    alias: [{ find: /^leaflet$/, replacement: 'leaflet/dist/leaflet-src.esm.js' }]
  }
});
