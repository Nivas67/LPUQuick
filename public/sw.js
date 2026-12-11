// LPUQuick High-Performance Ultra-Fast Service Worker (V2026.12.09-V41)
const CACHE_NAME = 'lpuquick-pwa-v41-cart-sync';
const API_CACHE_NAME = 'lpuquick-api-cache-v5-lock-enforce';
const MEDIA_CACHE_NAME = 'lpuquick-media-v1';
const MAX_MEDIA_CACHE_ENTRIES = 150;
const MEDIA_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
let forceReloadMediaUntil = 0;
const forceReloadUrlsUntil = new Map();

function normalizeMediaUrlKey(rawUrl) {
    if (!rawUrl) return '';
    try {
        const parsed = new URL(String(rawUrl), self.location.origin);
        return `${parsed.origin}${parsed.pathname}`;
    } catch (e) {
        return String(rawUrl).split('?')[0];
    }
}

function getUrlBypassDeadline(rawUrl) {
    if (!rawUrl) return 0;
    const exact = forceReloadUrlsUntil.get(String(rawUrl)) || 0;
    const norm = forceReloadUrlsUntil.get(normalizeMediaUrlKey(rawUrl)) || 0;
    return Math.max(exact, norm);
}

function isFreshMediaEntry(cachedResponse, requestUrl = '') {
    if (!cachedResponse) return false;
    const now = Date.now();
    if (now <= forceReloadMediaUntil) return false;
    if (requestUrl && now <= getUrlBypassDeadline(requestUrl)) return false;
    const stamped = Number(cachedResponse.headers?.get('x-sw-cached-at') || 0);
    const headerDate = stamped || Date.parse(cachedResponse.headers?.get('date') || '') || 0;
    if (!headerDate) return false;
    return (now - headerDate) < MEDIA_CACHE_TTL_MS;
}

async function stampMediaResponse(res) {
    try {
        const headers = new Headers(res.headers);
        headers.set('x-sw-cached-at', String(Date.now()));
        const body = res.clone().body;
        return new Response(body, {
            status: res.status,
            statusText: res.statusText,
            headers
        });
    } catch (e) {
        return res.clone();
    }
}

self.addEventListener('message', (event) => {
    const data = event.data || {};
    if (data.type === 'CLEAR_MEDIA_CACHE') {
        forceReloadMediaUntil = Date.now() + 30000;
        const cleanup = caches.delete(MEDIA_CACHE_NAME).catch(() => {});
        if (event.waitUntil) event.waitUntil(cleanup);
    } else if (data.type === 'CLEAR_MEDIA_URL' && data.url) {
        const targetRaw = String(data.url);
        const targetNorm = normalizeMediaUrlKey(targetRaw);
        const deadline = Date.now() + 30000;
        forceReloadUrlsUntil.set(targetRaw, deadline);
        if (targetNorm) forceReloadUrlsUntil.set(targetNorm, deadline);
        const cleanup = caches.open(MEDIA_CACHE_NAME)
            .then(async (cache) => {
                await cache.delete(targetRaw).catch(() => {});
                const keys = await cache.keys().catch(() => []);
                for (const req of keys) {
                    if (req && req.url && (req.url === targetRaw || (targetNorm && normalizeMediaUrlKey(req.url) === targetNorm))) {
                        await cache.delete(req).catch(() => {});
                    }
                }
            })
            .catch(() => {});
        if (event.waitUntil) event.waitUntil(cleanup);
    }
});

async function trimMediaCacheIfNeeded(cache) {
    try {
        const keys = await cache.keys();
        if (keys.length > MAX_MEDIA_CACHE_ENTRIES) {
            const excess = keys.length - MAX_MEDIA_CACHE_ENTRIES;
            for (let i = 0; i < excess; i++) {
                await cache.delete(keys[i]);
            }
        }
    } catch (e) { }
}

// Core lightweight shell assets only (avoid eager multi-MB assets on install)
const STATIC_ASSETS = [
    '/',
    '/index.html',
    '/manifest.json',
    '/favicon.png',
    '/icon-192.png',
    '/css/styles.css?v=20261206_fast1'
];

// Helper: Fetch with timeout for low-signal / spotty network fallback
function fetchWithTimeout(request, timeoutMs = 2500) {
    return new Promise((resolve, reject) => {
        const controller = new AbortController();
        const timer = setTimeout(() => {
            controller.abort();
            reject(new Error('NETWORK_TIMEOUT'));
        }, timeoutMs);

        fetch(request, { cache: 'no-store', signal: controller.signal })
            .then((res) => {
                clearTimeout(timer);
                resolve(res);
            })
            .catch((err) => {
                clearTimeout(timer);
                reject(err);
            });
    });
}

// Install: Pre-cache core shell
self.addEventListener('install', (event) => {
    self.skipWaiting();
    event.waitUntil(
        caches.open(CACHE_NAME).then((cache) => {
            return cache.addAll(STATIC_ASSETS).catch((err) => {
                console.warn('[SW] Core shell cache note:', err);
            });
        })
    );
});

