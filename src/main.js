import { mount } from 'svelte';
import './app.css';
import App from './App.svelte';

mount(App, { target: document.getElementById('app') });

// The service worker keeps the app and the places on the phone for offline use.
// Android serves the matching files directly from the APK.
if (import.meta.env.PROD && import.meta.env.MODE !== 'android' && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js');
}
