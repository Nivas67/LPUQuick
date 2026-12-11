// LPUQuick High-Speed API Client with Intelligent Request Caching
const API_BASE = (typeof window !== 'undefined' && window.location && window.location.origin && window.location.origin !== 'null') ? `${window.location.origin}/api` : '/api';

const searchCache = new Map();
let categoriesCache = null;
let categoriesCacheTime = 0;
let categoriesCacheHostel = null;
let homeFeedCache = null;
let homeFeedCacheTime = 0;
let homeFeedCacheUserId = null;

window.__cachedProducts = window.__cachedProducts || new Map();

function indexProducts(items, markFullCatalog = false) {
    if (!Array.isArray(items)) return;
    items.forEach(p => {
        if (p && p.id) {
            window.__cachedProducts.set(p.id, p);
        }
    });
    if (markFullCatalog && items.length > 0) {
        window.__fullCatalogIndexed = true;
    }
}

function getCatalogSignature(items) {
    if (!Array.isArray(items)) return '';
    return items.map(p => `${p.id}:${p.name}:${p.price}:${p.mrp}:${p.stock_left}:${p.in_stock}:${p.image_url || ''}:${p.updated_at || ''}:${p.version || 1}:${p.deleted ? 1 : 0}`).join('|');
}

function checkCatalogMediaVersionBump(data) {
    if (!data || typeof window === 'undefined' || typeof localStorage === 'undefined') return;
    try {
        // Selective URL invalidation ONLY when actual image_url changes, banner updates, or server flags same-URL image replacement
        const invalidateUrl = (u) => {
            if (u && typeof api?.invalidateMediaUrl === 'function') {
                api.invalidateMediaUrl(u);
            }
        };

        if (Array.isArray(data.all_products) && data.all_products.length > 0) {
            let prevProdImgs = {};
            try {
                prevProdImgs = JSON.parse(localStorage.getItem('lpuquick_media_prod_imgs') || '{}') || {};
            } catch (e) { prevProdImgs = {}; }
            const nextProdImgs = {};
            let prodImgChanged = false;
            const hasPrevProdMap = Object.keys(prevProdImgs).length > 0;
            for (const p of data.all_products) {
                if (!p || !p.id) continue;
                const nextUrl = String(p.image_url || '');
                nextProdImgs[p.id] = nextUrl;
                if (hasPrevProdMap && prevProdImgs[p.id] !== undefined && prevProdImgs[p.id] !== nextUrl) {
                    prodImgChanged = true;
                    invalidateUrl(prevProdImgs[p.id]);
                    invalidateUrl(nextUrl);
                }
            }
            if (!hasPrevProdMap || prodImgChanged || Object.keys(prevProdImgs).length !== Object.keys(nextProdImgs).length) {
                try {
                    const serialized = JSON.stringify(nextProdImgs);
                    if (serialized.length <= 150000) localStorage.setItem('lpuquick_media_prod_imgs', serialized);
                } catch (e) { }
            }
        }

        if (Array.isArray(data.banners) && data.banners.length > 0) {
            let prevBanners = {};
            try {
                prevBanners = JSON.parse(localStorage.getItem('lpuquick_media_banner_sigs') || '{}') || {};
            } catch (e) { prevBanners = {}; }
            const nextBanners = {};
            let bannerChanged = false;
            const hasPrevBannerMap = Object.keys(prevBanners).length > 0;
            for (const b of data.banners) {
                if (!b || !b.id) continue;
                const sig = `${b.image_url || ''}|${b.updated_at || ''}`;
                nextBanners[b.id] = sig;
                if (hasPrevBannerMap && prevBanners[b.id] && prevBanners[b.id] !== sig) {
                    bannerChanged = true;
                    const oldUrl = prevBanners[b.id].split('|')[0];
                    invalidateUrl(oldUrl);
                    invalidateUrl(b.image_url);
                }
            }
            if (!hasPrevBannerMap || bannerChanged || Object.keys(prevBanners).length !== Object.keys(nextBanners).length) {
                try {
                    localStorage.setItem('lpuquick_media_banner_sigs', JSON.stringify(nextBanners));
                } catch (e) { }
            }
        }

        if (Array.isArray(data.media_updates) && data.media_updates.length > 0) {
            const seenTs = Number(localStorage.getItem('lpuquick_media_updates_ts') || 0);
            let maxTs = seenTs;
            for (const entry of data.media_updates) {
                if (entry && entry.url && Number(entry.ts) > seenTs) {
                    invalidateUrl(entry.url);
                    if (Number(entry.ts) > maxTs) maxTs = Number(entry.ts);
                }
            }
            if (maxTs > seenTs) {
                try { localStorage.setItem('lpuquick_media_updates_ts', String(maxTs)); } catch (e) { }
            }
        }
    } catch (e) { }
}

window.__pendingCartSync = window.__pendingCartSync || {};
window.__cartSyncDebounceTimers = window.__cartSyncDebounceTimers || {};

function updateLocalCartState(cartData) {
    window.cartState = window.cartState || {};
    window.__pendingCartSync = window.__pendingCartSync || {};
    if (cartData && Array.isArray(cartData.items)) {
        const nextState = {};
        cartData.items.forEach(i => {
            if (i.product_id) {
                const isPending = window.__pendingCartSync[i.product_id];
                const finalQty = isPending !== undefined ? isPending.targetQty : (Number(i.quantity) || 0);
                if (finalQty > 0) {
                    nextState[i.product_id] = {
                        cart_id: i.cart_id || i.id,
                        quantity: finalQty,
                        price: Number(i.price) || 0,
                        name: i.name || '',
                        image_url: i.image_url || ''
                    };
                }
            }
        });
        // Also preserve any pending items with targetQty > 0
        Object.entries(window.__pendingCartSync).forEach(([pid, syncInfo]) => {
            if (syncInfo && syncInfo.targetQty > 0 && !nextState[pid]) {
                const cachedProd = window.__cachedProducts?.get(pid);
                nextState[pid] = {
                    cart_id: syncInfo.cartId || `temp_${pid}`,
                    quantity: syncInfo.targetQty,
                    price: Number(cachedProd?.price) || 0,
                    name: cachedProd?.name || '',
                    image_url: cachedProd?.image_url || ''
                };
            }
        });
        window.cartState = nextState;
    }
    if (typeof window.updateGlobalCartBadges === 'function') {
        window.updateGlobalCartBadges();
    }
}