// Activate: Immediately purge outdated legacy caches and claim clients
self.addEventListener('activate', (event) => {
    event.waitUntil(
        Promise.all([
            caches.keys().then((keys) => {
                return Promise.all(
                    keys.map((key) => {
                        if (key !== CACHE_NAME && key !== API_CACHE_NAME && key !== MEDIA_CACHE_NAME) {
                            console.log('[SW] Purging outdated cache:', key);
                            return caches.delete(key);
                        }
                    })
                );
            }),
            self.clients.claim()
        ])
    );
});

// Fetch Strategy with Low-Signal & Offline Resilience:
// 1. Read-only Public Catalog GET APIs -> Network-First with 2.2s timeout fallback to API cache
// 2. JavaScript Application Code & HTML -> Network-First with 1.8s timeout fallback to core shell cache
// 3. Static Media / Images / Fonts -> Cache-First for instant mobile rendering
self.addEventListener('fetch', (event) => {
    const url = new URL(event.request.url);

    const isPublicSupabaseStorageImage = url.hostname.endsWith('.supabase.co') && url.pathname.startsWith('/storage/v1/object/public/');

    // Skip non-GET requests, non-storage Supabase API/Realtime/Auth calls, and isolated Admin/Partner/Sandbox-Return routes
    if (event.request.method !== 'GET' ||
        url.pathname.startsWith('/admin') ||
        url.pathname.startsWith('/ad-new') ||
        url.pathname.startsWith('/partner') ||
        url.pathname === '/sandbox-payment-return' ||
        url.pathname === '/sandbox-payment' ||
        (url.hostname.includes('supabase.co') && !isPublicSupabaseStorageImage)) {
        return;
    }

    // 1. Read-Only Public Catalog GET APIs (never cache authenticated requests or no-store/private responses)
    const hasAuthCredHeaders = Boolean(
        event.request.headers.get('authorization') ||
        event.request.headers.get('x-admin-token') ||
        event.request.headers.get('x-admin-key') ||
        event.request.headers.get('x-partner-token') ||
        event.request.headers.get('x-financial-token') ||
        event.request.headers.get('x-customer-token')
    );
    const isPublicCatalogApi = !hasAuthCredHeaders && (
        url.pathname === '/api/banners' ||
        (url.pathname.startsWith('/api/products') && !url.pathname.includes('/admin')) ||
        url.pathname.startsWith('/api/categories')
    );

    if (isPublicCatalogApi) {
        event.respondWith(
            fetchWithTimeout(event.request, 3500)
                .then((networkResponse) => {
                    const cc = String(networkResponse?.headers?.get('cache-control') || '').toLowerCase();
                    if (networkResponse && networkResponse.status === 200 && !cc.includes('no-store') && !cc.includes('private')) {
                        const clone = networkResponse.clone();
                        caches.open(API_CACHE_NAME).then((cache) => cache.put(event.request, clone));
                    }
                    return networkResponse;
                })
                .catch(() => {
                    // Spotty / weak connection timeout or offline: serve cached snapshot
                    return caches.open(API_CACHE_NAME).then((cache) => {
                        return cache.match(event.request).then((cached) => {
                            if (cached) return cached;
                            // If no cache, return clean JSON fallback
                            return new Response(JSON.stringify({ offline: true }), {
                                status: 200,
                                headers: { 'Content-Type': 'application/json' }
                            });
                        });
                    });
                })
        );
        return;
    }

    // Skip other dynamic APIs (auth, cart mutations, checkout, notifications)
    if (url.pathname.startsWith('/api/')) {
        return;
    }

    // 2. Application Core Shell (same-origin HTML, JS, CSS): Network-First with fast timeout fallback so updates ship immediately
    if (url.origin === self.location.origin && (url.pathname.endsWith('.js') || url.pathname === '/' || url.pathname.endsWith('.html') || url.pathname.endsWith('.css'))) {
        event.respondWith(
            fetchWithTimeout(event.request, 2200)
                .then((networkResponse) => {
                    if (networkResponse && networkResponse.status === 200 && networkResponse.type === 'basic') {
                        const ct = (networkResponse.headers.get('content-type') || '').toLowerCase();
                        const expectsJsOrCss = url.pathname.endsWith('.js') || url.pathname.endsWith('.css');
                        if (!expectsJsOrCss || !ct.includes('text/html')) {
                            const clone = networkResponse.clone();
                            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
                        }
                    }
                    return networkResponse;
                })
                .catch(() => {
                    return caches.open(CACHE_NAME).then((cache) => {
                        return cache.match(event.request).then((cached) => {
                            if (cached) return cached;
                            if (url.pathname === '/' || url.pathname.endsWith('.html')) {
                                return caches.match('/index.html');
                            }
                            return new Response('Offline', { status: 503, statusText: 'Service Unavailable' });
                        });
                    });
                })
        );
        return;
    }

    // 3. Static Media, Images, Fonts, Icons (local + public Supabase Storage images): Bounded TTL Cache + Admin Replace Invalidation
    const targetMediaCache = isPublicSupabaseStorageImage || url.pathname.startsWith('/uploads/') || url.pathname.startsWith('/img/')
        ? MEDIA_CACHE_NAME
        : CACHE_NAME;

    if (targetMediaCache === MEDIA_CACHE_NAME) {
        event.respondWith(
            caches.open(MEDIA_CACHE_NAME).then(async (cache) => {
                const now = Date.now();
                const bypassReload = now <= forceReloadMediaUntil || now <= getUrlBypassDeadline(event.request.url);
                const cachedResponse = await cache.match(event.request);
                if (!bypassReload && isFreshMediaEntry(cachedResponse, event.request.url)) {
                    return cachedResponse;
                }

                const cacheMode = bypassReload ? 'reload' : 'no-cache';
                const fetchFresh = async () => {
                    if (isPublicSupabaseStorageImage) {
                        try {
                            const corsReq = new Request(event.request.url, { mode: 'cors', credentials: 'omit', cache: cacheMode });
                            return await fetch(corsReq);
                        } catch (corsErr) {
                            return await fetch(event.request, { cache: cacheMode });
                        }
                    }
                    return await fetch(event.request, { cache: cacheMode });
                };

                try {
                    const networkResponse = await fetchFresh();
                    if (networkResponse && networkResponse.status === 200 && (networkResponse.type === 'basic' || networkResponse.type === 'cors')) {
                        const stamped = await stampMediaResponse(networkResponse);
                        cache.put(event.request, stamped).then(() => trimMediaCacheIfNeeded(cache)).catch(() => {});
                    }
                    return networkResponse;
                } catch (err) {
                    if (cachedResponse) return cachedResponse;
                    return new Response('', { status: 408, statusText: 'Request Timeout' });
                }
            })
        );
        return;
    }

    event.respondWith(
        caches.match(event.request).then((cachedResponse) => {
            if (cachedResponse) return cachedResponse;

            return fetch(event.request).then((networkResponse) => {
                if (networkResponse && networkResponse.status === 200 && (networkResponse.type === 'basic' || networkResponse.type === 'cors')) {
                    const responseClone = networkResponse.clone();
                    caches.open(CACHE_NAME).then((cache) => cache.put(event.request, responseClone));
                }
                return networkResponse;
            }).catch(() => {
                return new Response('', { status: 408, statusText: 'Request Timeout' });
            });
        })
    );
});

