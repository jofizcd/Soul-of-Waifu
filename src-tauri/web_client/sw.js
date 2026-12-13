const CACHE_VERSION = 'sow-web-v3';
const SHELL = [
    '/',
    '/static/style.css',
    '/static/script.js',
    '/static/markdown.js',
    '/static/manifest.webmanifest',
    '/static/icon-192.png',
    '/static/icon-512.png'
];
self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_VERSION)
            .then((cache) => cache.addAll(SHELL).catch(() => undefined))
            .then(() => self.skipWaiting())
    );
});
self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k))))
            .then(() => self.clients.claim())
    );
});
self.addEventListener('fetch', (event) => {
    const url = new URL(event.request.url);
    if (event.request.method !== 'GET' || url.origin !== self.location.origin) return;
    // Never cache API, WebSocket upgrade or auth-bearing traffic.
    if (url.pathname.startsWith('/api/') || url.pathname === '/ws') return;
    if (event.request.mode === 'navigate') {
        event.respondWith(
            fetch(event.request)
                .then((resp) => {
                    const copy = resp.clone();
                    caches.open(CACHE_VERSION).then((cache) => cache.put('/', copy)).catch(() => undefined);
                    return resp;
                })
                .catch(() => caches.match('/'))
        );
        return;
    }
    event.respondWith(
        fetch(event.request)
            .then((resp) => {
                if (resp.ok) {
                    const copy = resp.clone();
                    caches.open(CACHE_VERSION).then((cache) => cache.put(event.request, copy)).catch(() => undefined);
                }
                return resp;
            })
            .catch(() => caches.match(event.request))
    );
});
