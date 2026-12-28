// Service Worker for Registro de Palavras PWA
const CACHE_NAME = 'registro-palavras-v26';
const urlsToCache = [
  './',
  './index.html',
  './css/styles.css',
  './css/fada.css',
  './js/app.js',
  './js/share.js',
    './js/crop.js',
    './js/notes.js',
  './js/ui.js',
  './js/editor.js',
  './js/storage.js',
  './js/auth.js',
  './js/firebase-config.js'
];

// Install event - cache resources
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => {
        console.log('Cache aberto');
        return cache.addAll(urlsToCache.map(url => new Request(url, { cache: 'reload' })));
      })
      .catch(err => {
        console.log('Erro no cache:', err);
      })
  );
  self.skipWaiting();
});

// Activate event - clean old caches
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(cacheNames => {
      return Promise.all(
        cacheNames.map(cacheName => {
          if (cacheName !== CACHE_NAME) {
            console.log('Removendo cache antigo:', cacheName);
            return caches.delete(cacheName);
          }
        })
      );
    })
  );
  self.clients.claim();
});

// Fetch event - network first, fallback to cache
self.addEventListener('fetch', event => {
  // Skip non-GET requests and Firebase/external requests
  if (event.request.method !== 'GET') return;
  if (event.request.url.includes('firebaseapp.com')) return;
  if (event.request.url.includes('googleapis.com')) return;
  if (event.request.url.includes('gstatic.com')) return;

  event.respondWith(
    // 'no-cache' sempre confere com o servidor: evita misturar tela antiga com código novo
    fetch(event.request, { cache: 'no-cache' })
      .then(response => {
        // Clone the response
        const responseClone = response.clone();
        
        // Cache the fetched response
        caches.open(CACHE_NAME)
          .then(cache => {
            cache.put(event.request, responseClone);
          });
        
        return response;
      })
      .catch(() => {
        // If network fails, try cache
        return caches.match(event.request);
      })
  );
});