// ============================================================
// WEB PUSH NOTIFICATIONS: Background alerts even when closed
// ============================================================
self.addEventListener('push', (event) => {
    let payload = {
        title: '🛵 LPUQuick Delivery Alert',
        body: 'New order update available.',
        icon: '/icon-192.png',
        badge: '/favicon.png',
        tag: 'lpuquick-alert-' + Date.now(),
        data: { url: '/ad-new/#orders' }
    };

    if (event.data) {
        try {
            payload = event.data.json();
        } catch (e) {
            payload.body = event.data.text();
        }
    }

    const options = {
        body: payload.body,
        icon: payload.icon || '/icon-192.png',
        badge: payload.badge || '/favicon.png',
        image: payload.image || undefined,
        tag: payload.tag || 'lpuquick-notification',
        renotify: payload.renotify !== undefined ? payload.renotify : true,
        requireInteraction: payload.requireInteraction !== undefined ? payload.requireInteraction : true,
        data: payload.data || { url: '/ad-new/#orders' },
        vibrate: payload.vibrate || [300, 100, 300, 100, 400],
        actions: payload.actions || [
            { action: 'open', title: 'Open Hub' }
        ]
    };

    event.waitUntil(
        self.registration.showNotification(payload.title, options)
    );
});

self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    const notificationData = event.notification.data || {};
    let targetUrl = '/ad-new/#orders';
    if (notificationData.url && typeof notificationData.url === 'string') {
        try {
            const parsedTarget = new URL(notificationData.url, self.location.origin);
            if (parsedTarget.origin === self.location.origin && (parsedTarget.protocol === 'https:' || parsedTarget.protocol === 'http:')) {
                targetUrl = parsedTarget.pathname + parsedTarget.search + parsedTarget.hash;
            }
        } catch (e) {
            targetUrl = '/';
        }
    }

    // Track click for broadcast campaigns
    if (notificationData.campaignId) {
        fetch('/api/notifications/track-click', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ campaignId: notificationData.campaignId })
        }).catch(() => { });
    }

    event.waitUntil(
        clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
            // If customer app or admin window already open, focus it and navigate
            for (const client of windowClients) {
                if ('focus' in client) {
                    if (notificationData.orderId && (client.url.includes('/admin') || client.url.includes('/ad-new'))) {
                        client.postMessage({
                            type: 'NAVIGATE_ORDER',
                            orderId: notificationData.orderId,
                            action: notificationData.action || 'open'
                        });
                    }
                    if (client.navigate) {
                        client.navigate(targetUrl);
                    }
                    return client.focus();
                }
            }
            // Otherwise open a new window
            if (clients.openWindow) {
                return clients.openWindow(targetUrl);
            }
        })
    );
});