// Atomic Optimistic Cart State & Fast-Tap Debounced Syncer (< 1ms UI response, 100% accurate count)
window.setOptimisticCartQuantity = function(productId, targetQty, maxStock = 50, onSynced = null) {
    if (!productId) return;
    if (window.__isUserBlocked) {
        alert(`⛔ Account Suspended:\n\nYou are blocked due to ${(window.__userBlockReason || 'fake orders').toLowerCase()}.\n\nPlease contact BH13 Central Campus Hub.`);
        if (typeof window.syncUserBlockStatus === 'function') window.syncUserBlockStatus();
        return;
    }
    const uid = typeof window.getEffectiveUserId === 'function' ? window.getEffectiveUserId() : window.CURRENT_USER_ID;
    window.cartState = window.cartState || {};
    window.__pendingCartSync = window.__pendingCartSync || {};
    window.__cartSyncDebounceTimers = window.__cartSyncDebounceTimers || {};

    // 1. Clamp target quantity to [0, maxStock] (safeguard against accidental 0 maxStock)
    const effectiveMax = Number(maxStock) > 0 ? Number(maxStock) : 50;
    const clampedQty = Math.max(0, Math.min(Number(targetQty), effectiveMax));
    
    // Track original confirmed quantity for rollback on network failure
    if (!window.__pendingCartSync[productId]) {
        let existingConfirmed = window.cartState[productId]?.quantity;
        if (existingConfirmed === undefined && typeof document !== 'undefined') {
            const domCartRow = document.querySelector(`.cart-row[data-product-id="${productId}"]`);
            if (domCartRow) {
                const domQty = parseInt(domCartRow.querySelector('.qty-num')?.textContent || '0');
                if (domQty > 0) existingConfirmed = domQty;
            }
        }
        window.__pendingCartSync[productId] = {
            confirmedQty: existingConfirmed !== undefined ? existingConfirmed : 0,
            cartId: window.cartState[productId]?.cart_id || null,
            targetQty: clampedQty
        };
    } else {
        window.__pendingCartSync[productId].targetQty = clampedQty;
    }

    // 2. Synchronous Instant State & DOM update (0ms UI lag)
    if (clampedQty > 0) {
        if (typeof localStorage !== 'undefined') {
            try { localStorage.removeItem('lpuquick_guest_cart_empty'); } catch (e) { }
        }
        window.cartState[productId] = {
            quantity: clampedQty,
            cart_id: window.cartState[productId]?.cart_id || window.__pendingCartSync[productId]?.cartId || `temp_${productId}`
        };
    } else {
        delete window.cartState[productId];
    }

    // 3. Synchronously update cartMemoryCache so getCart() and page renders are always 100% accurate
    if (cartMemoryCache && Array.isArray(cartMemoryCache.items)) {
        if (clampedQty <= 0) {
            cartMemoryCache.items = cartMemoryCache.items.filter(it => it.product_id !== productId);
        } else {
            const existing = cartMemoryCache.items.find(it => it.product_id === productId);
            if (existing) {
                existing.quantity = clampedQty;
            } else {
                const cachedProd = window.__cachedProducts?.get(productId);
                cartMemoryCache.items.push({
                    id: `temp_${productId}`,
                    cart_id: `temp_${productId}`,
                    product_id: productId,
                    quantity: clampedQty,
                    name: cachedProd?.name || 'Item',
                    price: Number(cachedProd?.price) || 0,
                    mrp: Number(cachedProd?.mrp) || Number(cachedProd?.price) || 0,
                    image_url: cachedProd?.image_url || '',
                    in_stock: true,
                    stock_left: maxStock
                });
            }
        }

        // Clean deduplication
        const unique = new Map();
        for (const it of cartMemoryCache.items) {
            if (it.product_id && !unique.has(it.product_id)) {
                unique.set(it.product_id, it);
            }
        }
        cartMemoryCache.items = Array.from(unique.values());

        // Recompute pricing
        const list = cartMemoryCache.items;
        const totalQuantity = list.reduce((sum, it) => sum + (Number(it.quantity) || 1), 0);
        const totalMrp = list.reduce((sum, it) => sum + ((Number(it.mrp) || Number(it.price) || 0) * (Number(it.quantity) || 1)), 0);
        const subtotal = list.reduce((sum, it) => sum + ((Number(it.price) || 0) * (Number(it.quantity) || 1)), 0);
        const mrpDiscount = Math.max(0, totalMrp - subtotal);
        const s = window.latestCheckoutSettings || {};
        let isOfferActive = Boolean(s.offers_enabled !== false);
        const minOrderVal = Number(s.minimum_order_value) || 250;
        const meetsMinOrder = subtotal >= minOrderVal;
        let discount = 0;
        if (isOfferActive && meetsMinOrder && subtotal > 0) {
            if (s.offer_type === 'percentage') {
                const raw = Math.round(subtotal * (Number(s.offer_value || 0) / 100));
                const maxD = Number(s.maximum_discount) || 0;
                discount = maxD > 0 ? Math.min(raw, maxD) : raw;
            } else if (s.offer_type === 'fixed') {
                discount = Math.min(subtotal, Number(s.offer_value) || 0);
            }
        }
        const handling = (s.handling_fee_enabled !== false && list.length > 0) ? (Number(s.handling_fee) !== undefined && !isNaN(Number(s.handling_fee)) ? Number(s.handling_fee) : 3) : 0;
        const baseDelivery = Math.max(0, Number(s.delivery_fee) || 0);
        let delivery = 0;
        let isFreeDelivery = false;
        if (list.length > 0) {
            if (baseDelivery <= 0) {
                delivery = 0;
                isFreeDelivery = true;
            } else {
                const meetsFreeThreshold = s.free_delivery_enabled && subtotal >= (Number(s.free_delivery_threshold) || 0);
                const meetsFreeOffer = isOfferActive && s.offer_type === 'free_delivery' && meetsMinOrder;
                if (meetsFreeThreshold || meetsFreeOffer) {
                    delivery = 0;
                    isFreeDelivery = true;
                } else {
                    delivery = baseDelivery;
                }
            }
        }
        const total = Math.max(0, subtotal - discount + delivery + handling);
        const min_order_value = Number(s.min_cart_value) || 35;
        const is_min_order_met = subtotal >= min_order_value;
        const min_order_shortfall = Math.max(0, min_order_value - subtotal);
        const deliverySavings = isFreeDelivery ? (baseDelivery > 0 ? baseDelivery : 25) : 0;
        const total_savings = mrpDiscount + discount + deliverySavings;

        cartMemoryCache.item_count = totalQuantity;
        cartMemoryCache.total_items = totalQuantity;
        cartMemoryCache.pricing = {
            subtotal,
            total_mrp: totalMrp,
            mrp_discount: mrpDiscount,
            discount5: discount,
            bulk_discount: discount,
            global_discount: discount,
            delivery_fee: delivery,
            platform_fee: handling,
            handling_fee: handling,
            tax: 0,
            total,
            total_savings,
            min_order_value,
            is_min_order_met,
            min_order_shortfall,
            item_count: totalQuantity,
            total_items: totalQuantity
        };
        cartMemoryCacheTime = Date.now();
    }
    
    if (typeof window.updateSingleProductSlot === 'function') {
        window.updateSingleProductSlot(productId);
    }
    if (typeof window.updateGlobalCartBadges === 'function') {
        window.updateGlobalCartBadges();
    }

    // 4. Clear existing debounce timer for this product
    if (window.__cartSyncDebounceTimers[productId]) {
        clearTimeout(window.__cartSyncDebounceTimers[productId]);
    }

    // 5. Debounce network dispatch (150ms) via authoritative atomic set-quantity route
    window.__cartSyncDebounceTimers[productId] = setTimeout(async () => {
        delete window.__cartSyncDebounceTimers[productId];
        const syncInfo = window.__pendingCartSync[productId];
        if (!syncInfo) return;

        const finalQty = syncInfo.targetQty;
        delete window.__pendingCartSync[productId];

        try {
            const res = await window.api.setCartQuantity(uid, productId, finalQty);
            if (res && Array.isArray(res.items)) {
                cartMemoryCache = res;
                cartMemoryCacheTime = Date.now();
                updateLocalCartState(res);
            }
            if (typeof onSynced === 'function') onSynced(finalQty);
        } catch (err) {
            console.error('[Cart Sync Error]', err);
            // Rollback on server error
            if (syncInfo.confirmedQty > 0) {
                window.cartState[productId] = { quantity: syncInfo.confirmedQty, cart_id: syncInfo.cartId };
            } else {
                delete window.cartState[productId];
            }
            if (typeof window.updateSingleProductSlot === 'function') {
                window.updateSingleProductSlot(productId);
            }
            if (typeof window.updateGlobalCartBadges === 'function') {
                window.updateGlobalCartBadges();
            }
            if (err && err.code === 'MIXED_HOSTELS' && finalQty > 0 && typeof window.showMixedHostelClearPrompt === 'function') {
                window.showMixedHostelClearPrompt({
                    productId,
                    quantity: finalQty,
                    message: err.message,
                    cartHostel: err.cartHostel,
                    productHostel: err.productHostel
                });
            } else if (typeof window.showClientToast === 'function') {
                window.showClientToast(err.message || 'Cart sync error', 'warning', 'inventory_2');
            }
            if (typeof onSynced === 'function') onSynced(syncInfo.confirmedQty);
        }
    }, 150);
};

let cartMemoryCache = null;
let cartMemoryCacheTime = 0;
let cartMemoryCacheKey = '';
let cartCacheEpoch = 0;
const cartInFlight = new Map();

let ordersMemoryCache = null;
let ordersMemoryCacheTime = 0;
let ordersMemoryCacheKey = '';
let activeOrderMemoryCache = null;
let activeOrderMemoryCacheTime = 0;
let activeOrderMemoryCacheKey = '';
let ordersCacheEpoch = 0;
const ordersInFlight = new Map();
const activeOrderInFlight = new Map();

let homeCacheEpoch = 0;
let checkoutSettingsCache = null;
let checkoutSettingsCacheTime = 0;
let checkoutSettingsInFlight = null;

let productsMemoryCache = new Map();
let productsMemoryCacheTime = new Map();

function getCustomerAuthFingerprint() {
    try {
        if (typeof localStorage !== 'undefined') {
            const tok = localStorage.getItem('lpuquick_token') || sessionStorage.getItem('lpuquick_token') || '';
            if (tok) return `tok_${tok.slice(-12)}_${tok.length}`;
        }
    } catch (e) { }
    return 'anon';
}

function getCustomerAuthHeaders(extra = {}) {
    const headers = { ...extra };
    try {
        if (typeof localStorage !== 'undefined') {
            const tok = localStorage.getItem('lpuquick_token') || sessionStorage.getItem('lpuquick_token') || '';
            if (tok) {
                headers['x-customer-token'] = tok;
                if (!headers['Authorization']) {
                    headers['Authorization'] = `Bearer ${tok}`;
                }
            }
        }
    } catch (e) {}
    return headers;
}

