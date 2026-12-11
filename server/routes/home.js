const express = require('express');
const router = express.Router();
const fs = require('fs');
const path = require('path');
const supabaseDb = require('../db/supabaseDb');
const cache = require('../cache');

const BANNERS_FILE = path.join(__dirname, '..', 'data', 'banners.json');
let _homeBannersMemoryCache = null;
let _homeBannersLastFetch = 0;

if (typeof cache?.on === 'function') {
    cache.on('invalidateProducts', () => {
        _homeBannersMemoryCache = null;
        _homeBannersLastFetch = 0;
    });
}

async function getActiveBannersData(forceRefresh = false) {
    const now = Date.now();
    if (!forceRefresh && _homeBannersMemoryCache && (now - _homeBannersLastFetch < 20000)) {
        const posters = (_homeBannersMemoryCache.banners || [])
            .filter(b => b.is_active !== false)
            .sort((a, b) => (a.display_order || 0) - (b.display_order || 0));
        return {
            posters,
            settings: _homeBannersMemoryCache.settings || { autoplay_delay: 4500, autoplay_enabled: true },
            media_updates: Array.isArray(_homeBannersMemoryCache.media_updates) ? _homeBannersMemoryCache.media_updates : []
        };
    }

    // 1. Authoritative: Supabase app_availability table
    try {
        const supabase = getSupabaseClient();
        if (supabase) {
            const { data, error } = await supabase
                .from('app_availability')
                .select('message')
                .eq('id', 'banners_data')
                .maybeSingle();

            if (!error && data && data.message) {
                const parsed = JSON.parse(data.message);
                if (parsed && typeof parsed === 'object') {
                    _homeBannersMemoryCache = parsed;
                    _homeBannersLastFetch = now;
                    const posters = (parsed.banners || [])
                        .filter(b => b.is_active !== false)
                        .sort((a, b) => (a.display_order || 0) - (b.display_order || 0));
                    return {
                        posters,
                        settings: parsed.settings || { autoplay_delay: 4500, autoplay_enabled: true },
                        media_updates: Array.isArray(parsed.media_updates) ? parsed.media_updates : []
                    };
                }
            }
        }
    } catch (e) {
        console.warn('[Home Banners] Supabase fetch notice:', e.message);
    }

    // 2. Fallback to local banners.json on disk
    try {
        if (fs.existsSync(BANNERS_FILE)) {
            const parsed = JSON.parse(fs.readFileSync(BANNERS_FILE, 'utf8'));
            _homeBannersMemoryCache = parsed;
            _homeBannersLastFetch = now;
            const posters = (parsed.banners || [])
                .filter(b => b.is_active !== false)
                .sort((a, b) => (a.display_order || 0) - (b.display_order || 0));
            return {
                posters,
                settings: parsed.settings || { autoplay_delay: 4500, autoplay_enabled: true },
                media_updates: Array.isArray(parsed.media_updates) ? parsed.media_updates : []
            };
        }
    } catch (e) { }

    return { posters: [], settings: { autoplay_delay: 4500, autoplay_enabled: true }, media_updates: [] };
}

// Time-based content mapping
const TIME_SECTIONS = [
    { start: 6, end: 10, title: 'Morning Essentials', greeting: 'Good Morning!', tag: 'morning', icon: 'wb_sunny' },
    { start: 10, end: 14, title: 'Lunch Prep & Refreshers', greeting: 'Time for Lunch!', tag: 'lunch', icon: 'lunch_dining' },
    { start: 14, end: 18, title: 'Afternoon Pick-Me-Up', greeting: 'Good Afternoon!', tag: 'afternoon', icon: 'coffee' },
    { start: 18, end: 22, title: 'Evening Snacks & Sips', greeting: 'Good Evening!', tag: 'evening', icon: 'fastfood' },
    { start: 22, end: 26, title: 'Midnight Cravings', greeting: 'Late Night Hunger?', tag: 'midnight', icon: 'local_pizza' },
    { start: 2, end: 6, title: 'Early Bird Express', greeting: 'Early Riser!', tag: 'morning', icon: 'wb_twilight' },
];

function getTimeSection(hour) {
    const adjustedHour = hour < 2 ? hour + 24 : hour;
    for (const section of TIME_SECTIONS) {
        if (adjustedHour >= section.start && adjustedHour < section.end) {
            return section;
        }
    }
    return TIME_SECTIONS[3];
}

const { getSupabaseClient } = require('../supabase');
const { resolveRequestActor, isOwnerMatch } = require('../services/customerAuth');
const { verifyAdminToken } = require('../middleware/adminAuth');

