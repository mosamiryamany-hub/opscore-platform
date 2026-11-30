'use strict';

const CACHE_NAME = 'opscore-static-v2';
const STATIC_ASSETS = [
  '/index.html',
  '/offline.html',
  '/styles.css',
  '/command-fabric-v3.css',
  '/fabric-core.js',
  '/home-fabric.js',
  '/i18n/i18n-loader.js',
  '/pwa-register.js',
  '/manifest.webmanifest',
  '/icons/opscore-mark.svg'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(STATIC_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(key => key.startsWith('opscore-') && key !== CACHE_NAME).map(key => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Private APIs, authenticated files, map tiles and all non-allowlisted
  // application data remain network-only. No user/tenant data enters Cache Storage.
  if (url.pathname.startsWith('/api/')) return;

  if (request.mode === 'navigate') {
    const publicHome = url.pathname === '/' || url.pathname === '/index.html';
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (publicHome && response.ok && response.type === 'basic') {
          const copy = response.clone();
          await caches.open(CACHE_NAME).then(cache => cache.put('/index.html', copy));
        }
        return response;
      } catch {
        if (publicHome) {
          const cachedHome = await caches.match('/index.html');
          if (cachedHome) return cachedHome;
        }
        return (await caches.match('/offline.html')) || new Response('Offline', {
          status: 503,
          headers: { 'content-type': 'text/plain; charset=utf-8' }
        });
      }
    })());
    return;
  }

  if (!STATIC_ASSETS.includes(url.pathname)) return;

  event.respondWith(
    caches.match(request).then(cached => cached || fetch(request).then(response => {
      if (response.ok && response.type === 'basic') {
        const copy = response.clone();
        caches.open(CACHE_NAME).then(cache => cache.put(request, copy)).catch(() => {});
      }
      return response;
    }))
  );
});