const api = {
    // Auth
    async signin(email, password) {
        const res = await fetch(`${API_BASE}/auth/signin`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'same-origin',
            body: JSON.stringify({ email, password })
        });
        return res.json();
    },
    async signup(data) {
        const res = await fetch(`${API_BASE}/auth/signup`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'same-origin',
            body: JSON.stringify(data || {})
        });
        return res.json();
    },
    async googleAuth(payload = {}) {
        try {
            const res = await fetch(`${API_BASE}/auth/google`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                body: JSON.stringify(payload || {})
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok && data && !data.error) {
                data.error = `Authentication failed (${res.status})`;
            }
            return data;
        } catch (err) {
            console.error('[API googleAuth Error]:', err);
            return { error: err.message || 'Network error during Google authentication.' };
        }
    },
    async getSession() {
        const res = await fetch(`${API_BASE}/auth/session`, {
            headers: getCustomerAuthHeaders(),
            credentials: 'same-origin'
        });
        if (!res.ok) return null;
        return res.json();
    },
    async logout() {
        const res = await fetch(`${API_BASE}/auth/logout`, {
            method: 'POST',
            headers: getCustomerAuthHeaders({ 'Content-Type': 'application/json' }),
            credentials: 'same-origin'
        });
        return res.json();
    },
    async sendOtp(phone, userId = null) {
        const res = await fetch(`${API_BASE}/auth/send-otp`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ phone, userId })
        });
        return res.json();
    },
    async verifyOtp(phone, otp, userId = null) {
        const res = await fetch(`${API_BASE}/auth/verify-otp`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ phone, otp, userId })
        });
        return res.json();
    },

    // Active Hostels with Intelligent SWR Memory Cache (0ms Instant Lookups + Edge CDN Friendly)
    async getActiveHostels(forceRefresh = false) {
        const now = Date.now();
        const cacheAge = now - (window.__activeHostelsCacheTime || 0);

        // 1. Instant Cache Hit (Fresh within 60s to match Vercel Edge CDN)
        if (!forceRefresh && window.__activeHostelsCache && Array.isArray(window.__activeHostelsCache) && window.__activeHostelsCache.length > 0 && cacheAge < 60000) {
            return window.__activeHostelsCache;
        }

        const fetchHostelsList = () => {
            if (!forceRefresh && window.__activeHostelsInFlightPromise) {
                return window.__activeHostelsInFlightPromise;
            }
            const endpointUrl = forceRefresh ? `${API_BASE}/hostels/active?_t=${Date.now()}` : `${API_BASE}/hostels/active`;
            const reqPromise = fetch(endpointUrl)
                .then(r => r.json())
                .then(data => {
                    const list = (data && Array.isArray(data.hostels)) ? data.hostels : [];
                    if (list.length > 0) {
                        window.__activeHostelsCache = list;
                        window.__activeHostelsCacheTime = Date.now();
                        try { localStorage.setItem('lpuquick_active_hostels', JSON.stringify(list)); } catch (e) { }
                        window.dispatchEvent(new CustomEvent('lpuquick:hostels_updated', { detail: list }));
                    }
                    return list;
                })
                .finally(() => {
                    if (window.__activeHostelsInFlightPromise === reqPromise) {
                        window.__activeHostelsInFlightPromise = null;
                    }
                });
            if (!forceRefresh) {
                window.__activeHostelsInFlightPromise = reqPromise;
            }
            return reqPromise;
        };

        // 2. SWR: If we have cache older than 60s, return immediately and revalidate via Edge CDN in background
        if (!forceRefresh && window.__activeHostelsCache && Array.isArray(window.__activeHostelsCache) && window.__activeHostelsCache.length > 0) {
            fetchHostelsList().catch(() => {});
            return window.__activeHostelsCache;
        }

        // 3. Fresh Network Fetch (cold start or explicit forceRefresh)
        try {
            const list = await fetchHostelsList();
            if (list && list.length > 0) return list;
            return window.__activeHostelsCache || list || [];
        } catch (e) {
            return window.__activeHostelsCache || [
                { id: 'BH-13', name: 'Boys Hostel 13', status: 'ACTIVE', blocks: ['Block A', 'Block B', 'Hostel Main Gate'] },
                { id: 'GH12', name: 'Girls Hostel 12', status: 'ACTIVE', blocks: ['Block A', 'Block B', 'Block C', 'Hostel Main Gate'] },
                { id: 'GH 11', name: 'Girls Hostel 11', status: 'ACTIVE', blocks: ['Block A', 'Block B', 'Hostel Main Gate'] },
                { id: 'BH-12', name: 'Boys Hostel 12', status: 'ACTIVE', blocks: ['Block A', 'Block B'] },
                { id: 'GH-1', name: 'Girls Hostel 1', status: 'ACTIVE', blocks: ['Block A'] }
            ];
        }
    },

    clearHomeCache() {
        homeFeedCache = null;
        homeFeedCacheTime = 0;
        homeFeedCacheUserId = null;
    },

    // Home with Instant Persistent Snapshot + Parallel Prefetch SWR (0ms repeat boot)
    async fetchHome(userId = null, hostelId = null, force = false) {
        const uid = userId || (typeof window.getEffectiveUserId === 'function' ? window.getEffectiveUserId() : window.CURRENT_USER_ID) || '';
        const targetHostel = hostelId || window.currentHostelId || localStorage.getItem('lpuquick_hostel_id') || 'BH-13';
        const tz = new Date().getTimezoneOffset();
        const baseHomeUrl = `${API_BASE}/home?tz=${tz}&hostel_id=${encodeURIComponent(targetHostel)}`;
        const url = force ? `${baseHomeUrl}&force=true&_t=${Date.now()}` : baseHomeUrl;
        const now = Date.now();
        const authSig = getCustomerAuthFingerprint();
        const homeCacheKey = `${uid}:${targetHostel}:${authSig}`;
        const homeInFlightKey = `${targetHostel}:${uid}:${authSig}`;
        const snapKey = `lpuquick_home_snap_v1:${targetHostel}`;

        const readPersistedHomeSnapshot = () => {
            try {
                const raw = localStorage.getItem(snapKey);
                if (!raw) return null;
                const parsed = JSON.parse(raw);
                if (!parsed || !Array.isArray(parsed.all_products) || parsed.all_products.length === 0) return null;
                if (now - Number(parsed._savedAt || 0) > 6 * 60 * 60 * 1000) return null;
                return parsed;
            } catch (e) {
                return null;
            }
        };

        const writePersistedHomeSnapshot = (data) => {
            if (!data || !Array.isArray(data.all_products) || data.all_products.length === 0) return;
            try {
                const publicSnap = {
                    greeting: data.greeting,
                    section_title: data.section_title,
                    section_icon: data.section_icon,
                    delivery_time: data.delivery_time,
                    delivery_location: data.delivery_location,
                    total_products_count: data.total_products_count,
                    all_products: data.all_products,
                    default_buy_again: data.default_buy_again,
                    promos: data.promos,
                    free_delivery_banner: data.free_delivery_banner,
                    banners: data.banners,
                    banner_settings: data.banner_settings,
                    _savedAt: Date.now()
                };
                const jsonStr = JSON.stringify(publicSnap);
                if (jsonStr.length <= 450000) {
                    localStorage.setItem(snapKey, jsonStr);
                }
            } catch (e) { }
        };

        const hydrateFeedData = (data) => {
            if (!data) return;
            indexProducts(data.deals);
            indexProducts(data.bestSellers);
            indexProducts(data.recommended);
            indexProducts(data.quickBreakfast);
            indexProducts(data.midnightSnacks);
            indexProducts(data.studyEssentials);
            indexProducts(data.dormBeverages);
            indexProducts(data.buy_again);
            if (Array.isArray(data.all_products) && data.all_products.length > 0) {
                indexProducts(data.all_products, true);
                productsMemoryCache.set(`${targetHostel}:__all__`, { products: data.all_products });
                productsMemoryCacheTime.set(`${targetHostel}:__all__`, Date.now());
            }
        };

        // Cold boot optimization: hydrate homeFeedCache immediately from persistent snapshot (< 2ms)
        if (!force && !homeFeedCache) {
            const snap = readPersistedHomeSnapshot();
            if (snap) {
                hydrateFeedData(snap);
                homeFeedCache = snap;
                homeFeedCacheTime = 1; // Trigger background revalidation on first render
                homeFeedCacheUserId = homeCacheKey;
            }
        }

        // 1. Instant 0ms Memory Cache only if same user+hostel key AND fresh (< 15s)
        if (!force && homeFeedCache && homeFeedCacheUserId === homeCacheKey && (now - homeFeedCacheTime < 15000)) {
            return homeFeedCache;
        }

        // Helper to load user-specific buy-again shelf without busting edge cache of 65KB catalog
        const enrichPersonalizedBuyAgain = async (feedData) => {
            if (!uid || uid.startsWith('guest_') || uid === 'null' || uid === 'undefined') return feedData;
            try {
                const res = await fetch(`${API_BASE}/home/user-buy-again?userId=${encodeURIComponent(uid)}`, {
                    headers: getCustomerAuthHeaders(),
                    credentials: 'same-origin',
                    cache: 'no-store'
                });
                const personal = await res.json();
                if (personal && personal.success && Array.isArray(personal.buy_again) && personal.buy_again.length > 0) {
                    feedData.buy_again = personal.buy_again;
                    feedData.is_personalized_buy_again = true;
                }
            } catch (e) {}
            return feedData;
        };

        const reqEpoch = homeCacheEpoch;
        const fetchNetworkHome = async () => {
            window.__homeInFlight = window.__homeInFlight || new Map();
            if (!force && window.__homeInFlight.has(homeInFlightKey)) {
                return window.__homeInFlight.get(homeInFlightKey);
            }
            const early = !force ? window.__earlyHomeFetch : null;
            let reqPromise;
            if (early && early.hostelId === targetHostel && early.tz === tz && early.promise) {
                window.__earlyHomeFetch = null;
                reqPromise = early.promise.then(async (earlyData) => {
                    if (earlyData && Array.isArray(earlyData.all_products)) {
                        return earlyData;
                    }
                    const res = await fetch(url, { cache: 'no-store' });
                    return res.json();
                });
            } else {
                reqPromise = fetch(url, { cache: 'no-store' }).then(res => res.json());
            }
            reqPromise = reqPromise.finally(() => {
                if (window.__homeInFlight && window.__homeInFlight.get(homeInFlightKey) === reqPromise) {
                    window.__homeInFlight.delete(homeInFlightKey);
                }
            });
            if (!force) {
                window.__homeInFlight.set(homeInFlightKey, reqPromise);
            }
            return reqPromise;
        };

        // 2. If stale cache (memory or persisted snapshot) exists, return immediately (0ms) and revalidate in background
        if (!force && homeFeedCache && homeFeedCacheUserId === homeCacheKey) {
            const prevSig = getCatalogSignature(homeFeedCache.all_products);
            const prevBannersSig = JSON.stringify((homeFeedCache.banners || []).map(b => `${b.id}:${b.updated_at || ''}:${b.is_active}`));
            fetchNetworkHome()
                .then(async data => {
                    if (data && !data.error && reqEpoch === homeCacheEpoch) {
                        hydrateFeedData(data);
                        writePersistedHomeSnapshot(data);
                        checkCatalogMediaVersionBump(data);
                        await enrichPersonalizedBuyAgain(data);
                        indexProducts(data.buy_again);
                        homeFeedCache = data;
                        homeFeedCacheTime = Date.now();
                        homeFeedCacheUserId = homeCacheKey;
                        const nextSig = getCatalogSignature(data.all_products);
                        const nextBannersSig = JSON.stringify((data.banners || []).map(b => `${b.id}:${b.updated_at || ''}:${b.is_active}`));
                        if ((nextSig !== prevSig || nextBannersSig !== prevBannersSig) && typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
                            window.dispatchEvent(new CustomEvent('lpuquick:catalog-refreshed', {
                                detail: { hostelId: targetHostel, products: data.all_products }
                            }));
                        }
                    }
                })
                .catch(() => {});
            return homeFeedCache;
        }

        const data = await fetchNetworkHome();

        // Index all loaded products for instant modal & search lookups
        if (data && !data.error && reqEpoch === homeCacheEpoch) {
            hydrateFeedData(data);
            writePersistedHomeSnapshot(data);
            checkCatalogMediaVersionBump(data);
            homeFeedCache = data;
            homeFeedCacheTime = Date.now();
            homeFeedCacheUserId = homeCacheKey;

            // Non-blocking enrichment for user-specific past purchases
            enrichPersonalizedBuyAgain(data).then(enriched => {
                if (enriched && enriched.is_personalized_buy_again && reqEpoch === homeCacheEpoch) {
                    indexProducts(enriched.buy_again);
                    homeFeedCache = enriched;
                }
            }).catch(() => {});
        }
        return data;
    },

    // Search with 0ms In-Memory Fast-Path + Hostel-Aware API Fallback
    async searchProducts(query, hostelId = null) {
        const q = (query || '').trim().toLowerCase();
        if (!q) return { results: [], suggestions: [] };
        const targetHostel = hostelId || window.currentHostelId || localStorage.getItem('lpuquick_hostel_id') || 'BH-13';

        // Fast-path: Search local memory cache only when full catalog is indexed
        if (window.__fullCatalogIndexed && window.__cachedProducts && window.__cachedProducts.size > 0) {
            const localMatches = [];
            for (const product of window.__cachedProducts.values()) {
                if (product.deleted) continue;
                const name = (product.name || '').toLowerCase();
                const cat = (product.category || '').toLowerCase();
                const brand = (product.brand || '').toLowerCase();
                if (name.includes(q) || cat.includes(q) || brand.includes(q)) {
                    localMatches.push(product);
                    if (localMatches.length >= 8) break;
                }
            }
            if (localMatches.length > 0) {
                return {
                    results: localMatches,
                    suggestions: localMatches.slice(0, 3).map(p => p.name),
                    fromMemory: true
                };
            }
        }

        const searchKey = `${targetHostel}:${q}`;
        const cached = searchCache.get(searchKey);
        if (cached && (Date.now() - cached.time < 15000)) {
            return cached.data;
        }

        const res = await fetch(`${API_BASE}/search?q=${encodeURIComponent(q)}&hostel_id=${encodeURIComponent(targetHostel)}&_t=${Date.now()}`, { cache: 'no-store' });
        const data = await res.json();
        if (data && Array.isArray(data.results)) {
            indexProducts(data.results);
        }
        searchCache.set(searchKey, { time: Date.now(), data });
        if (searchCache.size > 50) {
            searchCache.delete(searchCache.keys().next().value);
        }
        return data;
    },

    // Products List with Hostel-Isolated SWR Memory Cache
    async getProducts(category = null, hostelId = null, force = false) {
        const targetHostel = hostelId || window.currentHostelId || localStorage.getItem('lpuquick_hostel_id') || 'BH-13';
        const cacheKey = `${targetHostel}:${category || '__all__'}`;
        const now = Date.now();
        const cached = force ? null : productsMemoryCache.get(cacheKey);
        const cachedTime = force ? 0 : (productsMemoryCacheTime.get(cacheKey) || 0);

        const baseParams = new URLSearchParams();
        if (category && category !== 'All' && category !== '__all__') baseParams.set('category', category);
        if (targetHostel) baseParams.set('hostel_id', targetHostel);
        const url = force
            ? `${API_BASE}/products?${baseParams.toString()}&force=true&_t=${Date.now()}`
            : `${API_BASE}/products?${baseParams.toString()}`;

        // Return immediately if fresh (< 15s)
        if (!force && cached && (now - cachedTime < 15000)) {
            return cached;
        }

        // If stale cache exists, return it immediately (0ms) and revalidate in background
        if (!force && cached) {
            const prevSig = getCatalogSignature(cached.products);
            fetch(url, { cache: 'no-store' })
                .then(res => res.json())
                .then(data => {
                    if (data && Array.isArray(data.products)) {
                        indexProducts(data.products, !category || category === 'All' || category === '__all__');
                        productsMemoryCache.set(cacheKey, data);
                        productsMemoryCacheTime.set(cacheKey, Date.now());
                        if (getCatalogSignature(data.products) !== prevSig && typeof window !== 'undefined') {
                            window.dispatchEvent(new CustomEvent('lpuquick:catalog-refreshed', {
                                detail: { hostelId: targetHostel, products: data.products }
                            }));
                        }
                    }
                })
                .catch(() => {});
            return cached;
        }

        const res = await fetch(url, { cache: 'no-store' });
        const data = await res.json();
        if (data && Array.isArray(data.products)) {
            indexProducts(data.products, !category || category === 'All' || category === '__all__');
            productsMemoryCache.set(cacheKey, data);
            productsMemoryCacheTime.set(cacheKey, Date.now());
        }
        return data;
    },
    async fetchProducts(category = null, hostelId = null, force = false) {
        return this.getProducts(category, hostelId, force);
    },

    // Single Product Details (0ms in-memory fast path, with force option)
    async getProduct(id, hostelId = null, force = false) {
        const targetHostel = hostelId || window.currentHostelId || localStorage.getItem('lpuquick_hostel_id') || 'BH-13';
        if (!force && window.__cachedProducts && window.__cachedProducts.has(id)) {
            const cached = window.__cachedProducts.get(id);
            if (!targetHostel || !cached.hostel_id || cached.hostel_id.toLowerCase().replace(/[^a-z0-9]/g, '') === targetHostel.toLowerCase().replace(/[^a-z0-9]/g, '')) {
                return { product: cached, ...cached };
            }
        }
        try {
            const res = await fetch(`${API_BASE}/products/${id}?hostel_id=${encodeURIComponent(targetHostel)}&_t=${Date.now()}`, { cache: 'no-store' });
            const data = await res.json();
            if (data && data.product) {
                indexProducts([data.product]);
                return { product: data.product, ...data.product };
            } else if (data && data.id) {
                indexProducts([data]);
                return { product: data, ...data };
            }
            return data;
        } catch(e) {
            const fallback = window.__cachedProducts?.get(id);
            if (fallback) return { product: fallback, ...fallback };
            throw e;
        }
    },

    // Flow Assist
    async flowAssist(query) {
        const res = await fetch(`${API_BASE}/flow-assist`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ query })
        });
        return res.json();
    },

    // Cart (Instant 0ms SWR Memory Cache + Strict User/Hostel/Auth In-Flight Deduplication)
    _normalizeAndStoreCart(data, hid, scopeKey, reqEpoch) {
        if (!data || !Array.isArray(data.items)) {
            return { items: [], pricing: { subtotal: 0, delivery_fee: 0, platform_fee: 0, tax: 0, total: 0 } };
        }
        const uniqueMap = new Map();
        data.items.forEach(it => {
            if (it.product_id && !uniqueMap.has(it.product_id)) {
                uniqueMap.set(it.product_id, it);
            }
        });
        data.items = Array.from(uniqueMap.values());

        if (window.cartState) {
            data.items = data.items.filter(it => {
                if (!it.product_id) return false;
                if (window.__pendingCartSync && window.__pendingCartSync[it.product_id] !== undefined) {
                    return window.__pendingCartSync[it.product_id].targetQty > 0;
                }
                return true;
            });
        }

        if (reqEpoch === cartCacheEpoch) {
            cartMemoryCache = data;
            cartMemoryCacheTime = Date.now();
            cartMemoryCacheKey = scopeKey;
            window.__lastCartHostel = hid;
            if (data.items.length > 0 && typeof localStorage !== 'undefined') {
                try { localStorage.removeItem('lpuquick_guest_cart_empty'); } catch (e) { }
            }
            data.items.forEach(item => {
                if (item.product_id && item.stock_left !== undefined && window.__cachedProducts && window.__cachedProducts.has(item.product_id)) {
                    const cp = window.__cachedProducts.get(item.product_id);
                    cp.stock_left = item.stock_left;
                    if (item.in_stock !== undefined) cp.in_stock = item.in_stock;
                }
            });
            updateLocalCartState(data);
        }
        return data;
    },
    async getCart(userId, hostelId = null) {
        const emptyCart = { items: [], pricing: { subtotal: 0, delivery_fee: 0, platform_fee: 0, tax: 0, total: 0 } };
        if (!userId || userId === 'null' || userId === 'undefined') {
            return emptyCart;
        }
        const hid = hostelId || window.currentHostelId || localStorage.getItem('lpuquick_hostel_id') || 'BH-13';
        const scopeKey = `${userId || ''}::${hid}::${getCustomerAuthFingerprint()}`;
        const now = Date.now();
        const reqEpoch = cartCacheEpoch;

        // Skip redundant GET /api/cart 401 calls for brand-new/empty anonymous guest sessions until an item is added
        if (String(userId).startsWith('guest_') && typeof localStorage !== 'undefined') {
            let markedEmpty = false;
            try {
                markedEmpty = localStorage.getItem('lpuquick_guest_cart_empty') === String(userId);
            } catch (e) { }
            const hasPendingAdd = window.__pendingCartSync && Object.values(window.__pendingCartSync).some(s => s && s.targetQty > 0);
            if (markedEmpty && !hasPendingAdd) {
                if (cartMemoryCache && cartMemoryCacheKey === scopeKey && Array.isArray(cartMemoryCache.items)) {
                    return cartMemoryCache;
                }
                return emptyCart;
            }
        }

        const fetchLiveCart = () => {
            if (cartInFlight.has(scopeKey)) {
                return cartInFlight.get(scopeKey);
            }
            const queryParam = hid ? `?hostel_id=${encodeURIComponent(hid)}` : '';
            const p = fetch(`${API_BASE}/cart/${userId}${queryParam}`, {
                headers: getCustomerAuthHeaders({ 'x-hostel-id': hid }),
                credentials: 'same-origin'
            })
                .then(res => {
                    if (res.status === 401 && String(userId).startsWith('guest_') && typeof localStorage !== 'undefined') {
                        try { localStorage.setItem('lpuquick_guest_cart_empty', String(userId)); } catch (e) { }
                    }
                    return res.ok ? res.json() : null;
                })
                .then(data => (data && Array.isArray(data.items) ? this._normalizeAndStoreCart(data, hid, scopeKey, reqEpoch) : null))
                .catch(err => {
                    console.error('[getCart Error]', err);
                    return null;
                })
                .finally(() => {
                    if (cartInFlight.get(scopeKey) === p) cartInFlight.delete(scopeKey);
                });
            cartInFlight.set(scopeKey, p);
            return p;
        };

        if (cartMemoryCache && cartMemoryCacheKey === scopeKey && Array.isArray(cartMemoryCache.items)) {
            if (now - cartMemoryCacheTime >= 2500 || window.__lastCartHostel !== hid) {
                fetchLiveCart().catch(() => { });
            }
            return cartMemoryCache;
        }

        const live = await fetchLiveCart();
        if (live && Array.isArray(live.items)) {
            return live;
        }
        if (cartMemoryCache && cartMemoryCacheKey === scopeKey && Array.isArray(cartMemoryCache.items)) {
            return cartMemoryCache;
        }
        return emptyCart;
    },
    _setCartMemoryCache(result, userId, hid) {
        const uid = userId || (typeof window !== 'undefined' && typeof window.getEffectiveUserId === 'function' ? window.getEffectiveUserId() : (typeof window !== 'undefined' ? window.CURRENT_USER_ID : '')) || '';
        const scopeKey = `${uid}::${hid}::${getCustomerAuthFingerprint()}`;
        cartCacheEpoch++;
        cartInFlight.clear();
        cartMemoryCache = result;
        cartMemoryCacheTime = Date.now();
        cartMemoryCacheKey = scopeKey;
        if (typeof window !== 'undefined') window.__lastCartHostel = hid;
        if (result && Array.isArray(result.items) && result.items.length > 0 && typeof localStorage !== 'undefined') {
            try { localStorage.removeItem('lpuquick_guest_cart_empty'); } catch (e) { }
        }
        updateLocalCartState(result);
    },
    async setCartQuantity(userId, productId, quantity, hostelId = null) {
        const uid = userId || (typeof window.getEffectiveUserId === 'function' ? window.getEffectiveUserId() : window.CURRENT_USER_ID);
        const hid = hostelId || window.currentHostelId || localStorage.getItem('lpuquick_hostel_id') || 'BH-13';
        const res = await fetch(`${API_BASE}/cart/set-quantity`, {
            method: 'POST',
            headers: getCustomerAuthHeaders({ 
                'Content-Type': 'application/json',
                'x-hostel-id': hid
            }),
            credentials: 'same-origin',
            body: JSON.stringify({ userId: uid, productId, quantity, hostel_id: hid })
        });
        const result = await res.json();
        if (!res.ok || result.error) {
            const err = new Error(result.error || 'Failed to update item quantity');
            err.code = result.code || null;
            err.cartHostel = result.cart_hostel || null;
            err.productHostel = result.product_hostel || null;
            throw err;
        }
        if (result && Array.isArray(result.items)) {
            if (Number(quantity) > 0 && typeof localStorage !== 'undefined') {
                try { localStorage.removeItem('lpuquick_guest_cart_empty'); } catch (e) { }
            }
            this._setCartMemoryCache(result, uid, hid);
        }
        return result;
    },
    async addToCart(userId, productId, quantity = 1, hostelId = null) {
        const hid = hostelId || window.currentHostelId || localStorage.getItem('lpuquick_hostel_id') || 'BH-13';
        const res = await fetch(`${API_BASE}/cart`, {
            method: 'POST',
            headers: getCustomerAuthHeaders({ 
                'Content-Type': 'application/json',
                'x-hostel-id': hid
            }),
            credentials: 'same-origin',
            body: JSON.stringify({ userId, productId, quantity, hostel_id: hid })
        });
        const result = await res.json();
        if (!res.ok || result.error) {
            const err = new Error(result.error || 'Failed to add item to cart');
            err.code = result.code || null;
            err.cartHostel = result.cart_hostel || null;
            err.productHostel = result.product_hostel || null;
            throw err;
        }
        if (result && Array.isArray(result.items)) {
            if (Number(quantity) > 0 && typeof localStorage !== 'undefined') {
                try { localStorage.removeItem('lpuquick_guest_cart_empty'); } catch (e) { }
            }
            this._setCartMemoryCache(result, userId, hid);
        }
        return result;
    },
    async updateCartItem(cartId, quantity, userId, hostelId = null) {
        const hid = hostelId || window.currentHostelId || localStorage.getItem('lpuquick_hostel_id') || 'BH-13';
        const res = await fetch(`${API_BASE}/cart/${cartId}`, {
            method: 'PUT',
            headers: getCustomerAuthHeaders({ 
                'Content-Type': 'application/json',
                'x-hostel-id': hid
            }),
            credentials: 'same-origin',
            body: JSON.stringify({ quantity, userId, hostel_id: hid })
        });
        const result = await res.json();
        if (!res.ok || result.error) {
            const err = new Error(result.error || 'Failed to update item quantity');
            err.code = result.code || null;
            err.cartHostel = result.cart_hostel || null;
            err.productHostel = result.product_hostel || null;
            throw err;
        }
        if (result && Array.isArray(result.items)) {
            if (Number(quantity) > 0 && typeof localStorage !== 'undefined') {
                try { localStorage.removeItem('lpuquick_guest_cart_empty'); } catch (e) { }
            }
            this._setCartMemoryCache(result, userId, hid);
        }
        return result;
    },
    async removeCartItem(cartId, userId = null, hostelId = null) {
        const uid = userId || (typeof window.getEffectiveUserId === 'function' ? window.getEffectiveUserId() : window.CURRENT_USER_ID);
        const hid = hostelId || window.currentHostelId || localStorage.getItem('lpuquick_hostel_id') || 'BH-13';
        const res = await fetch(`${API_BASE}/cart/${cartId}`, {
            method: 'DELETE',
            headers: getCustomerAuthHeaders({ 
                'Content-Type': 'application/json',
                'x-hostel-id': hid
            }),
            credentials: 'same-origin',
            body: JSON.stringify({ userId: uid, hostel_id: hid })
        });
        const result = await res.json();
        if (!res.ok || result.error) {
            throw new Error(result.error || 'Failed to remove item from cart');
        }
        if (result && Array.isArray(result.items)) {
            if (Number(quantity) > 0 && typeof localStorage !== 'undefined') {
                try { localStorage.removeItem('lpuquick_guest_cart_empty'); } catch (e) { }
            }
            this._setCartMemoryCache(result, uid, hid);
        }
        return result;
    },
    async clearCart(userId) {
        const uid = userId || (typeof window.getEffectiveUserId === 'function' ? window.getEffectiveUserId() : window.CURRENT_USER_ID);
        const hid = window.currentHostelId || localStorage.getItem('lpuquick_hostel_id') || 'BH-13';
        const res = await fetch(`${API_BASE}/cart/user/${uid}`, {
            method: 'DELETE',
            headers: getCustomerAuthHeaders(),
            credentials: 'same-origin'
        });
        const result = await res.json();
        this._setCartMemoryCache({ items: [], item_count: 0, total_items: 0, pricing: { subtotal: 0, delivery_fee: 0, platform_fee: 0, tax: 0, total: 0 } }, uid, hid);
        window.cartState = {};
        return result;
    },
    clearCartCache() {
        cartMemoryCache = null;
        cartMemoryCacheTime = 0;
        cartMemoryCacheKey = '';
        cartCacheEpoch++;
        cartInFlight.clear();
    },
    async mergeCart(guestUserId, targetUserId, hostelId = null) {
        if (!guestUserId || !targetUserId || guestUserId === targetUserId) return;
        const hid = hostelId || window.currentHostelId || localStorage.getItem('lpuquick_hostel_id') || 'BH-13';
        try {
            const res = await fetch(`${API_BASE}/cart/merge`, {
                method: 'POST',
                headers: getCustomerAuthHeaders({
                    'Content-Type': 'application/json',
                    'x-hostel-id': hid
                }),
                credentials: 'same-origin',
                body: JSON.stringify({ guestUserId, targetUserId, hostel_id: hid })
            });
            const result = await res.json();
            if (result && Array.isArray(result.items)) {
                this._setCartMemoryCache(result, targetUserId, hid);
            }
            return result;
        } catch (e) {
            console.error('[Merge Cart Error]', e);
        }
    },

    // Checkout with resilient timeout to prevent UI hang on weak campus networks
    async checkout(userId, paymentMethod = 'Pay on Delivery', deliveryAddress = '', extraData = {}) {
        const savedPhone = extraData.phone || localStorage.getItem('lpuquick_phone') || '';
        const savedName = extraData.name || window.CURRENT_USER_NAME || (JSON.parse(localStorage.getItem('lpuquick_user') || '{}').name) || 'LPU Student';
        const savedEmail = extraData.email || window.CURRENT_USER_EMAIL || (JSON.parse(localStorage.getItem('lpuquick_user') || '{}').email) || '';
        const guestUserId = extraData.guestUserId || localStorage.getItem('lpuquick_guest_cart_id') || '';
        const items = extraData.items || (window.cartState && window.cartState.items) || [];

        // Stable client-generated orderId for 100% idempotent retries across flaky campus networks
        const orderId = extraData.orderId || window.__currentCheckoutOrderId || (`order_${Math.random().toString(36).slice(2, 10)}`);
        window.__currentCheckoutOrderId = orderId;

        // Resilient 2-attempt fetch execution for flaky campus cellular networks
        for (let attempt = 1; attempt <= 2; attempt++) {
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 10000); // 10-second per attempt

            try {
                const checkoutHeaders = getCustomerAuthHeaders({ 'Content-Type': 'application/json' });
                const res = await fetch(`${API_BASE}/checkout`, {
                    method: 'POST',
                    headers: checkoutHeaders,
                    credentials: 'same-origin',
                    signal: controller.signal,
                    body: JSON.stringify({
                        orderId,
                        order_id: orderId,
                        userId,
                        guestUserId,
                        paymentMethod,
                        deliveryAddress,
                        customerPhone: savedPhone,
                        customerName: savedName,
                        customerEmail: savedEmail,
                        hostel_id: extraData.hostel_id || window.currentHostelId || localStorage.getItem('lpuquick_hostel_id') || 'BH-13',
                        order_mode: extraData.order_mode || 'DELIVERY',
                        instructions: extraData.instructions !== undefined ? extraData.instructions : (extraData.special_instructions || ''),
                        special_instructions: extraData.special_instructions !== undefined ? extraData.special_instructions : (extraData.instructions || ''),
                        recommendations: extraData.recommendations !== undefined ? extraData.recommendations : (extraData.customer_recommendations || ''),
                        customer_recommendations: extraData.customer_recommendations !== undefined ? extraData.customer_recommendations : (extraData.recommendations || ''),
                        items
                    })
                });
                clearTimeout(timeoutId);
                cartMemoryCache = null;
                ordersMemoryCache = null;
                activeOrderMemoryCache = null;

                const text = await res.text();
                try {
                    const parsed = JSON.parse(text);
                    if (parsed && (parsed.success || parsed.order)) {
                        window.__currentCheckoutOrderId = null;
                    }
                    return parsed;
                } catch (parseErr) {
                    if (attempt < 2) continue;
                    return { 
                        error: 'SERVER_RESPONSE_ERROR', 
                        message: res.status >= 500 ? 'Server is busy. Please tap retry.' : 'Unexpected server response. Please retry.' 
                    };
                }
            } catch (fetchErr) {
                clearTimeout(timeoutId);
                if (attempt < 2 && fetchErr.name !== 'AbortError') {
                    await new Promise(r => setTimeout(r, 400));
                    continue;
                }
                if (fetchErr.name === 'AbortError') {
                    return { error: 'NETWORK_TIMEOUT', message: 'Connection timed out. Please tap retry to place order.' };
                }
                if (attempt >= 2) throw fetchErr;
            }
        }
    },
    async paymentCallback(orderId, status) {
        const res = await fetch(`${API_BASE}/checkout/payment-callback`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ orderId, status })
        });
        return res.json();
    },

    async getSandboxPaymentConfig(force = false) {
        const now = Date.now();
        if (!force && window.__sandboxPaymentConfigCache && (now - (window.__sandboxPaymentConfigCacheTime || 0) < 60000)) {
            return window.__sandboxPaymentConfigCache;
        }
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 5000);
        try {
            const res = await fetch(`${API_BASE}/payments/sandbox/config`, { signal: controller.signal });
            clearTimeout(timeoutId);
            const json = await res.json();
            window.__sandboxPaymentConfigCache = json;
            window.__sandboxPaymentConfigCacheTime = Date.now();
            return json;
        } catch (err) {
            clearTimeout(timeoutId);
            return window.__sandboxPaymentConfigCache || { success: false, ready: false, environment: 'unconfigured' };
        }
    },

    async createSandboxUpiOrder(payload = {}) {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 12000);
        const headers = { 'Content-Type': 'application/json' };
        if (payload.idempotencyKey) {
            headers['x-idempotency-key'] = String(payload.idempotencyKey);
        }
        try {
            const existingTokens = JSON.parse((typeof localStorage !== 'undefined' && localStorage.getItem('lpuquick_sandbox_tokens')) || '{}');
            if (existingTokens && existingTokens.session_token) {
                headers['Authorization'] = `Bearer ${existingTokens.session_token}`;
            }
        } catch (e) {}
        try {
            const res = await fetch(`${API_BASE}/payments/sandbox/create-order`, {
                method: 'POST',
                headers,
                credentials: 'same-origin',
                signal: controller.signal,
                body: JSON.stringify(payload)
            });
            clearTimeout(timeoutId);
            const data = await res.json().catch(() => ({}));
            if (!res.ok || !data.success) {
                return {
                    success: false,
                    code: data.code || 'GATEWAY_ERROR',
                    retryable: Boolean(data.retryable || res.status >= 500),
                    error: data.error || 'Unable to start sandbox UPI payment.'
                };
            }
            try {
                if (typeof localStorage !== 'undefined') {
                    const tokStore = JSON.parse(localStorage.getItem('lpuquick_sandbox_tokens') || '{}');
                    if (data.session_token) tokStore.session_token = data.session_token;
                    if (data.client_order_id && data.status_token) {
                        tokStore.orders = tokStore.orders || {};
                        tokStore.orders[data.client_order_id] = data.status_token;
                    }
                    localStorage.setItem('lpuquick_sandbox_tokens', JSON.stringify(tokStore));
                }
            } catch (e) {}
            return data;
        } catch (err) {
            clearTimeout(timeoutId);
            if (err && err.name === 'AbortError') {
                return {
                    success: false,
                    code: 'NETWORK_TIMEOUT',
                    retryable: true,
                    error: 'Payment gateway request timed out. Please retry.'
                };
            }
            return {
                success: false,
                code: 'NETWORK_ERROR',
                retryable: true,
                error: 'Network issue reaching payment gateway. Please retry.'
            };
        }
    },

    async getSandboxPaymentStatus(orderId, refresh = true) {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 10000);
        const headers = {};
        try {
            if (typeof localStorage !== 'undefined') {
                const tokStore = JSON.parse(localStorage.getItem('lpuquick_sandbox_tokens') || '{}');
                const tok = (tokStore.orders && tokStore.orders[orderId]) || tokStore.session_token || '';
                if (tok) {
                    headers['x-sandbox-token'] = tok;
                    headers['Authorization'] = `Bearer ${tok}`;
                }
            }
        } catch (e) {}
        try {
            const res = await fetch(`${API_BASE}/payments/sandbox/status/${encodeURIComponent(orderId)}?refresh=${refresh ? '1' : '0'}`, {
                headers,
                credentials: 'same-origin',
                signal: controller.signal
            });
            clearTimeout(timeoutId);
            const data = await res.json().catch(() => ({}));
            if (!res.ok && !data.order) {
                return {
                    success: false,
                    code: data.code || 'STATUS_ERROR',
                    retryable: Boolean(data.retryable || res.status >= 500),
                    error: data.error || 'Unable to verify sandbox payment status.'
                };
            }
            return data;
        } catch (err) {
            clearTimeout(timeoutId);
            return {
                success: false,
                code: err && err.name === 'AbortError' ? 'NETWORK_TIMEOUT' : 'NETWORK_ERROR',
                retryable: true,
                error: err && err.name === 'AbortError'
                    ? 'Timed out waiting for gateway status check. Please retry.'
                    : 'Unable to check payment status right now. Please retry.'
            };
        }
    },

    async getSandboxOrders(userId) {
        if (!userId) return { success: true, orders: [] };
        const headers = {};
        try {
            if (typeof localStorage !== 'undefined') {
                const tokStore = JSON.parse(localStorage.getItem('lpuquick_sandbox_tokens') || '{}');
                if (tokStore && tokStore.session_token) {
                    headers['x-sandbox-token'] = tokStore.session_token;
                    headers['Authorization'] = `Bearer ${tokStore.session_token}`;
                }
            }
        } catch (e) {}
        try {
            const res = await fetch(`${API_BASE}/payments/sandbox/orders?userId=${encodeURIComponent(userId)}`, {
                headers,
                credentials: 'same-origin'
            });
            return await res.json();
        } catch (e) {
            return { success: false, orders: [] };
        }
    },

    async getOrderModeStatus(hostelId = 'BH-13') {
        try {
            const res = await fetch(`${API_BASE}/order-mode/status?hostel_id=${encodeURIComponent(hostelId)}`);
            const json = await res.json();
            return json.data || null;
        } catch (e) {
            return null;
        }
    },

    invalidateMediaUrl(url) {
        if (!url || typeof url !== 'string' || url.startsWith('data:')) return;
        const normTarget = String(url).split('?')[0];
        if (typeof caches !== 'undefined' && caches.open) {
            caches.open('lpuquick-media-v1').then(async (cache) => {
                await cache.delete(url).catch(() => {});
                const keys = await cache.keys().catch(() => []);
                for (const req of keys) {
                    if (req && req.url && (req.url === url || req.url.split('?')[0] === normTarget)) {
                        await cache.delete(req).catch(() => {});
                    }
                }
            }).catch(() => {});
        }
        try {
            if (typeof navigator !== 'undefined' && navigator.serviceWorker && navigator.serviceWorker.controller) {
                navigator.serviceWorker.controller.postMessage({ type: 'CLEAR_MEDIA_URL', url });
            }
        } catch (e) { }
    },

    clearMediaCache() {
        if (typeof caches !== 'undefined' && caches.delete) {
            caches.delete('lpuquick-media-v1').catch(() => {});
        }
        try {
            if (typeof navigator !== 'undefined' && navigator.serviceWorker && navigator.serviceWorker.controller) {
                navigator.serviceWorker.controller.postMessage({ type: 'CLEAR_MEDIA_CACHE' });
            }
        } catch (e) { }
    },

    clearProductsCache() {
        homeFeedCache = null;
        homeFeedCacheTime = 0;
        homeFeedCacheUserId = null;
        homeCacheEpoch++;
        categoriesCache = null;
        categoriesCacheTime = 0;
        categoriesCacheHostel = null;
        checkoutSettingsCache = null;
        checkoutSettingsCacheTime = 0;
        window.__fullCatalogIndexed = false;
        window.__earlyHomeFetch = null;
        if (window.__homeInFlight && typeof window.__homeInFlight.clear === 'function') {
            window.__homeInFlight.clear();
        }
        if (productsMemoryCache && typeof productsMemoryCache.clear === 'function') {
            productsMemoryCache.clear();
        }
        if (productsMemoryCacheTime && typeof productsMemoryCacheTime.clear === 'function') {
            productsMemoryCacheTime.clear();
        }
        if (searchCache && typeof searchCache.clear === 'function') {
            searchCache.clear();
        }
        if (window.__cachedProducts && typeof window.__cachedProducts.clear === 'function') {
            window.__cachedProducts.clear();
        }
        if (typeof localStorage !== 'undefined') {
            try {
                for (let i = localStorage.length - 1; i >= 0; i--) {
                    const k = localStorage.key(i);
                    if (k && k.startsWith('lpuquick_home_snap_v1:')) {
                        localStorage.removeItem(k);
                    }
                }
            } catch (e) { }
        }
        if (typeof caches !== 'undefined' && caches.delete) {
            caches.delete('lpuquick-api-cache-v2').catch(() => {});
            caches.delete('lpuquick-api-cache-v3').catch(() => {});
            caches.delete('lpuquick-api-cache-v4').catch(() => {});
            caches.delete('lpuquick-api-cache-v5-lock-enforce').catch(() => {});
        }
    },

    patchCachedProduct(productId, patch = {}, hostelId = null) {
        if (!productId || !patch) return;
        if (window.__cachedProducts && window.__cachedProducts.has(productId)) {
            window.__cachedProducts.set(productId, { ...window.__cachedProducts.get(productId), ...patch });
        }
        if (homeFeedCache) {
            ['all_products', 'deals', 'bestSellers', 'recommended', 'quickBreakfast', 'midnightSnacks', 'studyEssentials', 'dormBeverages', 'buy_again', 'default_buy_again'].forEach(listKey => {
                if (Array.isArray(homeFeedCache[listKey])) {
                    homeFeedCache[listKey] = homeFeedCache[listKey].map(item =>
                        item && item.id === productId ? { ...item, ...patch } : item
                    );
                }
            });
        }
        if (productsMemoryCache) {
            for (const [key, val] of productsMemoryCache.entries()) {
                if (val && Array.isArray(val.products)) {
                    val.products = val.products.map(item =>
                        item && item.id === productId ? { ...item, ...patch } : item
                    );
                    productsMemoryCache.set(key, val);
                }
            }
        }
        if (typeof localStorage !== 'undefined') {
            try {
                const targetNorm = hostelId ? String(hostelId).trim().toUpperCase().replace(/[^A-Z0-9]/g, '') : '';
                for (let i = localStorage.length - 1; i >= 0; i--) {
                    const k = localStorage.key(i);
                    if (!k || !k.startsWith('lpuquick_home_snap_v1:')) continue;
                    if (targetNorm) {
                        const keyHostel = k.slice('lpuquick_home_snap_v1:'.length).toUpperCase().replace(/[^A-Z0-9]/g, '');
                        if (keyHostel && keyHostel !== targetNorm) continue;
                    }
                    try {
                        const snap = JSON.parse(localStorage.getItem(k) || 'null');
                        if (!snap || !Array.isArray(snap.all_products)) continue;
                        let changed = false;
                        ['all_products', 'default_buy_again'].forEach(listKey => {
                            if (Array.isArray(snap[listKey])) {
                                snap[listKey] = snap[listKey].map(item => {
                                    if (item && item.id === productId) {
                                        changed = true;
                                        return { ...item, ...patch };
                                    }
                                    return item;
                                });
                            }
                        });
                        if (changed) {
                            const serialized = JSON.stringify(snap);
                            if (serialized.length <= 450000) {
                                localStorage.setItem(k, serialized);
                            }
                        }
                    } catch (e2) { }
                }
            } catch (e) { }
        }
    },

    clearOrdersCache() {
        ordersMemoryCache = null;
        ordersMemoryCacheTime = 0;
        ordersMemoryCacheKey = '';
        activeOrderMemoryCache = null;
        activeOrderMemoryCacheTime = 0;
        activeOrderMemoryCacheKey = '';
        ordersCacheEpoch++;
        ordersInFlight.clear();
        activeOrderInFlight.clear();
    },

    // Orders (Instant 0ms SWR Memory Cache + Strict User/Auth In-Flight Deduplication)
    async getOrders(userId, force = false) {
        if (!userId) return { active: [], past: [] };
        const scopeKey = `${userId}::${getCustomerAuthFingerprint()}`;
        const inFlightKey = `${scopeKey}::${force ? 'force' : 'swr'}`;
        const reqEpoch = ordersCacheEpoch;

        if (!force && ordersMemoryCache && ordersMemoryCacheKey === scopeKey && (Date.now() - ordersMemoryCacheTime < 8000)) {
            return ordersMemoryCache;
        }
        const fetchLiveOrders = () => {
            if (ordersInFlight.has(inFlightKey)) return ordersInFlight.get(inFlightKey);
            const authHeaders = getCustomerAuthHeaders({ 'x-user-id': userId });
            const p = fetch(`${API_BASE}/orders/${userId}`, { headers: authHeaders, credentials: 'same-origin' })
                .then(r => r.json())
                .then(data => {
                    if (data && reqEpoch === ordersCacheEpoch) {
                        ordersMemoryCache = data;
                        ordersMemoryCacheTime = Date.now();
                        ordersMemoryCacheKey = scopeKey;
                        if (Array.isArray(data.active)) {
                            activeOrderMemoryCache = { active: data.active[0] || null };
                            activeOrderMemoryCacheTime = Date.now();
                            activeOrderMemoryCacheKey = scopeKey;
                        }
                    }
                    return data;
                })
                .catch(() => ((ordersMemoryCacheKey === scopeKey && ordersMemoryCache) ? ordersMemoryCache : { active: [], past: [] }))
                .finally(() => {
                    if (ordersInFlight.get(inFlightKey) === p) ordersInFlight.delete(inFlightKey);
                });
            ordersInFlight.set(inFlightKey, p);
            return p;
        };
        if (ordersMemoryCache && ordersMemoryCacheKey === scopeKey && !force) {
            fetchLiveOrders().catch(() => {});
            return ordersMemoryCache;
        }
        return fetchLiveOrders();
    },
    async getActiveOrder(userId, force = false) {
        if (!userId) return { active: null };
        const scopeKey = `${userId}::${getCustomerAuthFingerprint()}`;
        const inFlightKey = `${scopeKey}::${force ? 'force' : 'swr'}`;
        const reqEpoch = ordersCacheEpoch;

        if (!force && activeOrderMemoryCache && activeOrderMemoryCacheKey === scopeKey && (Date.now() - activeOrderMemoryCacheTime < 8000)) {
            return activeOrderMemoryCache;
        }
        const fetchLiveActive = () => {
            if (activeOrderInFlight.has(inFlightKey)) return activeOrderInFlight.get(inFlightKey);
            const authHeaders = getCustomerAuthHeaders({ 'x-user-id': userId });
            const p = fetch(`${API_BASE}/orders/${userId}/active`, { headers: authHeaders, credentials: 'same-origin' })
                .then(r => r.json())
                .then(data => {
                    if (data && reqEpoch === ordersCacheEpoch) {
                        activeOrderMemoryCache = data;
                        activeOrderMemoryCacheTime = Date.now();
                        activeOrderMemoryCacheKey = scopeKey;
                    }
                    return data;
                })
                .catch(() => ((activeOrderMemoryCacheKey === scopeKey && activeOrderMemoryCache) ? activeOrderMemoryCache : { active: null }))
                .finally(() => {
                    if (activeOrderInFlight.get(inFlightKey) === p) activeOrderInFlight.delete(inFlightKey);
                });
            activeOrderInFlight.set(inFlightKey, p);
            return p;
        };
        if (activeOrderMemoryCache && activeOrderMemoryCacheKey === scopeKey && !force) {
            fetchLiveActive().catch(() => {});
            return activeOrderMemoryCache;
        }
        return fetchLiveActive();
    },
    async getOrderDetail(orderId) {
        const headers = getCustomerAuthHeaders();
        const userId = (typeof window !== 'undefined' && window.CURRENT_USER_ID) || (typeof window !== 'undefined' && typeof window.getEffectiveUserId === 'function' ? window.getEffectiveUserId() : '');
        if (userId) headers['x-user-id'] = userId;
        const userPhone = (typeof window !== 'undefined' && window.CURRENT_USER_PHONE) || '';
        if (userPhone) headers['x-user-phone'] = userPhone;
        const adminToken = (typeof localStorage !== 'undefined' && (localStorage.getItem('lpuquick_admin_token') || sessionStorage.getItem('lpuquick_admin_token'))) || '';
        if (adminToken) {
            headers['Authorization'] = `Bearer ${adminToken}`;
            headers['x-admin-token'] = adminToken;
        }
        const res = await fetch(`${API_BASE}/orders/detail/${orderId}`, { headers, credentials: 'same-origin' });
        return res.json();
    },
    async reorder(orderId, userId = (window.isUserLoggedIn() ? window.CURRENT_USER_ID : window.getEffectiveUserId())) {
        const res = await fetch(`${API_BASE}/orders/${orderId}/reorder`, {
            method: 'POST',
            headers: getCustomerAuthHeaders({ 'Content-Type': 'application/json' }),
            credentials: 'same-origin',
            body: JSON.stringify({ userId })
        });
        const result = await res.json();
        if (result && result.cart) {
            updateLocalCartState(result.cart);
        }
        return result;
    },

    async cancelOrder(orderId, reason = '') {
        const headers = getCustomerAuthHeaders({ 'Content-Type': 'application/json' });
        const userId = (typeof window !== 'undefined' && window.CURRENT_USER_ID) || (typeof window !== 'undefined' && typeof window.getEffectiveUserId === 'function' ? window.getEffectiveUserId() : '');
        if (userId) headers['x-user-id'] = userId;
        const userPhone = (typeof window !== 'undefined' && window.CURRENT_USER_PHONE) || '';
        if (userPhone) headers['x-user-phone'] = userPhone;
        const adminToken = (typeof localStorage !== 'undefined' && (localStorage.getItem('lpuquick_admin_token') || sessionStorage.getItem('lpuquick_admin_token'))) || '';
        if (adminToken) {
            headers['Authorization'] = `Bearer ${adminToken}`;
            headers['x-admin-token'] = adminToken;
        }
        const res = await fetch(`${API_BASE}/orders/${orderId}/cancel`, {
            method: 'POST',
            headers,
            credentials: 'same-origin',
            body: JSON.stringify({ reason, userId, userPhone })
        });
        return res.json();
    },
    async deleteOrder(orderId) {
        const adminToken = (typeof localStorage !== 'undefined' && (localStorage.getItem('lpuquick_admin_token') || sessionStorage.getItem('lpuquick_admin_token'))) || '';
        const userToken = (typeof localStorage !== 'undefined' && (localStorage.getItem('lpuquick_token') || sessionStorage.getItem('lpuquick_token'))) || '';
        let userId = (typeof window !== 'undefined' && window.CURRENT_USER_ID) || '';
        if (!userId && typeof localStorage !== 'undefined') {
            try {
                const u = JSON.parse(localStorage.getItem('lpuquick_user') || '{}');
                userId = u.id || '';
            } catch (e) {}
        }
        const headers = { 'Content-Type': 'application/json' };
        if (adminToken) {
            headers['Authorization'] = `Bearer ${adminToken}`;
            headers['x-admin-token'] = adminToken;
        } else if (userToken) {
            headers['Authorization'] = `Bearer ${userToken}`;
        }
        if (userId) {
            headers['x-user-id'] = userId;
        }
        const res = await fetch(`${API_BASE}/orders/${orderId}`, {
            method: 'DELETE',
            headers
        });
        return res.json();
    },
    async changeOrderAddress(orderId, newAddress) {
        const res = await fetch(`${API_BASE}/orders/${orderId}/change-address`, {
            method: 'POST',
            headers: getCustomerAuthHeaders({ 'Content-Type': 'application/json' }),
            credentials: 'same-origin',
            body: JSON.stringify({ newAddress })
        });
        return res.json();
    },

    // Categories with 15s hostel-isolated memory caching
    async getCategories(hostelId = null, force = false) {
        const targetHostel = hostelId || window.currentHostelId || localStorage.getItem('lpuquick_hostel_id') || 'BH-13';
        if (!force && categoriesCache && categoriesCacheHostel === targetHostel && (Date.now() - categoriesCacheTime < 15000)) {
            return categoriesCache;
        }
        const res = await fetch(`${API_BASE}/categories?hostel_id=${encodeURIComponent(targetHostel)}&_t=${Date.now()}`, { cache: 'no-store' });
        categoriesCache = await res.json();
        categoriesCacheTime = Date.now();
        categoriesCacheHostel = targetHostel;
        return categoriesCache;
    },
    async getCategoryProducts(name, hostelId = null) {
        const targetHostel = hostelId || window.currentHostelId || localStorage.getItem('lpuquick_hostel_id') || 'BH-13';
        const res = await fetch(`${API_BASE}/categories/${encodeURIComponent(name)}?hostel_id=${encodeURIComponent(targetHostel)}&_t=${Date.now()}`, { cache: 'no-store' });
        return res.json();
    },

    clearClientStatusCache(hostelId = null) {
        if (typeof window === 'undefined') return;
        if (window.__clientStatusCache) {
            if (hostelId) window.__clientStatusCache.delete(hostelId);
            else window.__clientStatusCache.clear();
        }
        if (window.__clientStatusInFlight) {
            if (hostelId) window.__clientStatusInFlight.delete(hostelId);
            else window.__clientStatusInFlight.clear();
        }
    },

    // Public Store Checkout Settings (Fees & Offers — 15s dedup + in-flight coalescing)
    async getCheckoutSettings(force = false) {
        const now = Date.now();
        if (!force && checkoutSettingsCache && (now - checkoutSettingsCacheTime < 15000)) {
            return checkoutSettingsCache;
        }
        if (checkoutSettingsInFlight && !force) {
            return checkoutSettingsInFlight;
        }
        const endpoint = force ? `${API_BASE}/checkout/settings?_t=${now}` : `${API_BASE}/checkout/settings`;
        const p = fetch(endpoint, force ? { cache: 'no-store' } : undefined)
            .then(r => (r.ok ? r.json() : null))
            .then(res => {
                if (res && res.success && res.settings) {
                    checkoutSettingsCache = res;
                    checkoutSettingsCacheTime = Date.now();
                    if (typeof window !== 'undefined') window.latestCheckoutSettings = res.settings;
                    try { localStorage.setItem('lpuquick_checkout_settings', JSON.stringify(res.settings)); } catch (e) { }
                }
                return res || checkoutSettingsCache || null;
            })
            .catch(() => checkoutSettingsCache || null)
            .finally(() => {
                if (checkoutSettingsInFlight === p) checkoutSettingsInFlight = null;
            });
        checkoutSettingsInFlight = p;
        return p;
    },

    // Store Availability Status (Live network-first with 3s dedup TTL + concurrent burst coalescing)
    async getClientStatus(hostelId, force = false) {
        const targetHostel = hostelId || (typeof window !== 'undefined' && (window.currentHostelId || localStorage.getItem('lpuquick_hostel_id'))) || 'BH-13';
        const cache = (typeof window !== 'undefined') ? (window.__clientStatusCache = window.__clientStatusCache || new Map()) : null;
        const inFlight = (typeof window !== 'undefined') ? (window.__clientStatusInFlight = window.__clientStatusInFlight || new Map()) : null;
        const now = Date.now();

        if (!force && cache && cache.has(targetHostel)) {
            const entry = cache.get(targetHostel);
            if (now - entry.ts < 3000) return entry.data;
        }
        if (inFlight && inFlight.has(targetHostel)) {
            const existing = inFlight.get(targetHostel);
            if (!force || (now - existing.startedAt < 500)) {
                return existing.promise;
            }
        }

        const p = (async () => {
            try {
                const res = await fetch(`${API_BASE}/client/status?hostel_id=${encodeURIComponent(targetHostel)}&_t=${Date.now()}`, { cache: 'no-store' });
                const data = await res.json();
                if (!res.ok || !data || data.success === false) {
                    const prevLocked = cache?.get(targetHostel)?.data;
                    if (prevLocked && prevLocked.is_locked) return prevLocked;
                    return { success: false, is_locked: true, lock_status: 'UNAVAILABLE', message: data?.error || 'Unable to verify store status.' };
                }
                if (cache && data) cache.set(targetHostel, { ts: Date.now(), data });
                return data;
            } catch (e) {
                const prev = cache && cache.get(targetHostel)?.data;
                if (prev && (!force || prev.is_locked)) return prev;
                if (force) return { success: false, is_locked: true, lock_status: 'UNAVAILABLE', message: 'Unable to verify store availability. Please retry.' };
                return { is_locked: false, lock_status: 'AVAILABLE' };
            } finally {
                if (inFlight && inFlight.get(targetHostel)?.promise === p) inFlight.delete(targetHostel);
            }
        })();
        if (inFlight) inFlight.set(targetHostel, { promise: p, startedAt: now });
        return p;
    },

    // User Blacklist & Account Block Check (60s client dedup TTL + realtime invalidation)
    clearUserStatusCache(userId = null) {
        if (typeof window === 'undefined' || !window.__userBlockStatusCache) return;
        if (userId) window.__userBlockStatusCache.delete(userId);
        else window.__userBlockStatusCache.clear();
    },
    async checkUserStatus(userId, force = false) {
        if (!userId) return { isBlocked: false };
        const cache = (typeof window !== 'undefined') ? (window.__userBlockStatusCache = window.__userBlockStatusCache || new Map()) : null;
        const inFlight = (typeof window !== 'undefined') ? (window.__userBlockStatusInFlight = window.__userBlockStatusInFlight || new Map()) : null;
        const now = Date.now();

        if (!force && cache && cache.has(userId)) {
            const entry = cache.get(userId);
            if (now - entry.ts < 60000) return entry.data;
        }
        if (!force && inFlight && inFlight.has(userId)) {
            return inFlight.get(userId);
        }

        const p = (async () => {
            try {
                const res = await fetch(`${API_BASE}/auth/check-status/${userId}`, {
                    headers: typeof getCustomerAuthHeaders === 'function' ? getCustomerAuthHeaders() : {},
                    credentials: 'same-origin'
                });
                const data = await res.json();
                if (cache && data) cache.set(userId, { ts: Date.now(), data });
                return data;
            } catch (e) {
                return (cache && cache.get(userId)?.data) || { isBlocked: false };
            } finally {
                if (inFlight) inFlight.delete(userId);
            }
        })();
        if (inFlight) inFlight.set(userId, p);
        return p;
    },

    // User Address
    async updateAddress(userId, hostel, block, room, phone) {
        try {
            const res = await fetch(`${API_BASE}/auth/update-address`, {
                method: 'POST',
                headers: getCustomerAuthHeaders({ 'Content-Type': 'application/json' }),
                credentials: 'same-origin',
                body: JSON.stringify({ userId, hostel, block, room, phone })
            });
            return await res.json();
        } catch (e) {
            console.warn('[Address Update Warning]:', e.message);
            return { success: false };
        }
    },

    // Authentication & Verification Endpoints
    async signIn(email, password) {
        try {
            const res = await fetch(`${API_BASE}/auth/signin`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                body: JSON.stringify({ email, password })
            });
            return await res.json();
        } catch (err) {
            console.error('[API signIn Error]:', err);
            return { error: err.message };
        }
    },

    async sendOtp(phone, userId) {
        try {
            const res = await fetch(`${API_BASE}/auth/send-otp`, {
                method: 'POST',
                headers: getCustomerAuthHeaders({ 'Content-Type': 'application/json' }),
                credentials: 'same-origin',
                body: JSON.stringify({ phone, userId })
            });
            return await res.json();
        } catch (err) {
            return { error: err.message };
        }
    },

    async verifyOtp(phone, otp, userId) {
        try {
            const res = await fetch(`${API_BASE}/auth/verify-otp`, {
                method: 'POST',
                headers: getCustomerAuthHeaders({ 'Content-Type': 'application/json' }),
                credentials: 'same-origin',
                body: JSON.stringify({ phone, otp, userId })
            });
            return await res.json();
        } catch (err) {
            return { error: err.message };
        }
    },

    async getUserProfile(userId) {
        try {
            const res = await fetch(`${API_BASE}/auth/profile/${userId}`, {
                headers: getCustomerAuthHeaders(),
                credentials: 'same-origin'
            });
            return await res.json();
        } catch (err) {
            return null;
        }
    }
};