// GET /api/home (High-Concurrency Scaled for 6,000+ Users)
router.get('/', async (req, res) => {
    try {
        const tzOffset = req.query.tz || 'default';
        const userId = req.query.userId || req.headers['x-user-id'] || null;
        const rawHostel = req.query.hostel_id || req.query.hostel || 'BH-13';
        const hostelId = (supabaseDb.products && typeof supabaseDb.products._normalizeHostelCode === 'function')
            ? supabaseDb.products._normalizeHostelCode(rawHostel)
            : rawHostel;
        const rawTok = req.cookies?.lpuquick_admin_token || req.headers['authorization'] || req.headers['x-admin-token'] || '';
        const isAdminCaller = Boolean(rawTok && verifyAdminToken(rawTok)?.sub);
        const wantsFresh = req.query.force === 'true' || Boolean(req.query._t);
        const forceFresh = isAdminCaller && req.query.force === 'true';
        const homeCacheTtlMs = forceFresh ? 0 : (wantsFresh ? 1000 : 15000);

        if (supabaseDb.products && typeof supabaseDb.products.ensureFreshCache === 'function') {
            await supabaseDb.products.ensureFreshCache(wantsFresh);
        }

        const catalogVer = supabaseDb.products?._localCatalogVersion || '0';
        // 1. Fetch or retrieve global catalog, banners, and user personalization concurrently
        const homeCacheKey = `home:v_${catalogVer}:base:${hostelId}:${tzOffset}`;
        if (wantsFresh) {
            cache.delete(homeCacheKey);
        }
        const bannerPromise = getActiveBannersData(forceFresh);
        const personalizedPromise = (userId && !String(userId).startsWith('guest_') && userId !== 'null' && userId !== 'undefined')
            ? (async () => {
                const actor = await resolveRequestActor(req);
                if (actor && isOwnerMatch(actor, userId)) {
                    return await getUserPersonalizedBuyAgain(actor.userId);
                }
                return null;
            })().catch(() => null)
            : Promise.resolve(null);

        const baseFeedPromise = cache.wrap(homeCacheKey, async () => {
            let hour;
            if (tzOffset !== 'default') {
                const now = new Date();
                const utc = now.getTime() + now.getTimezoneOffset() * 60000;
                const clientTime = new Date(utc - parseInt(tzOffset) * 60000);
                hour = clientTime.getHours();
            } else {
                const now = new Date();
                const istOffset = 5.5 * 60 * 60000;
                const ist = new Date(now.getTime() + now.getTimezoneOffset() * 60000 + istOffset);
                hour = ist.getHours();
            }

            const section = getTimeSection(hour);
            let rawProducts = [];
            let dbUnavailable = false;
            try {
                const fetchWithTimeout = Promise.race([
                    supabaseDb.products.getAll({ hostel_id: hostelId, includeInactive: false, force: forceFresh }),
                    new Promise((_, reject) => setTimeout(() => reject(new Error('DATABASE_FETCH_TIMEOUT')), 10000))
                ]);
                rawProducts = await fetchWithTimeout;
                if (!Array.isArray(rawProducts)) {
                    dbUnavailable = true;
                    rawProducts = [];
                }
            } catch (prodErr) {
                dbUnavailable = true;
                console.warn('[Home Feed Products Notice]:', prodErr.message);
            }

            const allProducts = (rawProducts || []).filter(p => !p.deleted).map(p => {
                const clean = { ...p };
                delete clean.cost_price;
                delete clean.cost;
                return clean;
            });

            const promos = [
                {
                    id: 'promo_flow_assist',
                    type: 'flow_assist',
                    title: `${hostelId} Express`,
                    description: 'Order snacks & essentials delivered in under 3 mins.',
                    cta: 'Order Now',
                    color: 'royal-purple'
                },
                {
                    id: 'promo_late_night',
                    type: 'time_based',
                    title: section.title,
                    description: 'Dark Store open till 2 AM. Delivered right to your hostel room.',
                    icon: section.icon,
                    color: 'emerald'
                }
            ];

            return {
                dbUnavailable,
                greeting: section.greeting,
                section_title: section.title,
                section_icon: section.icon,
                delivery_time: '3 mins',
                delivery_location: hostelId,
                total_products_count: allProducts.length,
                all_products: allProducts,
                default_buy_again: allProducts.slice(0, 10),
                promos,
                free_delivery_banner: {
                    active: true,
                    message: `Free 3-Minute Campus Delivery on all ${hostelId} hostel orders!`,
                    tag: 'INSTANT_FREE'
                }
            };
    }, homeCacheTtlMs);

const [baseFeed, bannerData, userPersonalized] = await Promise.all([
    baseFeedPromise,
    bannerPromise,
    personalizedPromise
]);

if (baseFeed.dbUnavailable) {
    cache.delete(homeCacheKey);
}

// 2. Compute personalized buy again ONLY for verified matching actor
let buyAgain = baseFeed.default_buy_again;
let isPersonalizedBuyAgain = false;
if (userPersonalized && userPersonalized.items) {
    buyAgain = userPersonalized.items;
    isPersonalizedBuyAgain = true;
}

// 3. Fast shallow merge and send
// Do not serve stale product prices/stock from Edge CDN or browser HTTP cache
res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate, max-age=0');
res.setHeader('Pragma', 'no-cache');
res.setHeader('Expires', '0');

const { dbUnavailable: _omitDbFlag, ...publicBaseFeed } = baseFeed;
res.json({
    ...publicBaseFeed,
    database_unavailable: Boolean(baseFeed.dbUnavailable),
    buy_again: buyAgain,
    is_personalized_buy_again: isPersonalizedBuyAgain,
    banners: bannerData.posters,
    banner_settings: bannerData.settings,
    media_updates: bannerData.media_updates || []
});
    } catch (err) {
    console.error('[Home Feed Error]:', err.message);
    res.status(500).json({ error: 'Failed to load home feed. Please try again.' });
}
});

/**
 * Helper to retrieve user's past purchased products for Buy Again shelf
 */
async function getUserPersonalizedBuyAgain(userId) {
    if (!userId || userId.startsWith('guest_') || userId === 'null' || userId === 'undefined') {
        return { items: null, isPersonalized: false };
    }
    return await cache.wrap(`user_buy_again:${userId}`, async () => {
        try {
            const supabase = getSupabaseClient();
            if (supabase) {
                const { data: userOrders } = await supabase
                    .from('orders')
                    .select('id, created_at, order_items(product_id, quantity, products(id, name, category, subcategory, tags, price, mrp, image_url, stock_left, in_stock, unit, size, prep_time_minutes, bestseller, is_new, hostel_id))')
                    .eq('user_id', userId)
                    .order('created_at', { ascending: false })
                    .limit(5);

                if (userOrders && userOrders.length > 0) {
                    const productMap = new Map();
                    for (const ord of userOrders) {
                        if (ord.order_items) {
                            for (const item of ord.order_items) {
                                if (item.products && item.products.id && !productMap.has(item.products.id)) {
                                    const { cost_price, cost, ...cleanProd } = item.products;
                                    productMap.set(cleanProd.id, cleanProd);
                                }
                            }
                        }
                    }
                    const orderedItems = Array.from(productMap.values());
                    if (orderedItems.length > 0) {
                        return { items: orderedItems, isPersonalized: true };
                    }
                }
            }
        } catch (userErr) { }
        return { items: null, isPersonalized: false };
    }, 300000);
}

// GET /api/home/user-buy-again - Ultra-lightweight endpoint (~1 KB) for personalized order history
// Prevents full 65 KB /api/home public catalog feed from being bypassed with no-store
router.get('/user-buy-again', async (req, res) => {
    try {
        const userId = req.query.userId || req.headers['x-user-id'] || null;
        res.setHeader('Cache-Control', 'private, no-store');
        if (!userId || String(userId).startsWith('guest_') || userId === 'null' || userId === 'undefined') {
            return res.json({ success: true, buy_again: [], is_personalized_buy_again: false });
        }
        const actor = await resolveRequestActor(req);
        if (!actor || (!actor.isCustomer && !actor.isAdmin)) {
            return res.status(401).json({ success: false, code: 'AUTH_REQUIRED', error: 'Sign in required.', buy_again: [] });
        }
        if (!isOwnerMatch(actor, userId)) {
            return res.status(403).json({ success: false, code: 'FORBIDDEN_USER_SCOPE', error: 'Access denied.', buy_again: [] });
        }
        const userPersonalized = await getUserPersonalizedBuyAgain(actor.userId);
        res.json({
            success: true,
            buy_again: userPersonalized?.items || [],
            is_personalized_buy_again: Boolean(userPersonalized?.isPersonalized)
        });
    } catch (err) {
        console.error('[User Buy Again Error]:', err.message);
        res.status(500).json({ success: false, error: 'Failed to load items.', buy_again: [] });
    }
});

router.get('/buy-again', (req, res) => res.redirect(307, `/api/home/user-buy-again${req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : ''}`));

// GET /api/home/banners - Public endpoint for active promotional posters & carousel settings
router.get('/banners', async (req, res) => {
    try {
        const forceRefresh = req.query.force === 'true' || Boolean(req.query._t);
        if (forceRefresh) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
            res.setHeader('Pragma', 'no-cache');
            res.setHeader('Expires', '0');
        } else {
            res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
        }
        const bannerData = await getActiveBannersData(forceRefresh);
        res.json({
            success: true,
            posters: bannerData.posters,
            settings: bannerData.settings
        });
    } catch (err) {
        console.error('[Banners Fetch Error]:', err.message);
        res.status(500).json({ success: false, error: 'Failed to load banners.' });
    }
});

module.exports = router;