window.cartState = window.cartState || {};
window.api = api;

/**
 * Shared Mobile Bottom Navigation Dock Component
 * Consistent 5-item navigation dock across Home, Categories, Cart, Orders, and Profile (Settings).
 * @param {string} activeTab - 'home' | 'categories' | 'cart' | 'orders' | 'profile' | 'settings'
 * @returns {string} HTML markup for the floating liquid glass navigation dock
 */
window.renderBottomNav = function (activeTab = 'home') {
    const norm = String(activeTab || '').toLowerCase().trim();
    const isHome = norm === 'home' || norm === '/' || norm === '';
    const isCategories = norm === 'categories' || norm === 'category';
    const isCart = norm === 'cart';
    const isOrders = norm === 'orders' || norm === 'order';
    const isProfile = norm === 'profile' || norm === 'settings';

    return `
    <!-- Floating Liquid Glass Bottom Navigation Dock -->
    <div class="fixed bottom-3 inset-x-0 z-40 px-4 sm:hidden pointer-events-none flex justify-center">
        <nav class="pointer-events-auto liquid-dock-pill h-14 max-w-md w-full px-3 flex justify-around items-center rounded-full shadow-2xl">
            <a class="${isHome ? 'clay-pill flex flex-col items-center justify-center text-emerald dark:text-emerald-400 px-3.5 py-1 cursor-pointer font-bold' : 'flex flex-col items-center justify-center text-slate-500 dark:text-slate-400 px-3 py-1 hover:text-emerald transition-colors cursor-pointer'}" href="#/" title="Home">
                <span class="material-symbols-outlined text-xl"${isHome ? ' style="font-variation-settings: \'FILL\' 1;"' : ''}>home</span>
                <span class="text-[10px] ${isHome ? 'mt-0.5 font-bold' : 'font-semibold mt-0.5'}">Home</span>
            </a>
            <a class="${isCategories ? 'clay-pill flex flex-col items-center justify-center text-emerald dark:text-emerald-400 px-3.5 py-1 cursor-pointer font-bold' : 'flex flex-col items-center justify-center text-slate-500 dark:text-slate-400 px-3 py-1 hover:text-emerald transition-colors cursor-pointer'}" href="#/categories" title="Categories">
                <span class="material-symbols-outlined text-xl"${isCategories ? ' style="font-variation-settings: \'FILL\' 1;"' : ''}>category</span>
                <span class="text-[10px] ${isCategories ? 'mt-0.5 font-bold' : 'font-semibold mt-0.5'}">Categories</span>
            </a>
            <a class="${isCart ? 'clay-pill flex flex-col items-center justify-center text-emerald dark:text-emerald-400 px-3.5 py-1 cursor-pointer font-bold relative' : 'flex flex-col items-center justify-center text-slate-500 dark:text-slate-400 px-3 py-1 hover:text-emerald transition-colors cursor-pointer relative'}" href="#/cart" title="Cart" id="bottom-nav-cart-btn">
                <div class="relative flex items-center justify-center">
                    <span class="material-symbols-outlined text-xl"${isCart ? ' style="font-variation-settings: \'FILL\' 1;"' : ''}>shopping_cart</span>
                    <span id="bottom-nav-cart-count" class="global-cart-count-badge absolute -top-1.5 -right-2.5 bg-emerald text-white text-[9px] font-black min-w-[16px] h-[16px] px-1 rounded-full flex items-center justify-center shadow-xs ring-2 ring-white dark:ring-slate-900 hidden">0</span>
                </div>
                <span class="text-[10px] ${isCart ? 'mt-0.5 font-bold' : 'font-semibold mt-0.5'}">Cart</span>
            </a>
            <a class="${isOrders ? 'clay-pill flex flex-col items-center justify-center text-emerald dark:text-emerald-400 px-3.5 py-1 cursor-pointer font-bold' : 'flex flex-col items-center justify-center text-slate-500 dark:text-slate-400 px-3 py-1 hover:text-emerald transition-colors cursor-pointer'}" href="#/orders" title="Orders">
                <span class="material-symbols-outlined text-xl"${isOrders ? ' style="font-variation-settings: \'FILL\' 1;"' : ''}>receipt_long</span>
                <span class="text-[10px] ${isOrders ? 'mt-0.5 font-bold' : 'font-semibold mt-0.5'}">Orders</span>
            </a>
            <a class="${isProfile ? 'clay-pill flex flex-col items-center justify-center text-emerald dark:text-emerald-400 px-3.5 py-1 cursor-pointer font-bold' : 'flex flex-col items-center justify-center text-slate-500 dark:text-slate-400 px-3 py-1 hover:text-emerald transition-colors cursor-pointer'}" href="#/settings" title="Profile">
                <span class="material-symbols-outlined text-xl"${isProfile ? ' style="font-variation-settings: \'FILL\' 1;"' : ''}>account_circle</span>
                <span class="text-[10px] ${isProfile ? 'mt-0.5 font-bold' : 'font-semibold mt-0.5'}">Profile</span>
            </a>
        </nav>
    </div>`;
};
